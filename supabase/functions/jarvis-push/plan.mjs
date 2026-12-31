/* Hvilke beskeder skal en enhed have lige nu? Rene regler uden net, så de kan testes med node.
   Datoerne følger samme regler som due() i js/core.js. */
const iso = d => d.toISOString().slice(0, 10), at = s => new Date(s + 'T12:00:00Z');
export const addDays = (s, n) => { const d = at(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const addMonths = (s, n) => { const d = at(s), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return iso(d); };
const diff = (a, b) => Math.round((at(b) - at(a)) / 864e5);
const step = (s, t) => t.unit === 'm' ? addMonths(s, t.every) : addDays(s, t.every * (t.unit === 'w' ? 7 : 1));
const isTime = v => /^\d\d:\d\d$/.test(v || ''), mins = v => +v.slice(0, 2) * 60 + +v.slice(3);
const lastDone = t => (t.log || []).reduce((a, x) => x > a ? x : a, '').slice(0, 10);

const pace = (n, i) => Math.ceil(n * (i + 1) / 7);
function timesDue(t, T) { // "5 gange om ugen", samme regler som i js/core.js
  const last = lastDone(t), i0 = (at(T).getUTCDay() + 6) % 7, mon = addDays(T, -i0), end = addDays(mon, 7);
  const n = new Set((t.log || []).map(x => x.slice(0, 10)).filter(x => x >= mon && x < end)).size;
  if (t.next && t.next >= T && t.next >= last) return t.next;
  if (t.start > T && !last) return t.start;
  if (n < t.times) for (let i = i0 + (last === T ? 1 : 0); i < 7; i++) if (t.times >= 5 || pace(t.times, i) > n) return addDays(mon, i);
  return end;
}
export function due(t, T = iso(new Date())) {
  if (t.kind !== 'chore') return t.date || '';
  if (t.times) return timesDue(t, T);
  const last = lastDone(t);
  if (t.next && t.next >= last) return t.next;
  if (!last) return t.start || '';
  if (t.anchor !== 'fixed') return step(last, t);
  let d = t.start, i = 0;
  while (d <= last && i++ < 2000) d = step(d, t);
  return d;
}

/* Klokken dér, hvor enheden er */
export function localNow(tz, now = new Date()) {
  let f;
  const opt = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  try { f = new Intl.DateTimeFormat('en-CA', { ...opt, timeZone: tz }); } catch { f = new Intl.DateTimeFormat('en-CA', { ...opt, timeZone: 'Europe/Copenhagen' }); }
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}

const names = (xs, n = 3) => { const a = xs.slice(0, n).map(t => t.title), more = xs.length - a.length; return a.join(', ') + (more ? ` og ${more} mere` : ''); };
const things = n => n === 1 ? '1 ting' : n + ' ting';
export const PREFS = { morning: '08:00', evening: '20:00', before: 30 };
const LATE = 120; // en besked, der er mere end to timer forsinket, bliver ikke sendt

/* items: {goals:[],tasks:[]}, now: {day,min}, sent: {nøgle:dag}. Giver [{key,title,body,badge}] */
export function messages(items, prefs, now, sent = {}) {
  const p = { ...PREFS, ...prefs }, T = now.day, out = [], tasks = items.tasks || [], goals = items.goals || [];
  const todo = tasks.filter(t => t.kind === 'chore' ? lastDone(t) !== T : !t.done), on = todo.filter(t => due(t, T) === T);
  const late = todo.filter(t => t.kind === 'chore' && due(t, T) && due(t, T) < T), badge = on.length + late.length;
  const due0 = v => isTime(v) && now.min >= mins(v) && now.min < mins(v) + LATE;
  const add = m => { if (!sent[m.key]) out.push({ ...m, badge }); };
  const byTime = xs => [...xs].sort((a, b) => (a.time || '99') < (b.time || '99') ? -1 : 1);

  if (due0(p.morning)) {
    const body = [], missed = tasks.filter(t => t.kind === 'once' && !t.done && t.date === addDays(T, -1));
    const all = [...byTime(on).map(t => t.time ? { title: `${t.title} kl. ${t.time}` } : t), ...late];
    if (all.length) body.push(names(all, 4) + '.');
    if (missed.length) body.push(`I går nåede du ikke ${names(missed, 2)}.`);
    for (const g of goals) if (!g.archived && [1, 7].includes(g.deadline ? diff(T, g.deadline) : 0)) body.push(`${diff(T, g.deadline) === 1 ? 'I morgen' : 'Om en uge'} er der deadline på “${g.name}”.`);
    if (body.length) add({ key: 'morgen:' + T, title: all.length ? `Godmorgen. ${things(all.length)} i dag` : 'Godmorgen', body: body.join(' ') });
  }
  if (+p.before > 0) for (const t of on) if (isTime(t.time)) {
    const left = mins(t.time) - now.min;
    if (left > 0 && left <= +p.before) add({ key: `tid:${t.id}:${T}:${t.time}`, title: t.title, body: `Kl. ${t.time}, om ${left} min.` });
  }
  if (due0(p.evening)) {
    const rest = on.filter(t => !isTime(t.time) || mins(t.time) > now.min), sunday = at(T).getUTCDay() === 0, body = [];
    if (rest.length) body.push(`Du mangler ${names(rest)}. Når du det ikke, så sig til, så finder vi en ny dag.`);
    if (sunday) {
      const from = addDays(T, -6), n = tasks.reduce((a, t) => a + (t.kind === 'chore' ? (t.log || []) : t.done && t.doneAt ? [t.doneAt] : []).filter(x => x.slice(0, 10) >= from).length, 0);
      if (n) body.push(`Du har klaret ${things(n)} i denne uge. Dit tilbageblik ligger i Jarvis.`);
    }
    if (body.length) add({ key: 'aften:' + T, title: rest.length ? `${things(rest.length)} tilbage i dag` : 'Ugen der gik', body: body.join(' ') });
  }
  return out;
}
export const prune = (sent, day) => Object.fromEntries(Object.entries(sent || {}).filter(([, d]) => d >= addDays(day, -2)));
