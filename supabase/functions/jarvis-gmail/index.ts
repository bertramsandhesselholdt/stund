/* Jarvis: læser Gmail for den, der er logget ind. Alt det, der sker, står i gmail.mjs, så det kan testes med node.
   Lægges op med verify_jwt slået fra: Google sender brugeren tilbage uden login, og de andre kald tjekkes af funktionen selv. */
import { handle } from './gmail.mjs';

const fromDict = (name: string) => { try { const d = JSON.parse(Deno.env.get(name) || '{}'); return d.default || Object.values(d)[0] || ''; } catch { return ''; } };
const env = {
  url: Deno.env.get('SUPABASE_URL')!,
  key: (fromDict('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '') as string,
  id: (Deno.env.get('GOOGLE_CLIENT_ID') || '').trim(),
  secret: (Deno.env.get('GOOGLE_CLIENT_SECRET') || '').trim(),
  app: Deno.env.get('JARVIS_URL') || 'https://bertramsandhesselholdt.github.io/stund/',
};
Deno.serve(req => handle(req, env));
