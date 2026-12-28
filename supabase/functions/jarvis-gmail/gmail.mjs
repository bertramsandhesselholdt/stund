/* Forbindelsen til Gmail. Kun læseadgang (gmail.readonly): den kan ikke sende, slette eller flytte mails.
   Googles adgang ligger krypteret i jarvis_gmail og sendes aldrig til appen. Mails sendes videre til appen og gemmes ikke. */
export const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/';
const QUERY = 'in:inbox newer_than:7d -category:promotions -category:social -category:forums';
const MAX = 25, TEXT = 1500;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const enc = s => new TextEncoder().encode(s), dec = b => new TextDecoder().decode(b);
const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
class Fail extends Error { constructor(code, status) { super(code); this.status = status; } } // en fejl, appen må få at vide

/* ---------- Kryptering og den underskrevne besked, der følger med til Google og tilbage ---------- */
const hash = (use, secret) => crypto.subtle.digest('SHA-256', enc(use + '|' + secret));
const aes = async secret => crypto.subtle.importKey('raw', await hash('jarvis-gmail-token', secret), 'AES-GCM', false, ['encrypt', 'decrypt']);
const mac = async secret => crypto.subtle.importKey('raw', await hash('jarvis-gmail-state', secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export async function lock(text, secret, user) { // bundet til brugeren, så en række ikke kan flyttes til en anden
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc(user) }, await aes(secret), enc(text)));
}
export async function unlock(text, secret, user) {
  const [iv, data] = String(text).split('.');
  return dec(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc(user) }, await aes(secret), unb64(data)));
}
export async function sign(user, secret, now = Date.now()) {
  const body = b64(enc(JSON.stringify({ user, until: now + 10 * 60000 })));
  return body + '.' + b64(await crypto.subtle.sign('HMAC', await mac(secret), enc(body)));
}
export async function unsign(state, secret, now = Date.now()) { // giver brugerens id, eller ''
  try {
    const [body, sig] = String(state).split('.');
    if (!await crypto.subtle.verify('HMAC', await mac(secret), unb64(sig), enc(body))) return '';
    const x = JSON.parse(dec(unb64(body)));
    return x.until > now ? x.user : '';
  } catch { return ''; }
}

