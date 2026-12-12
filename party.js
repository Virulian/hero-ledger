// Hero Ledger: a party at the table. The phones in one party pass small messages to each other: each player's summary
// (HP, AC, saves, conditions, buffs), buffs shared from one sheet to others, a check on an ally and the GM's answer, and
// the GM's changes to a sheet. Whole characters are never sent.
//
// Transport: a relay server (RELAY) once one is running; until then, and for testing, a BroadcastChannel, which links
// the tabs of one browser on one device.
//
// Messages (every one carries from: the sender's member id):
//   hello { role, n }                     joined; everyone answers with their own state
//   state { role, s }                     a player's summary (see summary() in app.js); GMs send role only
//   bye {}                                left the party
//   offer { to: [ids], key, n, fx, note, by, force }   a buff for these players (force: added without asking)
//   took { key, ok }                      a player accepted (ok) or turned down an offer
//   end { key }                           the buff ended: off every sheet it was shared to
//   force { key, to }                     the GM adds an offer a player hasn't answered
//   check { target, skill, d20, total }   a player checks on an ally; the GM decides what it shows
//   reveal { to, target, level, s }       the GM's answer: level 'status' | 'exact' | 'none', s the ally's summary then
//   gm { target, op, n, k }               the GM changes a sheet: op 'damage' | 'heal' (n HP), 'cond' | 'uncond' (k condition)

export const RELAY = '';

// Party codes: 4 letters and digits, without the ones that are easy to misread (0/O, 1/I).
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode() {
  const a = new Uint32Array(4); crypto.getRandomValues(a);
  return [...a].map((n) => ALPH[n % ALPH.length]).join('');
}
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

// Join a party. onMsg gets every message from the others, and { t: 'open' } once connected (again after a reconnect).
// Returns { send(msg), close() }.
export function connect(code, me, onMsg) {
  let ch = null, ws = null, closed = false, wait = 1000;
  const send = (m) => {
    const msg = { ...m, from: me };
    if (ws) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); } else ch?.postMessage(msg);
  };
  if (RELAY) {
    const open = () => {
      ws = new WebSocket(`${RELAY}?room=${encodeURIComponent(code)}`);
      ws.onopen = () => { wait = 1000; onMsg({ t: 'open' }); };
      ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m && m.from !== me) onMsg(m); };
      // Phones at the table lock and sleep: come back on our own, a little slower each time (at most every 15 s).
      ws.onclose = () => { if (!closed) { setTimeout(open, wait); wait = Math.min(15000, wait * 2); } };
    };
    open();
    addEventListener('visibilitychange', () => { if (!closed && document.visibilityState === 'visible' && ws?.readyState > 1) open(); });
  } else {
    ch = new BroadcastChannel('hl-party-' + code);
    ch.onmessage = (e) => { if (e.data && e.data.from !== me) onMsg(e.data); };
    queueMicrotask(() => onMsg({ t: 'open' }));
  }
  return { send, close() { closed = true; ws?.close(); ch?.close(); } };
}

// How hurt someone looks, in words and a shape (never colour alone): what a check shows at the "status" level.
export function hpState(cur, max) {
  if (cur <= 0) return { k: 'down', mark: '✕', t: 'Down' };
  if (cur >= max) return { k: 'unhurt', mark: '●', t: 'Unhurt' };
  if (cur > max / 2) return { k: 'wounded', mark: '◐', t: 'Wounded' };
  return { k: 'badly', mark: '◆', t: 'Badly wounded' };
}

// "just now", "3 min ago", "2 h ago".
export function ago(at, now = Date.now()) {
  const m = Math.floor((now - at) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
}
