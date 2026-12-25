/* Jarvis: sender beskeder til enheder, også når appen er lukket.
   Kaldes hvert 5. minut af databasen (x-jarvis-cron) og af appen med brugerens eget login (nøgle og prøvebesked).
   verify_jwt er slået fra, fordi funktionen selv tjekker begge slags kald. Nøglerne laves her og forlader aldrig serveren. */
import webpush from 'npm:web-push@3.6.7';
import { localNow, messages, prune } from './plan.mjs';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const fromDict = (name: string) => { try { const d = JSON.parse(Deno.env.get(name) || '{}'); return d.default || Object.values(d)[0] || ''; } catch { return ''; } };
const SECRET = (fromDict('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '') as string;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function db(path: string, init: RequestInit = {}) {
  const auth: Record<string, string> = SECRET.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + SECRET };
  const r = await fetch(URL_ + '/rest/v1/' + path, { ...init, headers: { apikey: SECRET, ...auth, 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Error('db ' + r.status);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
type Conf = { cron: string; public_key: string | null; private_key: string | null };
let conf: Conf | null = null;
async function config(): Promise<Conf> {
  if (conf?.private_key) return conf;
  let [c] = await db('jarvis_push_config?select=cron,public_key,private_key') as Conf[];
  if (!c.private_key) { // første gang: kun den første, der når frem, får lov at gemme sit nøglepar
    const k = webpush.generateVAPIDKeys();
    await db('jarvis_push_config?private_key=is.null', { method: 'PATCH', body: JSON.stringify({ public_key: k.publicKey, private_key: k.privateKey }) });
    [c] = await db('jarvis_push_config?select=cron,public_key,private_key') as Conf[];
  }
  return conf = c;
}
type Row = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; tz: string; prefs: Record<string, unknown>; sent: Record<string, string> };
async function send(row: Row, msg: unknown, c: Conf): Promise<'ok' | 'gone' | 'fail'> {
  try {
    const d = webpush.generateRequestDetails({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(msg),
      { TTL: 3600, urgency: 'high', vapidDetails: { subject: 'https://bertramsandhesselholdt.github.io/stund/', publicKey: c.public_key!, privateKey: c.private_key! } });
    const h = { ...d.headers } as Record<string, string>; delete h['Content-Length'];
    const r = await fetch(d.endpoint, { method: 'POST', headers: h, body: new Uint8Array(d.body as Uint8Array), signal: AbortSignal.timeout(10000), redirect: 'error' });
    await r.body?.cancel();
    if (r.ok) return 'ok';
    console.warn('push', r.status);
    return r.status === 404 || r.status === 410 ? 'gone' : 'fail';
  } catch (e) { console.warn('push', (e as Error).name); return 'fail'; }
}
const drop = (id: string) => db('jarvis_push?id=eq.' + id, { method: 'DELETE' });

async function run(c: Conf) {
  const rows = await db('jarvis_push?select=*') as Row[], items = new Map<string, { goals: unknown[]; tasks: unknown[] }>();
  let sent = 0;
  for (const row of rows) {
    if (!items.has(row.user_id)) {
      const xs = await db(`jarvis_items?select=kind,id,data&user_id=eq.${row.user_id}&deleted=is.false&kind=in.(tasks,goals)&limit=5000`) as { kind: 'tasks' | 'goals'; id: string; data: object }[];
      const o = { goals: [] as unknown[], tasks: [] as unknown[] }; xs.forEach(x => o[x.kind].push({ ...x.data, id: x.id })); items.set(row.user_id, o);
    }
    const now = localNow(row.tz), marks = prune(row.sent, now.day) as Record<string, string>; let n = 0, gone = false;
    for (const m of messages(items.get(row.user_id)!, row.prefs, now, marks)) {
      const r = await send(row, m, c);
      if (r === 'gone') { await drop(row.id); gone = true; break; }
      if (r === 'ok') { marks[m.key] = now.day; n++; }
    }
    if (n && !gone) await db('jarvis_push?id=eq.' + row.id, { method: 'PATCH', body: JSON.stringify({ sent: marks }) });
    sent += n;
  }
  return { devices: rows.length, sent };
}
async function sameSecret(a: string, b: string) { // sammenligner i fast tid
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), [x, y] = [await h(a), await h(b)];
  return x.reduce((n, v, i) => n | (v ^ y[i]), 0) === 0;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const cron = req.headers.get('x-jarvis-cron');
    if (cron) { const c = await config(); return c.cron && await sameSecret(cron, c.cron) ? json(await run(c)) : json({ error: 'auth' }, 401); }
    const auth = req.headers.get('authorization') || '';
    const u = auth ? await fetch(URL_ + '/auth/v1/user', { headers: { apikey: SECRET, Authorization: auth } }) : null;
    const user = u?.ok ? await u.json() : null;
    if (!user?.id) return json({ error: 'auth' }, 401);
    const c = await config(), body = await req.json().catch(() => ({}));
    if (body.do === 'key') return json({ key: c.public_key });
    if (body.do === 'test') {
      const [row] = await db(`jarvis_push?select=*&user_id=eq.${user.id}&endpoint=eq.${encodeURIComponent(String(body.endpoint || ''))}`) as Row[];
      if (!row) return json({ error: 'device' }, 404);
      const r = await send(row, { key: 'prøve', title: 'Det virker', body: 'Sådan ser en besked fra Jarvis ud.' }, c);
      if (r === 'gone') await drop(row.id);
      return json({ result: r }, r === 'ok' ? 200 : 502);
    }
    return json({ error: 'do' }, 400);
  } catch (e) { console.error((e as Error).message); return json({ error: 'server' }, 500); }
});