/* ---------- En mail som almindelig tekst ---------- */
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", aelig: 'æ', oslash: 'ø', aring: 'å', AElig: 'Æ', Oslash: 'Ø', Aring: 'Å' };
const char = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
export const plain = html => String(html).replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => char(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => char(+n)).replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m);
const tidy = s => s.replace(/[\u200b-\u200f\u034f\u00ad\ufeff]/g, '').replace(/https?:\/\/\S{60,}/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
export function readMail(m) {
  const head = n => (m.payload?.headers || []).find(h => h.name.toLowerCase() === n)?.value || '', found = { 'text/plain': '', 'text/html': '' };
  const walk = p => {
    if (!p) return;
    if (p.mimeType in found && p.body?.data && !p.filename && !found[p.mimeType]) {
      const cs = /charset="?([\w-]+)/i.exec((p.headers || []).find(h => h.name.toLowerCase() === 'content-type')?.value || '')?.[1] || 'utf-8';
      let d; try { d = new TextDecoder(cs); } catch { d = new TextDecoder(); }
      found[p.mimeType] = d.decode(unb64(p.body.data));
    }
    (p.parts || []).forEach(walk);
  };
  walk(m.payload);
  const text = tidy(found['text/plain']) || tidy(plain(found['text/html'])) || tidy(plain(m.snippet || ''));
  return { id: m.id, thread: m.threadId, from: head('from').slice(0, 200), subject: head('subject').slice(0, 300), at: new Date(+m.internalDate || 0).toISOString(), text: text.slice(0, TEXT) };
}

/* ---------- Kaldene ---------- */
export async function handle(req, env) {
  const call = (url, init = {}) => fetch(url, { signal: AbortSignal.timeout(15000), ...init });
  const db = async (query, init = {}) => {
    const auth = env.key.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + env.key };
    const r = await call(env.url + '/rest/v1/jarvis_gmail' + query, { ...init, headers: { apikey: env.key, ...auth, 'Content-Type': 'application/json', ...init.headers } });
    if (!r.ok) throw new Error('db ' + r.status);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  const google = body => call('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env.id, client_secret: env.secret, ...body }) });
  const gmail = async (path, access) => {
    const r = await call(GMAIL + path, { headers: { Authorization: 'Bearer ' + access } });
    if (r.ok) return r.json();
    const why = await r.text();
    if (r.status === 403 && /accessNotConfigured|SERVICE_DISABLED/.test(why)) throw new Fail('api', 409); // Gmail API er ikke slået til i Google-projektet
    throw new Error('gmail ' + r.status);
  };
  const back = `${env.url}/functions/v1/jarvis-gmail`, ready = !!(env.id && env.secret);
  const home = how => new Response(null, { status: 302, headers: { Location: env.app + '?gmail=' + how, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  if (req.method === 'GET') { // Google sender brugeren tilbage hertil
    try {
      const q = new URL(req.url).searchParams, user = ready ? await unsign(q.get('state'), env.secret) : '';
      if (!user) return home('fejl');
      if (!q.get('code')) return home('nej');
      const r = await google({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: back }), t = await r.json().catch(() => ({}));
      if (!r.ok || !t.refresh_token) { console.warn('google', r.status, t.error || 'uden refresh_token'); return home('fejl'); }
      if (!String(t.scope).split(' ').includes(SCOPE)) return home('nej'); // fluebenet ved Gmail blev ikke sat
      const { emailAddress } = await gmail('profile', t.access_token);
      await db('?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: user, email: emailAddress, token: await lock(t.refresh_token, env.secret, user) }) });
      return home('ok');
    } catch (e) { console.error(e.message); return home(e.message === 'api' ? 'api' : 'fejl'); }
  }

  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const auth = req.headers.get('authorization') || '';
    const u = auth ? await call(env.url + '/auth/v1/user', { headers: { apikey: env.key, Authorization: auth } }) : null;
    const user = u?.ok ? (await u.json()).id : null;
    if (!user) return json({ error: 'auth' }, 401);
    const body = await req.json().catch(() => ({})), mine = '?user_id=eq.' + user;
    if (body.do === 'start') {
      if (!ready) throw new Fail('setup', 409);
      return json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: env.id, redirect_uri: back, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', state: await sign(user, env.secret) }) });
    }
    const [row] = await db(mine + '&select=email,token');
    if (body.do === 'status') return json({ ready, email: row?.email || '', on: !!row });
    if (body.do === 'stop') {
      let revoked = !row;
      if (row) {
        try { revoked = (await call('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: await unlock(row.token, env.secret, user) }) })).ok; } catch { /* adgangen slettes her alligevel */ }
        await db(mine, { method: 'DELETE' });
      }
      return json({ on: false, revoked });
    }
    if (body.do === 'mails') {
      if (!row) throw new Fail('off', 409);
      const lost = async () => { await db(mine + '&token=eq.' + encodeURIComponent(row.token), { method: 'DELETE' }); throw new Fail('off', 409); };
      let refresh; try { refresh = await unlock(row.token, env.secret, user); } catch { await lost(); }
      const r = await google({ grant_type: 'refresh_token', refresh_token: refresh }), t = await r.json().catch(() => ({}));
      if (!r.ok) { if (t.error === 'invalid_grant') await lost(); throw new Error('google ' + r.status + ' ' + (t.error || '')); }
      const skip = new Set(Array.isArray(body.skip) ? body.skip.slice(0, 500).map(String) : []);
      const list = (await gmail('messages?' + new URLSearchParams({ q: QUERY, maxResults: '100' }), t.access_token)).messages || [];
      const ids = list.map(m => m.id).filter(id => !skip.has(id)).slice(0, MAX), mails = [];
      const one = id => gmail(`messages/${encodeURIComponent(id)}?format=full`, t.access_token).then(readMail).catch(() => null); // én mail, der driller, må ikke stoppe resten
      for (let i = 0; i < ids.length; i += 5) mails.push(...(await Promise.all(ids.slice(i, i + 5).map(one))).filter(Boolean));
      if (ids.length && !mails.length) throw new Error('ingen mails kunne hentes');
      return json({ mails });
    }
    return json({ error: 'do' }, 400);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message, message: e.message }, e.status); // appen læser message
    console.error(e.message); return json({ error: 'server' }, 500);
  }
}
