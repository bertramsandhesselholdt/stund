/* Henter en delt ønskeliste fra Ønskeskyen til den, der er logget ind i Jarvis. Ønskeskyen lader ikke andre hjemmesider spørge direkte.
   Det er det samme opslag, som deres egen side laver uden login. Det er ikke en officiel adgang, så det kan holde op med at virke.
   Ønsker, der er reserveret, bliver sorteret fra her, så de aldrig når ud til appen. Der spørges ikke om, hvem der har reserveret. */
const SKY = 'https://api.gowish.com/graphql', PAGE = 100, MOST = 300;
const QUERY = 'query JarvisWishlist($id: ID!, $cursor: Int) { wishlist(id: $id) { title wishes(input: {cursor: $cursor, limit: ' + PAGE + '}) { data { id title price currency quantity url photos deletedAt reservations { quantity } } totalCount } } }';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const web = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href.slice(0, 2000) : ''; } catch { return ''; } };
const photo = u => /^https:\/\/img\.gowish\.com\//.test(u || '') ? web(u) : '';
const taken = w => !Array.isArray(w.reservations) || w.reservations.reduce((n, r) => n + (+r?.quantity || 1), 0) >= Math.max(1, +w.quantity || 1); // kan det ikke ses, vises ønsket ikke
export const tidy = w => ({ id: String(w.id), title: String(w.title || '').replace(/\s+/g, ' ').trim().slice(0, 300), price: Math.max(0, +w.price || 0), currency: String(w.currency || '').slice(0, 5), url: web(w.url), img: photo((Array.isArray(w.photos) ? w.photos : [])[0]) });

export async function handle(req, env) {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ message: 'method' }, 405);
  const call = (url, init) => fetch(url, { signal: AbortSignal.timeout(12000), ...init });
  try {
    const auth = req.headers.get('authorization') || '';
    const u = auth ? await call(env.url + '/auth/v1/user', { headers: { apikey: env.key, Authorization: auth } }) : null;
    if (!u?.ok) return json({ message: 'auth' }, 401);
    const { list } = await req.json().catch(() => ({}));
    if (!/^[\w-]{6,40}$/.test(list || '')) return json({ message: 'list' }, 400);
    const wishes = []; let title = '';
    for (let cursor = 0; cursor < MOST; cursor += PAGE) {
      const r = await call(SKY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: QUERY, variables: { id: list, cursor } }) });
      const j = await r.json().catch(() => null), l = j?.data?.wishlist;
      if (!l) return j?.errors?.some(e => [403, 404].includes(+e?.extensions?.code)) ? json({ message: 'gone' }, 404) : json({ message: 'sky' }, 502);
      if (!Array.isArray(l.wishes?.data)) return json({ message: 'sky' }, 502);
      title = String(l.title || '').slice(0, 120);
      wishes.push(...l.wishes.data);
      if (!l.wishes.data.length || wishes.length >= l.wishes.totalCount) break;
    }
    const seen = new Set();
    return json({ title, wishes: wishes.filter(w => w?.id && !w.deletedAt && !taken(w) && !seen.has(w.id) && seen.add(w.id)).map(tidy).filter(w => w.title) });
  } catch (e) { console.error(e.name); return json({ message: 'sky' }, e.name === 'TimeoutError' ? 504 : 502); }
}
