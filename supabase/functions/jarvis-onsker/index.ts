/* Jarvis: læser en delt ønskeliste fra Ønskeskyen. Alt det, der sker, står i onsker.mjs, så det kan testes med node.
   Lægges op med verify_jwt slået fra, fordi funktionen selv tjekker, hvem der kalder. */
import { handle } from './onsker.mjs';

const fromDict = (name: string) => { try { const d = JSON.parse(Deno.env.get(name) || '{}'); return d.default || Object.values(d)[0] || ''; } catch { return ''; } };
const env = { url: Deno.env.get('SUPABASE_URL')!, key: (fromDict('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '') as string };
Deno.serve(req => handle(req, env));
