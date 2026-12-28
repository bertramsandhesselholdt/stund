/* Nøglen til Claude ligger krypteret i jarvis_ai. Den kan skiftes og fjernes fra appen, men aldrig læses igen.
   Kald til Claude sendes videre med nøglen på. Indholdet gemmes og logges ikke. */
const CLAUDE = 'https://api.anthropic.com/v1/', VERSION = '2026-10-21', MODEL = /^claude-haiku-/, MAX_TOKENS = 16000, MAX_BODY = 30e6;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const enc = s => new TextEncoder().encode(s);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const aes = async secret => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc('jarvis-ai-key|' + secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function lock(text, secret, user) { // bundet til brugeren, så en række ikke kan flyttes til en anden
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc(user) }, await aes(secret), enc(text)));
}
export async function unlock(text, secret, user) {
  const [iv, data] = String(text).split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc(user) }, await aes(secret), unb64(data)));
}

export async function handle(req, env) {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const call = (url, init = {}, ms = 15000) => fetch(url, { signal: AbortSignal.timeout(ms), ...init });
  const db = async (query, init = {}) => {
    const auth = env.key.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + env.key };
    const r = await call(env.url + '/rest/v1/jarvis_ai' + query, { ...init, headers: { apikey: env.key, ...auth, 'Content-Type': 'application/json', ...init.headers } });
    if (!r.ok) throw new Error('db ' + r.status);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  try {
    const auth = req.headers.get('authorization') || '';
    const u = auth ? await call(env.url + '/auth/v1/user', { headers: { apikey: env.key, Authorization: auth } }) : null;
    const user = u?.ok ? (await u.json()).id : null;
    if (!user) return json({ error: 'auth' }, 401);
    if (+req.headers.get('content-length') > MAX_BODY) return json({ error: 'stor' }, 413);
    const body = await req.json().catch(() => ({})), mine = '?user_id=eq.' + user;

    if (body.do === 'key') { // gemmes kun, når Anthropic siger ja til den
      const key = String(body.key || '');
      if (!/^sk-ant-(?!admin|oat)[\w-]{20,300}$/.test(key)) return json({ error: 'key' }, 422);
      const r = await call(CLAUDE + 'models?limit=1', { headers: { 'x-api-key': key, 'anthropic-version': VERSION } });
      await r.body?.cancel();
      if (r.status === 401) return json({ error: 'key' }, 422);
      if (!r.ok) return json({ error: 'claude' }, 502);
      const tail = key.slice(-4);
      await db('?on_conflict=user_id', { method: 'POST', headers: { Prefer: `resolution=${body.first ? 'ignore' : 'merge'}-duplicates,return=minimal` }, body: JSON.stringify({ user_id: user, tail, token: await lock(key, env.key, user) }) });
      return json({ on: true, tail });
    }
    if (body.do === 'drop') { await db(mine, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return json({ on: false, tail: '' }); }
    const [row] = await db(mine + '&select=tail,token');
    const key = row ? await unlock(row.token, env.key, user).catch(() => '') : ''; // skiftes serverens egen nøgle, skal den sættes ind igen
    if (body.do === 'status') return json({ on: !!key, tail: key ? row.tail : '' });
    if (body.do !== 'ask') return json({ error: 'do' }, 400);
    if (!key) return json({ error: 'nokey' }, 409);
    const ask = body.body;
    if (!ask || typeof ask !== 'object' || !MODEL.test(ask.model) || !(ask.max_tokens <= MAX_TOKENS) || ask.stream) return json({ error: 'ask' }, 400);
    const r = await call(CLAUDE + 'messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': VERSION }, body: JSON.stringify(ask) }, 140000);
    // 401 fra Claude handler om nøglen og ikke om login, så appen skal kunne kende forskel
    return new Response(r.body, { status: r.status === 401 ? 424 : r.status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (e) { console.error(e.name, /^db \d+$/.test(e.message) ? e.message : ''); return json({ error: 'server' }, e.name === 'TimeoutError' ? 504 : 500); }
}
