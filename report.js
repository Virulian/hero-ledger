// Problem reports. The app keeps the last few errors it hit (on this phone only), and "Report a problem" (Menu) turns a
// description plus those details into text the player sends through the phone's share sheet. Nothing is uploaded here.
export const ERR_KEY = 'heroLedger.errors';
export const MAX_ERRORS = 5;

export function readErrors(store) {
  try { const l = JSON.parse(store.getItem(ERR_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
// e: { m message, at where (file:line), v app version }. Keeps the newest MAX_ERRORS; a repeat of the last one only counts up.
export function logError(store, e, now = new Date()) {
  const m = String(e.m || 'Unknown error').slice(0, 300), at = String(e.at || '').slice(0, 80);
  const l = readErrors(store), last = l[l.length - 1];
  if (last && last.m === m && last.at === at) last.n = (last.n || 1) + 1;
  else l.push({ t: now.toISOString(), v: String(e.v || ''), m, at });
  try { store.setItem(ERR_KEY, JSON.stringify(l.slice(-MAX_ERRORS))); } catch { /* storage full: skip */ }
}
export const clearErrors = (store) => { try { store.removeItem(ERR_KEY); } catch { /* ignore */ } };
// "https://host/hero-ledger/app.js:781:96" -> "app.js:781"
export const shortAt = (file, line) => (file ? `${String(file).split(/[?#]/)[0].split('/').filter(Boolean).pop() || ''}${line ? ':' + line : ''}` : '');

// The report: what the player wrote, then what helps find the problem. character: { name, line, link } or null.
export function reportText({ text, version, device, screen, installed, tab, character, errors }) {
  const when = (t) => String(t || '').replace('T', ' ').slice(0, 16);
  const lines = [
    'Hero Ledger problem report',
    '',
    String(text || '').trim() || '(no description)',
    '',
    `App ${version} · ${installed ? 'installed app' : 'browser tab'} · tab: ${tab || '?'} · screen ${screen}`,
    `Device: ${device}`,
    character ? `Character: ${character.name} (${character.line})` : 'Character: not included',
  ];
  if (errors?.length) {
    lines.push(`Recent app errors (${errors.length}):`);
    for (const e of errors) lines.push(`- ${when(e.t)} · v${e.v} · ${e.m}${e.at ? ` (${e.at})` : ''}${e.n > 1 ? ` ×${e.n}` : ''}`);
  } else lines.push('Recent app errors: none');
  if (character?.link) lines.push('', 'Character link (opens a copy in Hero Ledger):', character.link);
  return lines.join('\n');
}
