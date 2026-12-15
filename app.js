// app.js: the UI. Rules math lives in rules.js.
import * as R from './rules.js';
import * as Share from './share.js';
import * as Party from './party.js';
import * as Samples from './samples.js';
import * as Report from './report.js';
import * as HB from './homebrew.js';
import { icon, statIcon, gearIcon, slotIcon, trackerIcon, crestSvg, crestLook, crestLetters, markSvg } from './icons.js';
import CHANGES from './changes.js';
import USES from './data/text/uses.js';

const APP_VERSION = '0.90.0';
// On the test server, ?slot=2 keeps a second, separate set of characters, so two tabs can play two phones in a party.
const KEY = 'heroLedger.v1' + ((['localhost', '127.0.0.1'].includes(location.hostname) && (location.search.match(/[?&]slot=(\w+)/) || [])[1]) ? '.' + location.search.match(/[?&]slot=(\w+)/)[1] : '');
// Keep the last few errors on this phone, for Settings → Report a problem.
addEventListener('error', (e) => Report.logError(localStorage, { m: e.message, at: Report.shortAt(e.filename, e.lineno), v: APP_VERSION }));
addEventListener('unhandledrejection', (e) => {
  const r = e.reason, top = String(r?.stack || '').split('\n').find((x) => /\.js:\d+/.test(x)) || '';
  const m = top.match(/([^/\s(]+\.js):(\d+)/);
  Report.logError(localStorage, { m: r?.message || String(r), at: m ? `${m[1]}:${m[2]}` : '', v: APP_VERSION });
});
const { ABILITIES, ABILITY_NAMES, signed } = R;

// ---------- Storage ----------
const DEFAULT_SETTINGS = () => ({ theme: 'auto', tab: 'sheet', open: {}, wake: false, dimAfter: 2, textSize: 'normal', gearSort: 'slot',
  firstUse: Date.now(), lastBackup: 0, seenVersion: '', haptics: true, banner: 'full', classColours: true, headings: 'ribbon', topMark: 'menu', font: 'cinzel', motion: true, welcomed: true, featLayout: 'boxes' });
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.characters) && s.characters.length) {
      s.characters = s.characters.map(R.normalize);
      s.settings = { ...DEFAULT_SETTINGS(), ...(s.settings || {}) };
      s.homebrew = HB.cleanAll(s.homebrew);
      s.rolls = s.rolls && typeof s.rolls === 'object' && !Array.isArray(s.rolls) ? s.rolls : {};
      if (!s.characters.some((c) => c.id === s.activeId)) s.activeId = s.characters[0].id;
      return s;
    }
  } catch (e) { console.warn('Load failed', e); }
  const c = freshHero();
  // A first visit: the welcome screen shows, and a sample picked there replaces this blank hero if it's still untouched.
  return { schema: 1, activeId: c.id, characters: [c], homebrew: HB.emptyHomebrew(), rolls: {}, settings: { ...DEFAULT_SETTINGS(), seenVersion: APP_VERSION,
    welcomed: false, blank: { id: c.id, at: c.updated }, open: { identity: true, classes: true, abilities: true } } };
}
// A brand-new hero goes through normalize like a saved one, so every field the screens read is there
// (before 0.32 a new hero had no weapon proficiency list and the Build tab failed to draw).
function freshHero() { return R.normalize(R.newCharacter('New hero')); }
let store = loadStore();
queueMicrotask(() => save()); // keep any upgrade of old saves
let saveTimer = null;
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  try { localStorage.setItem(KEY, JSON.stringify(store)); }
  catch (e) { toast('Could not save on this device: ' + e.message); }
}
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); };
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const master = () => store.characters.find((c) => c.id === store.activeId);
// The sheet on screen: the character, or one of its companions (store.settings.pet holds the companion's id).
const char = () => { const m = master(); return (store.settings.pet && (m?.pets || []).find((p) => p.id === store.settings.pet)) || m; };
let D, DL;
// Recompute every number, plus how much buffs and conditions moved each one.
const LOAD_NAMES = { light: 'Light load', medium: 'Medium load', heavy: 'Heavy load', over: 'Overloaded' };
let featsReady = false;   // feat slots are filled in once the feat list (data/feats.js) has loaded
function recalc() {
  const m = master(), c = char();
  if (featsReady) R.placeFeats(c, featEntry);
  R.placePicks(c);
  R.syncRuleUses(c, USES);
  R.syncFeats(c);
  R.syncPets(m);
  if (c !== m) R.syncPet(m, c, R.compute(m));   // a companion's numbers follow its master
  D = R.compute(c); DL = R.effectDeltas(c, D);
  D.worth = +R.worthGp(char().money).toFixed(2);
  D.gear.loadName = LOAD_NAMES[D.gear.load];
}
recalc();
const ui = { choiceOpen: null, fcOpen: null, classOpen: null, spellOpen: null, skillEdit: false, skillFilter: 'all', nextRoll: new Set(), fxEdit: null, library: false, gearEdit: null, trkEdit: null, trkLib: false, cstEdit: null };

// Remove an item from a list now, with Undo on the toast instead of an "are you sure?" pop-up.
// The character a Characters-card row's button is about (the open one when the button has no row).
const rowChar = (b) => store.characters.find((x) => x.id === b.dataset.id) || master();
function deleteCharacter(c) {
  store.characters = store.characters.filter((x) => x.id !== c.id);
  if (!store.characters.length) store.characters.push(freshHero());
  if (!store.characters.some((x) => x.id === store.activeId)) store.activeId = store.characters[0].id; recalc(); saveNow(); render(); toast(`Deleted ${c.name || 'the character'}.`);
}
function removeWithUndo(list, item, label, extraUndo) {
  const i = list.indexOf(item);
  if (i < 0) return;
  list.splice(i, 1); touched(); render();
  toast(`Deleted ${label}.`, 'Undo', () => { list.splice(Math.min(i, list.length), 0, item); extraUndo?.(); touched(); render(); });
}
let editVer = 0;   // counts edits, so the header's undo goes away once anything else changes (0.88.1)
// keepUndo: a change that belongs to the action just taken (the ki chip in its flurry) keeps that action's undo arrow.
function touched(keepUndo = false) {
  const keep = keepUndo && ui.undo && ui.undo.ver === editVer && ui.undo.who === master().id;
  editVer++;
  if (keep) ui.undo.ver = editVer;
  else if (ui.undo && ui.undo.ver >= 0 && ui.undo.ver !== editVer) { ui.undo = null; renderTop(); }
  R.syncClasses(char());
  char().updated = master().updated = Date.now();
  save();
  recalc();
}

// ---------- Helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const step = (o, seg) => (o == null ? undefined : seg.startsWith('#') ? o.find((x) => x.id === seg.slice(1)) : o[seg]);
const getPath = (obj, path) => path.split('.').reduce(step, obj);
function setPath(obj, path, value) {
  const segs = path.split('.');
  const parent = segs.slice(0, -1).reduce(step, obj);
  if (parent) parent[segs.at(-1)] = value;
}
const iters = (list) => list.map(signed).join('/');
const lb = (n) => `${+R.num(n).toFixed(2)} lb`;
// A small ▲/▼ badge when buffs or conditions changed a number (shape and colour both say which way).
const mark = (k) => {
  const v = DL[k];
  return v ? `<span class="fx-mark ${v > 0 ? 'up' : 'down'}" title="${v > 0 ? 'Raised' : 'Lowered'} by active effects">${v > 0 ? '▲' : '▼'}${Math.abs(v)}</span>` : '';
};
const markKey = (k) => (k.startsWith('abilities.') ? 'ab.' + k.slice(10) : k.startsWith('saves.') ? 'save.' + k.slice(6) : k);
const sizeName = (k) => R.sizeOf(k).name;
// A sample's two lines: race and classes in the Characters list's own format (archetypes after a dot), then its pitch.
const sampleLines = (x) => {
  const cls = x.classes.map((k) => `${R.CLASSES[k.c]?.name || k.c} ${k.lv}`).join(' / ');
  const arch = x.classes.flatMap((k) => k.arch || []).join(', ');
  return `<small>${esc([`${x.race} ${cls}`, arch].filter(Boolean).join(' · '))}</small><small class="sample-pitch">${esc(x.blurb)}</small>`;
};
const classLine = (c) => {
  const cls = c.classes.filter((x) => R.num(x.level) > 0).map((x) => `${x.name} ${x.level}`).join(' / ');
  return [c.race, cls].filter(Boolean).join(' ') || 'No class yet';
};

// Form controls bound to the character by data-path.
const numIn = (path, label, opts = {}) => `
  <label class="field">${opts.bare ? '' : `<span>${label}</span>`}
    <input type="number" data-path="${path}" data-kind="${opts.optional ? 'optnum' : 'num'}" ${opts.bare ? `aria-label="${esc(label)}"` : ''}
      value="${esc(getPath(char(), path))}" ${opts.min != null ? `min="${opts.min}"` : ''}
      ${opts.placeholder ? `placeholder="${esc(opts.placeholder)}"` : ''} ${opts.min === 0 ? 'inputmode="numeric"' : ''}></label>`;
const textIn = (path, label, placeholder = '') => `
  <label class="field"><span>${label}</span>
    <input type="text" data-path="${path}" data-kind="text" value="${esc(getPath(char(), path))}" placeholder="${esc(placeholder)}" autocomplete="off"></label>`;
const selectIn = (path, label, options) => {
  const cur = String(getPath(char(), path) ?? '');
  return `<label class="field"><span>${label}</span><select data-path="${path}" data-kind="${options.kind || 'text'}">
    ${options.list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}
  </select></label>`;
};
const checkIn = (path, label) => `
  <label class="check"><input type="checkbox" data-path="${path}" data-kind="bool" ${getPath(char(), path) ? 'checked' : ''}> ${label}</label>`;
// A live number: updated in place while typing, without redrawing the form.
const out = (path, fmt = 'plain') => {
  const v = getPath(D, path);
  return `<span data-out="${path}" data-fmt="${fmt}">${fmt === 'signed' ? signed(v) : esc(v)}</span>`;
};

// ---------- Header ----------
const PAW = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="16" rx="4.2" ry="3.6"/><circle cx="6" cy="10.5" r="1.7"/><circle cx="9.5" cy="6.5" r="1.7"/><circle cx="14.5" cy="6.5" r="1.7"/><circle cx="18" cy="10.5" r="1.7"/></svg>';
function renderTop() {
  const c = char(), m = master();
  const order = [m, ...(m.pets || [])], next = order[(order.indexOf(c) + 1) % order.length];
  const line = c.pet ? `${c.pet.base?.n || ''} · ${R.PET_KINDS[c.pet.kind].toLowerCase()} of ${m.name || 'your character'}`
    : `${classLine(c)}${c.classes.filter((x) => R.num(x.level) > 0).length > 1 ? ` · level ${D.level}` : ''}`;
  const markLeft = store.settings.topMark === 'left';
  $('#top').innerHTML = `${markLeft ? markSvg(30, 'top-mark') : ''}
    <div class="who"><div class="name">${esc(c.name || 'Unnamed hero')}</div>
      <div class="line">${esc(line)}${D.size.key !== 'M' ? ` · ${D.size.name}` : ''}</div></div>
    ${undoReady() ? `<button class="icon-btn undo-btn" data-act="undo" aria-label="Undo: ${esc(ui.undo.msg)}" title="Undo: ${esc(ui.undo.msg)}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>` : ''}
    ${order.length > 1 ? `<button class="icon-btn pet-btn" data-act="pet-flip" aria-label="Switch to ${esc(next.name || 'your character')}" ${c.pet ? 'aria-pressed="true"' : ''}>${PAW}</button>` : ''}
    <button class="icon-btn${markLeft ? '' : ' mark-btn'}" data-act="menu" aria-label="Menu: characters, party, samples, compendium, homebrew" ${store.settings.tab === 'menu' ? 'aria-current="page"' : ''}>
      ${markLeft ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>' : markSvg(32)}${backupDue() ? '<span class="dot" title="Time for a backup"></span>' : ''}</button>
    <button class="icon-btn" data-act="settings" aria-label="Settings: look, screen, what’s new, report a problem, about" ${store.settings.tab === 'settings' ? 'aria-current="page"' : ''}>${icon('gear')}</button>`;
}

// ---------- Sheet tab ----------
const STATUS_TEXT = {
  ok: 'Up and fighting', staggered: 'Staggered (nonlethal = HP)', unconscious: 'Unconscious (nonlethal)',
  disabled: 'Disabled (0 HP)', dying: 'Dying', dead: 'Dead',
};
const tile = (key, label, value, cls = '', sub = '') => {
  const isAb = key.startsWith('abilities.');
  const m = mark(markKey(key));
  return `<button class="stat ${cls}" data-show="${key}"><span class="lbl">${icon(statIcon(key))}${label}</span>${!isAb ? m : ''}<span class="big">${value}</span>${sub !== '' ? `<span class="sm">${sub}${isAb ? ' ' + m : ''}</span>` : ''}</button>`;
};

// ---------- Card headings ----------
// Every card's heading carries an icon. Settings → Look picks the style: a bookmark ribbon hanging from the card's top edge
// (the default), a tinted icon tab with a fading rule, or plain. Ribbons and tabs take the class colour (--tint).
const ACTION_ICON = { standard: 'combat', move: 'speed', full: 'melee', swift: 'init', free: 'sparkle' };
function head(title, ic) {
  const style = store.settings.headings || 'ribbon';
  if (style === 'plain') return `<h2>${title}</h2>`;
  const tag = style === 'ribbon' ? `<span class="bm">${icon(ic)}</span>` : `<span class="hd-tab">${icon(ic)}</span>`;
  return `<h2 class="hd hd-${style}">${tag}<span class="hd-t">${title}</span></h2>`;
}

// ---------- Hero banner ----------
// The top of the Sheet: crest (or the player's picture), name, race and class, HP, and AC, initiative and speed.
// Settings → Look picks full or compact, and whether crests take their class's colour.
const tintStyle = (c) => {
  const L = crestLook(c);
  return L.tint && store.settings.classColours !== false ? ` style="--tint:${L.tint}${L.tint2 ? `;--tint2:${L.tint2}` : ''}"` : '';
};
const crestOf = (c, size) => crestSvg(c, size, esc);
const portraitOf = (c, size) => (c.portrait
  ? `<span class="portrait ${size}"><img src="${esc(c.portrait)}" alt=""><span class="crest-badge">${icon(crestLook(c).icon)}</span></span>` : crestOf(c, size));
function heroBanner(c, hp, low, pct, tempPct) {
  const sub = c.pet ? `${c.pet.base?.n || ''} · ${R.PET_KINDS[c.pet.kind].toLowerCase()} of ${master().name || 'your character'}`
    : [classLine(c), c.deity].filter(Boolean).join(' · ');
  const bar = `<div class="bar" role="img" aria-label="${hp.current} of ${hp.max} hit points">
      <span class="fill ${low ? 'low' : ''}" style="width:${pct}%"></span><span class="temp" style="width:${tempPct}%"></span></div>`;
  const head = (size) => `<div class="hero-head">${portraitOf(c, size)}
      <div class="hero-who"><div class="hero-name">${esc(c.name || 'Unnamed hero')}</div><div class="hero-sub">${esc(sub)}</div></div>`;
  if (store.settings.banner === 'compact') {
    return `<section class="card hero-banner compact"${tintStyle(c)}>${icon(crestLook(c).icon, 'hero-mark')}
      ${head('md')}<button class="hero-hp" data-act="hp" aria-label="Hit points, tap to change"><b>${hp.current}</b><small>of ${hp.max} HP${hp.temp ? ` · +${hp.temp} temp` : ''}</small></button></div>
      ${bar}${low ? `<p class="hp-status warn">${STATUS_TEXT[hp.status]}</p>` : ''}
    </section>`;
  }
  const q = (key, label, value) => `<button class="hero-q" data-show="${key}"><span class="v">${icon(statIcon(key))}${value}</span><small>${label}</small></button>`;
  return `<section class="card hero-banner"${tintStyle(c)}>${icon(crestLook(c).icon, 'hero-mark')}
    ${head('lg')}</div>
    ${bar}
    <div class="hp-line"><span><b>${hp.current}</b> / ${hp.max} HP${mark('hp')}</span><span class="hp-status ${low ? 'warn' : ''}">${STATUS_TEXT[hp.status]}</span></div>
    <div class="pills">
      <span class="pill">Temp <b>${hp.temp}</b></span>
      <span class="pill">Nonlethal <b>${hp.nonlethal}</b></span>
      <span class="pill">Damage taken <b>${R.num(c.hp.damage)}</b></span>
    </div>
    <div class="hero-quick">${q('ac', 'AC', D.ac.total)}${q('init', 'Init', signed(D.init.total))}${q('speed', 'Speed', D.speed.total)}</div>
    <div class="btn-row gap-top">
      <button class="btn primary" data-act="hp">Damage / heal</button>
      <button class="btn ghost" data-show="hp">How max HP adds up</button>
    </div>
  </section>`;
}

function viewSheet() {
  const c = char(), hp = D.hp;
  const pct = hp.max > 0 ? Math.max(0, Math.min(100, (hp.current / hp.max) * 100)) : 0;
  const tempPct = hp.max > 0 ? Math.min(100 - pct, (hp.temp / hp.max) * 100) : 0;
  const low = hp.status !== 'ok' || hp.current <= hp.max / 4;
  const attacks = D.attacks.length
    ? D.attacks.map((a) => `
      <div class="atk">
        <button data-show="attacks.#${a.id}.hit"><div class="n">${icon(a.kind === 'ranged' ? 'ranged' : 'melee')} ${esc(a.name)}</div>
          <div class="meta">${a.kind === 'ranged' ? 'Ranged' : 'Melee'} · crit ${esc(a.crit)}${a.notes ? ' · ' + esc(a.notes) : ''}</div></button>
        <button data-show="attacks.#${a.id}.dmg" style="text-align:right"><div class="hit">${mark('hit.' + a.id)}${iters(a.attacks)}</div>
          <div class="meta">${mark('dmg.' + a.id)}${esc(a.damageText)} dmg</div></button>
      </div>${ammoLine(a.id)}`).join('')
    : emptyState('melee', 'No weapons yet', 'Add them on the <button class="link" data-tab-go="build" data-open="gear">Build page</button>.');

  const strip = D.effects.length
    ? `<button class="fx-strip" data-tab-go="combat"><span class="grow"><b>Active:</b> ${esc(D.effects.map((e) => e.name).join(', '))}</span><span class="go">Manage ›</span></button>`
    : '';
  return `${whatsNewCard()}${strip}
  ${heroBanner(c, hp, low, pct, tempPct)}

  <section class="card">
    ${head('Abilities', 'str')}
    <div class="grid g3">
      ${ABILITIES.map((a) => tile('abilities.' + a, a.toUpperCase(), signed(D.abilities[a].mod), '', D.abilities[a].score)).join('')}
    </div>
  </section>

  <section class="card">
    ${head('Defense', 'shield')}
    <div class="grid g3">
      ${tile('ac', 'AC', D.ac.total, 'hero')}${tile('touch', 'Touch', D.touch.total, 'hero')}${tile('flat', 'Flat-foot', D.flat.total, 'hero')}
    </div>
    <div class="grid g3 gap-top">
      ${tile('saves.fort', 'Fort', signed(D.saves.fort.total))}${tile('saves.ref', 'Reflex', signed(D.saves.ref.total))}${tile('saves.will', 'Will', signed(D.saves.will.total))}
    </div>
    <div class="grid g2 gap-top">
      ${tile('cmd', 'CMD', D.cmd.total, 'mini')}${tile('cmdFlat', 'CMD flat-foot', D.cmdFlat.total, 'mini')}
    </div>
  </section>

  <section class="card">
    ${head('Offense', 'melee')}
    <div class="grid g4">
      ${tile('init', 'Init', signed(D.init.total), 'mini')}${tile('bab', 'BAB', signed(D.bab.total), 'mini')}
      ${tile('cmb', 'CMB', signed(D.cmb.total), 'mini')}${tile('speed', 'Speed', D.speed.total, 'mini', 'ft')}
    </div>
    <div class="grid g2 gap-top">
      ${tile('melee', 'Melee', signed(D.melee.total), 'mini')}${tile('ranged', 'Ranged', signed(D.ranged.total), 'mini')}
    </div>
    <div class="gap-top">${attacks}</div>
  </section>

  ${c.pet ? petCard(c) : `<section class="card">
    <div class="card-head">${head('Load', 'bag')}<button class="link" data-tab-go="gear">Gear ›</button></div>
    <div class="grid g3">
      <div class="stat mini ${D.gear.load !== 'light' ? 'warn' : ''}"><span class="lbl">Carrying</span><span class="big">${+D.gear.weight.toFixed(1)}</span><span class="sm">lb · ${D.gear.loadName.toLowerCase()}</span></div>
      <div class="stat mini"><span class="lbl">Light</span><span class="big">${D.carry.light}</span><span class="sm">lb or less</span></div>
      <div class="stat mini"><span class="lbl">Heavy</span><span class="big">${D.carry.heavy}</span><span class="sm">lb or less</span></div>
    </div>
    ${loadNote()}
  </section>
  ${xpCard()}`}`;
}

// ---------- Companions and familiars ----------
const atkText = (list) => !(list || []).length ? 'no natural attacks' : (list || []).map((a) => `${a.count > 1 ? a.count + ' ' : ''}${a.count > 1 ? (a.n === 'hoof' ? 'hooves' : /s$/.test(a.n) ? a.n : a.n + 's') : a.n} (${a.dice}${a.extra ? ' plus ' + a.extra : ''})${a.sec ? ', secondary' : ''}`).join(', ');
const abLine = (ab, delta = false) => ABILITIES.filter((a) => ab?.[a] !== undefined).map((a) => `${a.charAt(0).toUpperCase() + a.slice(1)} ${ab[a] == null ? '—' : delta ? signed(ab[a]) : ab[a]}`).join(', ');
function advText(adv) {
  return [adv.size ? `grows to ${SIZE_NAME(adv.size)}` : '', adv.nat ? `+${adv.nat} natural armor` : '', adv.atk ? atkText(adv.atk) : '',
    adv.ab ? abLine(adv.ab, true) : '', adv.sq || '', adv.sa || ''].filter(Boolean).join('; ');
}
function petCard(c) {
  if (c.pet.kind === 'eidolon') return eidolonCard(c);
  const P = c.pet, C = P.calc || {}, m = master(), e = P.base || {}, adv = C.adv ? e.adv : null;
  const flags = R.petFlags(m, c);
  const qual = [e.senses, e.sq, adv?.sq].filter(Boolean).join(', ');
  return `<section class="card">
    <div class="card-head">${head(esc(R.PET_KINDS[P.kind]), 'paw')}<button class="link" data-act="pet-flip" data-id="${m.id}">${esc(m.name || 'Master')} ›</button></div>
    <p class="calc">${esc(e.n || '')} · ${P.kind === 'familiar' ? `master level ${C.L}` : `effective druid level ${C.L}`} · ${C.hd} Hit Dice${C.tricks ? ` · ${C.tricks} bonus tricks` : ''}</p>
    ${flags.map((f) => `<p class="hint warn-note">▲ ${esc(f)}.</p>`).join('')}
    <p><b>Speed</b> ${esc(e.speed || '—')}${qual ? ` · ${esc(qual)}` : ''}</p>
    ${e.sa || adv?.sa ? `<p><b>Special attacks</b> ${esc([e.sa, adv?.sa].filter(Boolean).join('; '))}</p>` : ''}
    ${e.cmd ? `<p><b>CMD</b> ${esc(e.cmd)}</p>` : ''}
    ${P.kind === 'familiar' ? `<p><b>You get</b> ${esc(e.bonus || '')}${e.fx ? ' <span class="tag cls">✓ counted on your sheet</span>' : ''}</p>` : ''}
    ${P.tricks ? `<p><b>Tricks</b> ${esc(P.tricks)}</p>` : ''}
    ${C.advNext ? `<p class="hint">At level ${C.advNext}: ${esc(advText(e.adv))}.</p>` : ''}
    <div class="gap-top">${(C.special || []).map(([, n, t]) => `<p class="small-note"><b>${esc(n)}.</b> ${esc(t)}</p>`).join('')}</div>
  </section>`;
}
function petsSection(c, steps = false) {
  const rows = (c.pets || []).map((p) => `<div class="pet-row">
    <button class="list-btn" ${steps ? 'disabled' : `data-act="pet-flip" data-id="${p.id}"`}><span class="grow"><div>${esc(p.name)}</div>
      <small>${esc(R.PET_KINDS[p.pet.kind])} · ${esc(p.pet.base?.n || '')} · level ${R.petLevel(c, p)}${offBook(p.pet.base) ? ' · ▲ book off' : ''}</small></span>${steps ? '' : '<span class="go">Open ›</span>'}</button>
    <button class="x" data-act="pet-remove" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">×</button></div>`).join('');
  return rows + `<div class="btn-row gap-top"><button class="btn small primary" data-act="pick-open" data-list="animals" data-then="pet">+ Animal companion or mount</button>
    <button class="btn small primary" data-act="pick-open" data-list="familiars" data-then="pet">+ Familiar</button>
    ${c.classes.some((cl) => cl.preset === 'summoner') ? '<button class="btn small primary" data-act="pick-open" data-list="eidolons" data-then="pet">+ Eidolon</button>' : ''}
    ${c.classes.some((cl) => cl.preset === 'summoner (unchained)') ? `<button class="btn small primary" data-act="pick-open" data-list="ucforms" data-then="pet">+ Eidolon${c.classes.some((cl) => cl.preset === 'summoner') ? ' (unchained)' : ''}</button>` : ''}</div>
    <p class="hint">${steps ? 'You can set up its sheet once you’ve finished. ' : ''}A companion gets its own sheet: tap the paw at the top to switch. Its level comes from your druid, hunter, ranger, cavalier, samurai or paladin levels (wizard, witch or sorcerer for a familiar, summoner for an eidolon); you can set it yourself on its Build page.</p>`;
}
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const evoName = (x) => `${x.n}${x.choice && x.choice !== 'replace' ? ` (${R.ABILITY_NAMES[x.choice] || R.SKILLS.find((s) => s.key === x.choice)?.name || x.choice})` : x.choice === 'replace' ? ' (in place of claws)' : x.sub && !x.choice && /^(Ability Increase|Grab)$/.test(x.n) ? ' (choose on the Build page)' : ''}`;
const EVO_SENSES = ['Low-Light Vision', 'Scent', 'Keen Scent', 'Blindsense', 'Blindsight', 'Tremorsense', 'See in Darkness', 'Lifesense'];
function eidolonCard(c) {
  const P = c.pet, C = P.calc || {}, E = C.E || {}, m = master(), e = P.base || {};
  const flags = R.petFlags(m, c), evo = P.evo || [];
  const senses = ['darkvision 60 ft', ...evo.filter((x) => EVO_SENSES.includes(x.n)).map((x) => x.n.toLowerCase())].join(', ');
  return `<section class="card">
    <div class="card-head">${head('Eidolon', 'paw')}<button class="link" data-act="pet-flip" data-id="${m.id}">${esc(m.name || 'Summoner')} ›</button></div>
    <p class="calc">${esc(e.n || '')} · ${esc(SIZE_NAME(E.size))} · summoner level ${C.L} · ${C.hd} Hit Dice</p>
    ${flags.map((f) => `<p class="hint warn-note">▲ ${esc(f)}.</p>`).join('')}
    <p><b>Speed</b> ${esc(E.speed || '—')} · ${esc(senses)}</p>
    ${E.reach > 5 ? `<p><b>Reach</b> ${E.reach} ft</p>` : ''}
    <p><b>Evolutions</b> ${E.spent} of ${E.pool} points · ${E.natCount} of ${E.maxAtk} natural attacks</p>
    <div class="gap-top">${evo.map((x) => `<p class="small-note"><b>${esc(evoName(x))}.</b> ${esc(R.evolutionDef(x.n, P)?.s || '')}${x.free ? ' <span class="muted">(base form)</span>' : ''}${C.evoFlags?.[x.id]?.length ? ' ▲' : ''}</p>`).join('')}
      ${(E.sub?.evo || []).map((x) => `<p class="small-note"><b>${esc(evoName(x))}.</b> ${esc(R.evolutionDef(x.n, P)?.s || '')} <span class="muted">(${esc(e.sub)}, ${ordinal(x.sub)} level)</span></p>`).join('')}</div>
    ${E.sub?.notes?.length ? `<div class="gap-top">${E.sub.notes.map(([lv, t]) => `<p class="small-note"><b>${esc(e.sub)}, ${ordinal(lv)}.</b> ${esc(t)}.</p>`).join('')}</div>` : ''}
    <div class="gap-top">${(C.special || []).map(([, n, t]) => `<p class="small-note"><b>${esc(n)}.</b> ${esc(t)}</p>`).join('')}</div>
  </section>`;
}
const ENERGY = [['', 'Choose…'], ['acid', 'Acid'], ['cold', 'Cold'], ['electricity', 'Electricity'], ['fire', 'Fire'], ['sonic', 'Sonic']];
function evoChoice(x, E) {
  const k = R.EVO_CHOICE[x.n], path = `pet.evo.#${x.id}.choice`;
  if (!k) return '';
  const atks = [...new Set((E.atk || []).map((a) => a.n))];
  if (k === 'text') return textIn(path, x.n === 'Damage Reduction' ? 'Alignment' : 'Spell', '');
  const list = { limbs: [['', 'Choose…'], ['arms', 'Arms'], ['legs', 'Legs']], ability: [['', 'Choose…'], ...AB_LIST],
    skill: [['', 'Choose…'], ...R.SKILLS.map((s) => [s.key, s.name])], attack: [['', 'Choose…'], ...atks.map((a) => [a, cap(a)])],
    slam: [['', 'An extra attack (needs arms)'], ['replace', 'In place of its claws']],
    energy: x.n === 'Resistance' || x.n === 'Immunity' ? ENERGY : ENERGY.slice(0, 5) }[k];
  return selectIn(path, { limbs: 'Arms or legs', ability: 'Ability', skill: 'Skill', attack: 'Attack', slam: 'Slam', energy: 'Energy' }[k], { list });
}
function eidolonBuild(c) {
  const P = c.pet, C = P.calc || {}, E = C.E || {}, m = master(), e = P.base || {};
  const auto = R.petLevel(m, { pet: { ...P, lvl: '' } });
  const incN = Math.max(C.incAllowed || 0, (P.inc || []).length);
  const csList = [['', 'Choose…'], ...R.SKILLS.filter((s) => !R.EIDOLON_SKILLS.includes(s.key)).map((s) => [s.key, s.name])];
  const rows = (P.evo || []).map((x) => {
    const d = R.evolutionDef(x.n, P) || {}, fl = C.evoFlags?.[x.id] || [], cost = R.evoCost(P, x, E.size);
    const fields = x.free ? '' : [evoChoice(x, E), R.EVO_MORE.includes(x.n) ? numIn(`pet.evo.#${x.id}.extra`, x.n === 'Large' ? 'Extra points (6 = Huge)' : 'Extra points', { optional: true, min: 0, placeholder: '0' }) : ''].filter(Boolean);
    return `<div class="sub-card gap-top"><div class="head"><span class="grow"><b>${esc(x.free ? evoName(x) : x.n)}</b>
      <small class="muted"> ${x.free ? 'free with the form' : `${cost} point${cost > 1 ? 's' : ''}`}</small>
      ${R.EVO_COUNTED.has(x.n) && !x.free ? ' <span class="tag cls">✓ counted</span>' : ''}</span>
      ${x.free ? '' : `<button class="x" data-act="evo-remove" data-id="${x.id}" aria-label="Remove ${esc(x.n)}">×</button>`}</div>
      <p class="small-note">${esc(d.s || '')}</p>
      ${x.free ? '' : offNote(d)}
      ${fl.map((f) => `<p class="hint warn-note">▲ ${esc(cap1(f))}.</p>`).join('')}
      ${fields.length ? `<div class="grid g2">${fields.join('')}</div>` : ''}</div>`;
  }).join('');
  const over = E.spent > E.pool, many = E.natCount > E.maxAtk, uc = !!e.sub, sub = R.subtypeOf(P);
  // The unchained subtype's own picks: an elemental's element, the ability its ability increase goes to, the protean's grab.
  const steps = sub?.steps || [], when = (k) => steps.find((s) => (s.add || []).some(([, ch]) => ch === k))?.lv;
  const subPicks = !uc ? '' : [sub?.choose === 'element' ? selectIn('pet.elem', 'Element', { list: [['', 'Choose…'], ['air', 'Air'], ['earth', 'Earth'], ['fire', 'Fire'], ['water', 'Water']] }) : '',
    when('*ai') ? selectIn('pet.subAi', `Ability increase at ${ordinal(when('*ai'))}`, { list: [['', 'Choose…'], ...AB_LIST] }) : '',
    when('*grab') ? selectIn('pet.subGrab', 'Grab with', { list: [['', 'Choose…'], ...[...new Set((E.atk || []).map((a) => a.n))].map((a) => [a, cap(a)])] }) : ''].filter(Boolean);
  const subRows = (E.sub?.evo || []).map((x) => `<p class="small-note"><b>${esc(evoName(x))}</b> <span class="muted">(${ordinal(x.sub)} level, free)</span> ${esc(R.evolutionDef(x.n, P)?.s || '')}${R.EVO_COUNTED.has(x.n) ? ' <span class="tag cls">✓ counted</span>' : ''}</p>`).join('');
  return `<div class="grid">${textIn('name', 'Name')}</div>
    <div class="sub-card gap-top"><div class="head"><span class="grow"><b>${esc(e.n || '')}${uc ? '' : ' form'}</b> <small class="muted"> ${srcLine(e)}</small></span>
      <button class="btn small" data-act="pick-open" data-list="${uc ? 'ucforms' : 'eidolons'}" data-then="pet-swap">Change</button></div>
      ${uc ? `<p class="small-note">${esc(e.align || '')}. By the rules its subtype is set once chosen; Change is for fixing a mistake or picking another form.</p>` : ''}
      <p class="small-note">Starts: ${esc(e.speed || '')} · +${e.nat} natural armor · ${esc(savesLine(e))} · ${esc(atkText(e.atk))} · ${esc(abLine(e.ab))}</p>
      <div class="gap-top">${checkIn('pet.small', 'Small (+2 Dex, −4 Str, −2 Con; +1 AC and attack, +4 Stealth)')}</div></div>
    <div class="grid g2 gap-top">${numIn('pet.lvl', 'Summoner level', { optional: true, min: 0, placeholder: `${auto} from ${m.name || 'your classes'}` })}
      ${numIn('pet.hpRoll', 'Hit dice total', { optional: true, min: 0, placeholder: `${Math.floor(R.num(C.hd) * 5.5)} (average)` })}</div>
    <p class="hint">Leave the level empty and it follows ${esc(m.name || 'your character')}’s summoner levels.</p>
    ${incN ? `<div class="grid g2 gap-top">${Array.from({ length: incN }, (_, i) => selectIn(`pet.inc.${i}`, `Ability increase ${i + 1}`, { list: [['', 'Choose…'], ...AB_LIST.map(([k]) => [k, ABILITY_NAMES[k]])] })).join('')}</div>`
      : '<p class="hint">Its first +1 ability score increase comes at summoner level 5.</p>'}
    <p class="gap-top"><b>Class skills</b>: Bluff, Craft, Knowledge (planes), Perception, Sense Motive and Stealth${E.sp?.fly ? ', Fly' : ''}, plus four you choose:</p>
    <div class="grid g2">${[0, 1, 2, 3].map((i) => selectIn(`pet.cs.${i}`, `Class skill ${i + 1}`, { list: csList })).join('')}</div>
    <h3 class="gap-top">Evolutions</h3>
    <p class="${over || many ? 'warn-text' : ''}">${over ? '▲ ' : ''}<b>${E.spent}</b> of ${E.pool} points spent · ${many ? '▲ ' : ''}<b>${E.natCount}</b> of ${E.maxAtk} natural attacks</p>
    ${uc ? `<h3 class="gap-top">From its subtype</h3>${subPicks.length ? `<div class="grid g2">${subPicks.join('')}</div>` : ''}
      ${subRows || '<p class="hint">Nothing yet beyond its free evolutions.</p>'}${E.sub?.pool ? `<p class="small-note">+${E.sub.pool} evolution point${E.sub.pool > 1 ? 's' : ''} in its pool.</p>` : ''}` : ''}
    ${rows}
    <div class="btn-row gap-top"><button class="btn small primary" data-act="pick-open" data-list="${uc ? 'ucevolutions' : 'evolutions'}" data-then="evo">+ Evolution</button></div>
    <p class="hint">The form’s free evolutions cost nothing${uc ? ', and neither do the subtype’s' : ''}. You can swap the others each time ${esc(m.name || 'the summoner')} gains a level.</p>`;
}
function petBuild(c) {
  if (c.pet.kind === 'eidolon') return eidolonBuild(c);
  const P = c.pet, C = P.calc || {}, m = master(), e = P.base || {};
  const auto = R.petLevel(m, { pet: { ...P, lvl: '' } });
  const incN = Math.max(C.incAllowed || 0, (P.inc || []).length);
  return `<div class="grid">${textIn('name', 'Name')}</div>
    <div class="sub-card gap-top"><div class="head"><span class="grow"><b>${esc(e.n || '')}</b>
      <small class="muted"> ${esc((e.src || []).map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b} p. ${pg}`; }).join(' · '))}</small></span>
      <button class="btn small" data-act="pick-open" data-list="${P.kind === 'familiar' ? 'familiars' : 'animals'}" data-then="pet-swap">Change</button></div>
      <p class="small-note">Starts: ${esc(SIZE_NAME(e.size))} · ${esc(e.speed || '')}${e.nat ? ` · +${e.nat} natural armor` : ''} · ${esc(atkText(e.atk) || 'no attacks')} · ${esc(abLine(e.ab))}</p>
      ${e.adv ? `<p class="small-note">At level ${e.adv.lv}: ${esc(advText(e.adv))}${C.adv ? ' <span class="tag cls">✓ has it</span>' : ''}</p>` : ''}</div>
    <div class="grid g2 gap-top">${numIn('pet.lvl', P.kind === 'familiar' ? 'Master level' : 'Effective druid level', { optional: true, min: 0, placeholder: `${auto} from ${m.name || 'your classes'}` })}
      ${P.kind === 'animal' ? numIn('pet.hpRoll', 'Hit dice total', { optional: true, min: 0, placeholder: `${Math.floor(R.num(C.hd) * 4.5)} (average)` }) : '<div></div>'}</div>
    <p class="hint">Leave the level empty and it follows ${esc(m.name || 'your character')}’s classes. Set it for archetypes, Boon Companion and the like.</p>
    ${P.kind === 'animal' ? `
      ${incN ? `<div class="grid g2 gap-top">${Array.from({ length: incN }, (_, i) => selectIn(`pet.inc.${i}`, `Ability increase ${i + 1}`, { list: [['', 'Choose…'], ...AB_LIST.map(([k]) => [k, ABILITY_NAMES[k]])] })).join('')}</div>`
        : '<p class="hint">Its first +1 ability score increase comes at level 4.</p>'}
      <div class="grid gap-top">${textIn('pet.tricks', `Tricks (${C.tricks || 0} bonus, plus any you teach)`, 'attack, come, defend, down, guard, heel…')}</div>
      <div class="gap-top">${checkIn('quadruped', 'Four-legged (carries more)')}</div>`
    : '<p class="hint">A familiar’s Hit Dice, base attack, saves and skill ranks come from you; its Intelligence and natural armor grow with your level.</p>'}`;
}
function petAbilities() {
  return `<div class="ab-row ab-head"><span></span><span>Score</span><span>Item bonus</span><span>Mod</span></div>` + ABILITIES.map((a) => `
    <div class="ab-row"><div class="key">${icon(a)}${a.toUpperCase()}</div><div class="res"><b>${out(`abilities.${a}.score`)}</b></div>
      ${numIn(`abilities.${a}.enh`, `${ABILITY_NAMES[a]} item bonus`, { min: 0, placeholder: '0', bare: true })}
      <div class="res"><b>${out(`abilities.${a}.mod`, 'signed')}</b></div></div>`).join('')
    + '<p class="hint">Scores come from the creature, its level and its increases. Tap a score on the Sheet tab to see how it adds up.</p>';
}

function ammoLine(attackId) {
  const w = char().attacks.find((x) => x.id === attackId);
  const g = w?.ammoId && char().gear.find((x) => x.id === w.ammoId);
  if (!g) return '';
  const n = R.num(g.qty);
  return `<div class="ammo-line"><span>${esc(g.name)}: <b>${n}</b> left</span>
    <button class="btn small" data-act="ammo-use" data-id="${g.id}" ${n > 0 ? '' : 'disabled'}>Use 1</button></div>`;
}
function xpCard() {
  const c = char(), X = R.xpInfo(c.xp, c.xpTrack, D.level);
  const span = X.next == null ? 1 : X.next - X.prev;
  const pct = X.next == null ? 100 : Math.max(0, Math.min(100, ((X.xp - X.prev) / span) * 100));
  return `<section class="card">
    <div class="card-head">${head('Experience', 'levelUp')}<span class="muted sm-text">${{ slow: 'Slow', medium: 'Medium', fast: 'Fast' }[c.xpTrack]} track</span></div>
    <div class="weight"><b>${X.xp.toLocaleString()}</b> XP</div>
    <div class="bar"><span class="fill" style="width:${pct}%"></span></div>
    <p class="calc">${X.next == null ? 'Top level reached.' : `Level ${X.level + 1} at <b>${X.next.toLocaleString()}</b> XP · <b>${X.toNext.toLocaleString()}</b> to go.`}</p>
    ${X.canLevel ? `<p class="hint warn-text">▲ You have enough XP for level ${X.earned}.</p>
      <button class="btn primary big-btn" data-act="level-up">${icon('levelUp')}Add a level</button>` : ''}
    <div class="coin-row xp-row gap-top">
      <input id="xp-amt" type="number" inputmode="numeric" min="0" placeholder="XP earned" aria-label="XP earned">
      <button class="btn primary" data-act="xp-add">Add XP</button>
    </div>
  </section>`;
}
function loadNote() {
  const G = D.gear;
  if (G.load === 'light') return '';
  if (G.load === 'over') return `<p class="hint warn-text">Overloaded: you can only take a 5-foot step. Drop something or leave it behind on the Gear tab.</p>`;
  return `<p class="hint warn-text">${G.loadName}: max Dex ${signed(G.loadMaxDex)}, check penalty −${G.loadAcp}, slower speed, run ×${G.run}. Armor and load penalties don't add up; the worse one counts.</p>`;
}

// ---------- Gear tab ----------
const COIN_LIST = [['pp', 'pp'], ['gp', 'gp'], ['sp', 'sp'], ['cp', 'cp']];
const isArmor = (g) => g.kind === 'armor' || g.kind === 'shield';
const counted = (g) => g.kind === 'ammo' || g.kind === 'consumable';
function armorText(g) {
  const A = R.armorNumbers(g);
  const bits = [`+${A.ac} AC`];
  if (A.maxDex !== '') bits.push(`max Dex ${signed(A.maxDex)}`);
  if (A.acp) bits.push(`check −${A.acp}`);
  if (A.asf) bits.push(`${A.asf}% spell failure`);
  const magic = (g.props || []).map((p) => p.n.toLowerCase()).join(', ');
  if (magic) bits.push(magic);
  return bits.join(', ');
}
// Armor, shields and weapons: the weight box holds the Medium weight; say what it counts as for this character's size.
function sizeWeightNote(x) {
  const k = char().size, m = R.sizeWeightMult(x, k);
  return m === 1 ? '' : `<p class="hint">Made for a ${esc(sizeName(k).toLowerCase())} wearer, it counts as ${lb(R.sizedWeight(x, k))} (${m < 1 ? `${m === 0.5 ? 'half' : `×${m}`}` : `×${m}`} the Medium weight).</p>`;
}
function gearMeta(g) {
  const bits = [];
  if (isArmor(g)) bits.push((g.kind === 'shield' ? 'shield' : `${R.armorNumbers(g).cat || 'light'} armor`) + ' · ' + armorText(g));
  else if (g.kind === 'ammo') bits.push('ammunition');
  const wt = R.sizedWeight(g, char().size), x = R.sizeWeightMult(g, char().size);
  bits.push((R.num(g.qty) > 1 ? `${R.num(g.qty)} × ${lb(wt)} = ${lb(R.num(g.qty) * wt)}` : lb(R.num(g.qty) * wt)) + (x !== 1 ? ` (${sizeName(char().size)})` : ''));
  if (g.carried === false) bits.push('left behind');
  const fx = R.describeEffects(g.effects || []);
  if (fx) bits.push(R.itemActive(g) ? fx : `${fx} when ${g.fits.length ? 'worn' : 'on'}`);
  return bits.join(' · ');
}
// Cursed items (0.71): a tag on the row, and in the editor what it looked like, what it does and how to be rid of it.
const cursedTag = (g) => (g.curse ? ' <span class="tag warn">▲ cursed</span>' : '');
function curseBlock(g) {
  if (!g.curse) return `<button class="link" data-act="gear-curse-on" data-id="${g.id}">Mark as cursed</button>`;
  const fx = R.describeEffects(g.effects || []);
  return `<div class="curse-box">
    <p><b>▲ Cursed.</b> ${g.curse.looks ? `Looked like ${esc(g.curse.looks)}.` : ''}</p>
    <label class="field"><span>What the curse does</span><textarea rows="2" data-path="gear.#${g.id}.curse.s" data-kind="text" placeholder="What your GM told you">${esc(g.curse.s || '')}</textarea></label>
    ${fx ? `<p class="auto-note">✓ ${esc(fx)}, counted on the sheet ${g.fits.length ? 'while worn' : 'while you carry it'}.</p>` : ''}
    <p class="hint">You usually can’t get rid of it until <i>remove curse</i> or <i>break enchantment</i> ends the curse; some need more. Ask your GM.</p>
    <button class="btn small" data-act="gear-curse-off" data-id="${g.id}">Curse lifted</button>
  </div>`;
}
// Artifacts (0.72): a tag on the row, and in the editor minor or major and how it can be destroyed.
const artTag = (g) => (g.art ? ` <span class="tag art">★ ${esc(g.art.g || '')} artifact</span>` : '');
const artBlock = (g) => `<div class="art-box">
    <p><b>★ ${g.art.g === 'major' ? 'Major' : 'Minor'} artifact.</b> It can’t be bought or made, and ordinary attacks and spells can’t destroy it.</p>
    ${g.art.kill ? `<p>How to destroy it: ${esc(g.art.kill)}.</p>` : ''}</div>`;
function gearEditor(g) {
  const p = (f) => `gear.#${g.id}.${f}`;
  const armorFields = isArmor(g) ? `
    <div class="grid g3 gap-top">${numIn(p('ac'), g.kind === 'shield' ? 'Shield bonus' : 'Armor bonus', { min: 0 })}
      ${numIn(p('enh'), 'Enhancement', { min: 0, placeholder: '0' })}${numIn(p('maxDex'), 'Max Dex', { optional: true, placeholder: 'none' })}</div>
    <div class="grid g3 gap-top">${numIn(p('acp'), 'Check penalty', { min: 0, placeholder: '0' })}${numIn(p('asf'), 'Spell failure %', { min: 0 })}
      ${g.kind === 'armor' ? selectIn(p('cat'), 'Category', { list: [['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']] }) : '<span></span>'}</div>
    <div class="gap-top">${checkIn(p('mw'), 'Masterwork (check penalty 1 lower; magic armor counts)')}</div>
    ${magicBlock(g, g.kind)}` : '';
  return `<div class="sub-card gear-editor">
    <div class="grid">${textIn(p('name'), 'Name')}</div>
    ${g.art ? `<div class="gap-top">${artBlock(g)}</div>` : ''}<div class="gap-top">${curseBlock(g)}</div>
    <div class="grid g3 gap-top">${selectIn(p('kind'), 'Kind', { list: R.GEAR_KINDS.map(([k, t]) => [k, t.replace(/ \(.*/, '')]) })}
      ${numIn(p('qty'), counted(g) ? 'How many' : 'Quantity', { min: 0 })}${numIn(p('weight'), R.sizeWeightMult(g, char().size) !== 1 ? 'Weight each (lb, Medium)' : 'Weight each (lb)', { min: 0 })}</div>
      ${sizeWeightNote(g)}
    <h3 class="lib-h">Worn in</h3>
    <div class="toolbar tag-chips">${R.TAGS.map(([k, t]) => `<button class="chip" data-act="gear-fit" data-id="${g.id}" data-tag="${k}" aria-pressed="${g.fits.includes(k)}">${t}</button>`).join('')}</div>
    <p class="hint" style="margin-top:4px">${g.fitsAuto ? 'Guessed from the name and kind until you change them. ' : ''}Tags decide which slots offer this item first, and how your pack is sorted.</p>
    ${armorFields}
    <h3 class="lib-h">Bonuses ${g.fits.length ? 'while worn' : 'while on'}</h3>
    ${(g.effects || []).map((e, i) => `
      <div class="fx-line">
        ${selectIn(p(`effects.${i}.target`), 'Changes', { list: TARGET_LIST })}
        ${selectIn(p(`effects.${i}.type`), 'Bonus type', { list: TYPE_LIST })}
        <div class="field amt">${numIn(p(`effects.${i}.value`), 'Amount')}</div>
        <button class="x" data-act="gear-fx-del" data-id="${g.id}" data-i="${i}" aria-label="Remove this bonus">×</button>
      </div>`).join('')}
    ${listMatch(g) ? `<p class="auto-note">The list's ${esc(listMatch(g).n)} gives ${esc(R.describeEffects(listMatch(g).fx))}.
      <button class="link" data-act="gear-fx-list" data-id="${g.id}">Use that</button></p>` : ''}
    <button class="link" data-act="gear-fx-add" data-id="${g.id}">+ Add a bonus</button>
    ${!g.fits.length ? `<div class="gap-top">${checkIn(p('on'), 'On (for items with no slot, like an ioun stone)')}</div>` : ''}
    <div class="gap-top">${checkIn(p('carried'), 'Carried (counts toward load)')}</div>
    <div class="grid gap-top">${textIn(p('notes'), 'Notes')}</div>
    ${isArmor(g) ? '<p class="hint">Small characters’ armor weighs half. Armor proficiency penalties are not tracked; add them as a custom effect if needed.</p>' : ''}
    <div class="btn-row gap-top"><button class="btn small primary" data-act="gear-edit" data-id="${g.id}">Done</button>
      <button class="btn small alt" data-act="gear-del" data-id="${g.id}">Delete</button></div>
  </div>`;
}

// ---------- Worn slots (paper doll) ----------
// The paper doll: slots down each side of a figure, roughly at the height they're worn. The figure faces you,
// so its right hand is on your left.
const DOLL = [['head', 'headband', 'eyes', 'neck', 'shoulders', 'body', 'belt', 'right'], ['armor', 'chest', 'wrists', 'hands', 'ring1', 'ring2', 'left', 'feet']];
// The figure (100×250): plain parts, and zones that light up when their slot holds something. Drawn back to front.
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const FIGURE = [
  ['shoulders', 'M28 54Q50 44 72 54L82 168Q50 176 18 168Z'],
  ['', 'M35 124H49L47 232H37ZM51 124H65L63 232H53Z'],
  ['body', 'M33 124H67L72 180H28Z'],
  ['', 'M31 53Q22 55 20 62L16 122H25L29 74ZM69 53Q78 55 80 62L84 122H75L71 74Z'],
  ['armor', 'M31 52Q50 46 69 52L67 118H33Z'],
  ['chest', 'M38 57H62L60 92H40Z'],
  ['belt', 'M33 115H67V124H33Z'],
  ['wrists', 'M15.5 115H25.5V124H15.5ZM74.5 115H84.5V124H74.5Z'],
  ['hands', circ(20.5, 132, 6.5) + circ(79.5, 132, 6.5)],
  ['ring1', circ(24.5, 136.5, 2.4)],
  ['ring2', circ(75.5, 136.5, 2.4)],
  ['neck', 'M45 39H55V51H45Z'],
  ['head', circ(50, 26, 15)],
  ['headband', 'M35 17Q50 11 65 17V22Q50 16 35 22Z'],
  ['eyes', circ(44, 29, 3.8) + circ(56, 29, 3.8)],
  ['right', 'M6 100H11.5V170H6Z'],
  ['left', 'M88.5 100H94V170H88.5Z'],
  ['feet', 'M31 230H48V242H31Q28 242 28 238Q28 230 31 230ZM52 230H69Q72 230 72 238Q72 242 69 242H52Z'],
];
function dollFigure(cont, clashes, misfits) {
  const worn = R.SLOTS.filter(([k]) => cont[k].length).map(([k]) => `${R.SLOT_NAMES[k]}: ${cont[k].map(({ thing }) => thingName(thing)).join(' + ')}`);
  return `<svg class="figure" viewBox="0 0 100 250" role="img" aria-label="${esc(worn.length ? 'Wearing ' + worn.join('; ') : 'Nothing worn')}">
    ${FIGURE.map(([k, d]) => (k
    ? `<path class="zone ${k === 'right' || k === 'left' ? 'held' : ''} ${cont[k].length ? 'on' : ''} ${clashes.includes(k) || misfits.includes(k) ? 'clash' : ''}" data-act="slot-open" data-slot="${k}" d="${d}"/>`
    : `<path class="part" d="${d}"/>`)).join('')}
  </svg>`;
}
const thingName = (t) => t.name || 'Unnamed';
const weaponMeta = (w) => `${w.kind === 'ranged' ? 'Ranged' : 'Melee'} weapon${R.num(w.dmgMult) === 1.5 ? ' · two-handed' : ''}${w.dice ? ' · ' + w.dice : ''}`;
function dollSlot(k, cont, clashes, misfits) {
  const list = cont[k], clash = clashes.includes(k), odd = misfits.includes(k);
  const both = list.some(({ thing }) => thing.slot === 'both');
  const fx = list.filter(({ kind }) => kind === 'gear').map(({ thing }) => R.describeEffects(thing.effects || [])).filter(Boolean).join('; ');
  const arm = k === 'armor' && list[0]?.kind === 'gear' && isArmor(list[0].thing) ? `<small>${esc(armorText(list[0].thing))}</small>`
    : fx ? `<small>${esc(fx)}</small>` : '';
  return `<button class="slot ${list.length ? 'on' : ''} ${clash || odd ? 'clash' : ''}" data-act="slot-open" data-slot="${k}">
    <small>${icon(slotIcon(k))}${R.SLOT_NAMES[k]}${both ? ' · both hands' : ''}</small>
    <span>${list.length ? list.map(({ thing }) => esc(thingName(thing))).join(' + ') : 'Empty'}</span>${arm}
    ${clash ? `<em>▲ ${list.length} in one slot</em>` : ''}${odd ? '<em>▲ not usually worn here</em>' : ''}</button>`;
}
function wornCard() {
  const c = char(), G = D.gear, cont = R.slotContents(c), clashes = R.slotClashes(c), misfits = R.slotMisfits(c);
  const filled = R.SLOTS.filter(([k]) => cont[k].length).length;
  const editing = ui.gearEdit && c.gear.find((g) => g.id === ui.gearEdit && g.slot);
  return `
  <section class="card">
    <div class="card-head">${head('Worn', 'body')}<span class="muted small-note">${filled} of ${R.SLOTS.length} slots</span></div>
    <div class="doll"><div class="col">${DOLL[0].map((k) => dollSlot(k, cont, clashes, misfits)).join('')}</div>
      <div class="fig-col">${dollFigure(cont, clashes, misfits)}</div>
      <div class="col">${DOLL[1].map((k) => dollSlot(k, cont, clashes, misfits)).join('')}</div></div>
    ${clashes.length || misfits.length ? '<p class="hint warn-text">▲ marks something outside the usual rules: two items in one slot, or an item not normally worn there. Fine if your GM allows it.</p>' : ''}
    ${editing ? gearEditor(editing) : ''}
    <p class="calc">AC <b>${D.ac.total}</b> · max Dex <b>${D.maxDex == null ? 'none' : signed(D.maxDex)}</b> · check penalty <b>${D.acp ? '−' + D.acp : '0'}</b> · speed <b>${D.speed.total} ft</b> (run ×${D.run})${G.asf ? ` · spell failure <b>${G.asf}%</b>` : ''}</p>
    <p class="hint">Tap a slot to put something on or take it off. Armor and shields count toward AC only while they’re worn.</p>
  </section>`;
}
function slotDrawer() {
  const c = char(), k = drawerState.slot, hand = k === 'right' || k === 'left';
  const here = R.slotContents(c)[k];
  const cur = here.map(({ thing, kind }) => `<div class="slot-item">
      <span class="grow"><b>${esc(thingName(thing))}</b>${kind === 'weapon' ? '' : cursedTag(thing)}${artTag(thing)}<small>${esc(kind === 'weapon' ? weaponMeta(thing) : gearMeta(thing))}</small></span>
      <span class="slot-btns">${hand ? `<button class="chip" data-slot-hands="${kind}:${thing.id}" aria-pressed="${thing.slot === 'both'}">${thing.slot === 'both' ? '✓ Both hands' : 'Both hands'}</button>` : ''}
      ${kind === 'gear' ? `<button class="chip" data-slot-edit="${thing.id}">Edit</button>` : ''}
      <button class="chip" data-slot-off="${kind}:${thing.id}">Take off</button></span></div>`).join('');
  const opts = [...(hand ? c.attacks.filter((w) => !w.slot && w.fromClass !== R.MONK_UNARMED).map((w) => ['weapon', w]) : []),
    ...c.gear.filter((g) => !g.slot && g.carried !== false).map((g) => ['gear', g])];
  const good = opts.filter(([, t]) => R.fitsSlot(t, k)), other = opts.filter(([, t]) => !R.fitsSlot(t, k));
  const opt = ([kind, t]) => `<button class="lib-item" data-slot-put="${kind}:${t.id}">
      <span class="grow"><b>${esc(thingName(t))}</b>${kind === 'weapon' ? '' : cursedTag(t)}${artTag(t)}<small>${esc(kind === 'weapon' ? weaponMeta(t) : gearMeta(t))}</small></span><span class="plus" aria-hidden="true">+</span></button>`;
  return `<div class="grab"></div><h3>${R.SLOT_NAMES[k]}</h3>
    ${cur || '<p class="hint">Nothing here.</p>'}
    <h3 class="lib-h">Fits here${here.length ? ': put on instead, or as well' : ''}</h3>
    <div class="lib">${good.map(opt).join('') || `<p class="hint">Nothing in your pack is tagged ${R.TAG_NAMES[R.slotTag(k)]}. Tag items in their details, or add one from the list on the Gear tab.</p>`}</div>
    ${other.length ? `<details class="sec more-classes" ${good.length ? '' : 'open'}><summary>Something else (${other.length})</summary>
      <p class="hint">Not usually worn here. You can, and the slot will be marked ▲.</p><div class="lib">${other.map(opt).join('')}</div></details>` : ''}
    <div class="btn-row gap-top">${hand ? '' : `<button class="btn primary" data-act="pick-open" data-list="items" data-then="wear" data-slot="${k}">Find one in the list</button>`}
      <button class="btn" data-slot-new="1">+ New item here</button><button class="btn ghost" data-act="close">Close</button></div>
    <p class="hint">${hand ? 'Weapons come from your list on the <button class="link" data-tab-go="build" data-open="gear">Build page</button>. Two-handed ones fill both hands. ' : ''}If the slot is already full, you can swap or wear both.</p>`;
}
const slotSnapshot = (c) => [...c.gear, ...c.attacks].map((t) => [t, t.slot, t.worn]);
const slotRestore = (snap) => snap.forEach(([t, slot, worn]) => { t.slot = slot; if (worn !== undefined) t.worn = worn; });
function findThing(c, ref) {
  const [kind, id] = ref.split(':');
  return (kind === 'weapon' ? c.attacks : c.gear).find((x) => x.id === id);
}
// Put something in a slot, asking first when the slot is already full.
async function putInSlot(t, slot, { onCancel } = {}) {
  const c = char(), others = R.slotOccupants(c, slot, t);
  let mode = 'swap';
  if (others.length) {
    mode = await ask({ title: `${slot === 'both' ? 'Your hands hold' : R.SLOT_NAMES[slot] + ' already has'} ${others.map(thingName).join(' and ')}`,
      body: 'Swap it out, or wear both? Normally only one item works per slot, but exceptions happen, like an amulet fused to the skin. Wearing both is marked ▲ on the sheet.',
      buttons: [{ label: 'Swap', value: 'swap', cls: 'primary' }, { label: 'Wear both', value: 'add' }, { label: 'Cancel', value: null, cls: 'ghost' }] });
    if (!mode) { onCancel?.(); render(); return; }
  }
  const snap = slotSnapshot(c), off = R.equip(c, t, slot, mode);
  closeDrawer(); touched(); render();
  toast(`${thingName(t)}: ${R.SLOT_NAMES[slot].toLowerCase()}${off.length ? `. ${off.map(thingName).join(', ')} back in your pack` : ''}.`, 'Undo',
    () => { slotRestore(snap); touched(); render(); });
}

function viewGear() {
  const c = char(), G = D.gear, cap = G.cap;
  const pct = (n) => (cap.heavy > 0 ? Math.min(100, (n / cap.heavy) * 100) : 100);
  const sort = store.settings.gearSort || 'slot';
  const tagText = (g) => g.fits.map((k) => R.TAG_NAMES[k]).join(', ');
  const row = (g, also) => `
    <div class="gear-row ${g.carried === false ? 'away' : ''}">
      <button class="gear-main" data-act="gear-edit" data-id="${g.id}" aria-expanded="${ui.gearEdit === g.id}">
        <span class="grow"><div>${icon(gearIcon(g))} ${esc(g.name || 'Item')}${offTag(listEntry('items', g.base || g.name))}${cursedTag(g)}${artTag(g)}</div><small>${esc([also, gearMeta(g)].filter(Boolean).join(' · '))}</small></span></button>
      ${isArmor(g) ? `<button class="chip" data-act="gear-wear" data-id="${g.id}">Wear</button>` : ''}
      ${R.num(g.qty) > 0 && !/^\s*wand/i.test(g.name) && itemSp(g.name) && diceMode() !== 'off' ? `<button class="chip" data-act="item-use" data-id="${g.id}">${/^potion|^oil/i.test(g.name) ? 'Drink' : 'Use'}</button>` : ''}
      ${counted(g) ? `<span class="stepper"><button data-act="gear-qty" data-id="${g.id}" data-d="-1" aria-label="One fewer">−</button>
        <output>${R.num(g.qty)}</output><button data-act="gear-qty" data-id="${g.id}" data-d="1" aria-label="One more">+</button></span>` : ''}
    </div>${ui.gearEdit === g.id ? gearEditor(g) : ''}`;
  const loose = c.gear.filter((g) => !g.slot);
  let rows;
  if (sort === 'slot') {
    const groups = [...R.TAGS.map(([k, t]) => [t, loose.filter((g) => g.fits[0] === k)]), ['Not worn', loose.filter((g) => !g.fits.length)]];
    rows = groups.filter(([, l]) => l.length).map(([t, l]) => `<h3 class="lib-h">${t}</h3>`
      + l.map((g) => row(g, g.fits.length > 1 ? 'also ' + g.fits.slice(1).map((k) => R.TAG_NAMES[k]).join(', ') : '')).join('')).join('');
  } else {
    const by = sort === 'name' ? (a, b) => (a.name || '').localeCompare(b.name || '')
      : (a, b) => R.num(b.qty) * R.num(b.weight) - R.num(a.qty) * R.num(a.weight);
    rows = [...loose].sort(by).map((g) => row(g, tagText(g))).join('');
  }


  return wornCard() + `
  <section class="card">
    <div class="card-head">${head('Load', 'bag')}<span class="load-tag ${G.load}">${G.load === 'light' ? '' : '▲ '}${esc(G.loadName)}</span></div>
    <div class="weight"><b>${+G.weight.toFixed(1)}</b> lb carried</div>
    <div class="loadbar" role="img" aria-label="${G.weight} of ${cap.heavy} pounds, ${G.loadName}">
      <span class="seg l" style="width:${pct(cap.light)}%"></span><span class="seg m" style="width:${pct(cap.medium) - pct(cap.light)}%"></span><span class="seg h"></span>
      <span class="pin" style="left:${pct(G.weight)}%"></span></div>
    <p class="calc">Light up to <b>${cap.light}</b> · medium up to <b>${cap.medium}</b> · heavy up to <b>${cap.heavy}</b> lb.
      Items ${lb(G.parts.items)}, weapons ${lb(G.parts.weapons)}, coins ${lb(G.parts.coins)}.</p>
    ${loadNote()}
  </section>

  <section class="card">
    ${head('Money', 'coin')}
    <div class="grid g4">${COIN_LIST.map(([k, t]) => numIn('money.' + k, t, { min: 0 })).join('')}</div>
    <p class="calc">Worth <b data-out="worth">${D.worth}</b> gp in all.</p>
    <div class="coin-row gap-top">
      <input id="coin-amt" type="number" inputmode="decimal" min="0" step="any" placeholder="Amount" aria-label="Amount">
      <select id="coin-type" aria-label="Coin">${COIN_LIST.map(([k, t]) => `<option value="${k}" ${k === 'gp' ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <button class="btn" data-act="coin-gain">Gain</button>
      <button class="btn primary" data-act="coin-spend">Spend</button>
    </div>
    <p class="hint">Spend pays with that coin first and makes change from your other coins. 50 coins weigh 1 lb.</p>
  </section>

  <section class="card">
    ${head('Carried, not worn', 'bag')}
    <div class="toolbar sort-chips"><span class="small-note">Sort by</span>${[['slot', 'Slot'], ['name', 'Name'], ['weight', 'Weight']].map(([k, t]) =>
        `<button class="chip" data-act="gear-sort" data-sort="${k}" aria-pressed="${sort === k}">${t}</button>`).join('')}</div>
    ${rows || emptyState('bag', 'Your pack is empty', 'Add armor, ammunition and gear from the list, or make your own.')}
    <div class="btn-row gap-top">
      <button class="btn primary" data-act="pick-open" data-list="items" data-then="pack">+ Add from the list</button>
      <button class="btn" data-act="gear-custom">+ Make your own</button>
    </div>
    <p class="hint">Weapons are set up on the <button class="link" data-tab-go="build" data-open="gear">Build page</button>; give them a weight there so they count toward your load, and link a bow to its arrows to count shots on the Sheet.</p>
  </section>`;
}

// ---------- Daily tab ----------
const LEVEL_WORD = ['Cantrips', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const lvlName = (L) => (L === 0 ? 'Level 0' : `${LEVEL_WORD[L]} level`);
// "3rd", for "a 3rd-level spell"; 0 and anything past 9th (an over-high metamagic slot) as plain numbers.
const ordN = (L) => (L > 0 && LEVEL_WORD[L] ? LEVEL_WORD[L] : L > 9 ? `${L}th` : String(L));
const classOpts = (c, none) => [['', none], ...c.classes.map((x) => [x.id, x.name])];
function pips(left, total) {
  if (total > 12) return '';
  return `<span class="pips" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span>`;
}
function trackerEditor(t) {
  const c = char(), p = (f) => `trackers.#${t.id}.${f}`, fb = R.trackerFeatBonus(c, t);
  return `<div class="sub-card">
    <div class="grid">${textIn(p('name'), 'Name')}</div>
    <div class="grid g3 gap-top">${numIn(p('base'), 'Base', { placeholder: '0' })}
      ${selectIn(p('ability'), 'Plus ability', { list: [['', 'None'], ...AB_LIST] })}${numIn(p('perLevel'), 'Per level', { placeholder: '0' })}</div>
    <div class="grid gap-top"><label class="field"><span>One more at levels</span><input type="text" data-path="${p('at')}" data-kind="text"
      value="${esc(R.atLevels(t).join(', '))}" placeholder="e.g. 7, 15" inputmode="numeric" autocomplete="off"></label></div>
    <div class="grid g2 gap-top">${selectIn(p('classId'), 'Levels from', { list: classOpts(c, 'Total level') })}
      ${selectIn(p('reset'), 'Refills', { list: [['day', 'When you rest'], ['never', 'Never (charges)']] })}</div>
    <div class="grid gap-top">${textIn(p('notes'), 'Notes')}</div>
    <p class="hint">Uses = base + ability modifier + level × per level (rounded down), plus one for each level listed that you’ve reached${fb.length ? ', plus feats' : ''}. Use 0.5 for "half your level"; list 7, 15 for "one more at 7th and 15th". Ability boosts from spells don't count.</p>
    ${fb.length ? `<p class="auto-note">✓ ${fb.map((f) => `${signed(f.value)} from ${esc(f.name)}`).join(', ')}</p>` : ''}
    ${t.fromRule ? `<p class="auto-note">✓ ${t.adopted ? 'Your counter, matched to' : 'Made for you from'} the rules text${t.notes ? ` (${esc(t.notes)})` : ''}. Change the numbers if your table rules differ; Delete removes it from this character.</p>` : ''}
    <div class="btn-row gap-top"><button class="btn small primary" data-act="trk-edit" data-id="${t.id}">Done</button>
      <button class="btn small alt" data-act="trk-del" data-id="${t.id}">Delete</button></div>
  </div>`;
}
function casterEditor(k, K) {
  const c = char(), p = (f) => `casters.#${k.id}.${f}`, prep = k.style === 'prepared', mmf = prep ? R.metamagicFeats(c) : [];
  // Metamagic (0.81): tick the feats on a prepared spell and it moves to the slot it uses; Heighten picks the spell's new level.
  const mmRow = (sp) => {
    if (!mmf.length) return '';
    const s = R.spellSlot(c, sp), chips = mmf.map((n) => { const on = s.mm.includes(n);
      return `<button class="chip" data-act="spell-mm" data-k="${k.id}" data-id="${sp.id}" data-f="${esc(n)}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(n.replace(/ spell$/i, ''))}${/^heighten/i.test(n) ? '' : ` +${R.mmAdj(n)}`}</button>`; }).join('');
    const hi = s.mm.some((n) => /^heighten/i.test(n)) && s.own < 9 ? `<div class="grid g2 gap-top">${selectIn(`${p('spells')}.#${sp.id}.heighten`, 'Heighten to',
      { list: R.SPELL_LEVELS.filter((L) => L > s.own).map((L) => [L, lvlName(L)]), kind: 'num' })}</div>` : '';
    const note = !s.mm.length ? '' : s.slot > 9 ? `<span class="tag warn">▲ That needs a ${ordN(s.slot)}-level slot; the highest is 9th</span>`
      : `<span class="muted sm-text">Uses a <b>${ordN(s.slot)}-level slot</b> · DC ${K.levels[s.real]?.dc ?? '–'}, as a ${ordN(s.real)}-level spell${s.lineage ? ' · a level less from Magical Lineage' : ''}</span>`;
    return `<div class="spell-mm"><span class="muted sm-text">Metamagic:</span>${chips}${hi}${note ? `<div>${note}</div>` : ''}</div>`;
  };
  const spells = [...k.spells].sort((a, b) => R.num(a.level) - R.num(b.level)).map((sp) => `
    <div class="spell-edit ${prep ? '' : 'spont'}">
      ${selectIn(`${p('spells')}.#${sp.id}.level`, 'Level', { list: R.SPELL_LEVELS.map((L) => [L, String(L)]), kind: 'num' })}
      ${textIn(`${p('spells')}.#${sp.id}.name`, 'Spell')}
      ${prep ? numIn(`${p('spells')}.#${sp.id}.prepared`, 'Prepared', { min: 0 }) : ''}
      <button class="x" data-act="spell-del" data-k="${k.id}" data-id="${sp.id}" aria-label="Remove spell">×</button>
    </div>${prep ? mmRow(sp) : ''}`).join('');
  return `<div class="sub-card gap-top">
    <div class="grid g2">${textIn(p('name'), 'Name')}${selectIn(p('classId'), 'Class', { list: classOpts(c, 'None') })}</div>
    <div class="grid g3 gap-top">${selectIn(p('ability'), 'Casting ability', { list: AB_LIST })}
      ${selectIn(p('style'), 'Casting', { list: [['prepared', 'Prepared'], ['spontaneous', 'Spontaneous']] })}
      ${numIn(p('cl'), 'Caster level', { optional: true, placeholder: String(K.cl) })}</div>
    <h3 class="lib-h">Spells per day from your class table</h3>
    <div class="grid g5">${R.SPELL_LEVELS.map((L) => numIn(`${p('perDay')}.${L}`, String(L), { optional: true, min: 0, placeholder: String(K.levels[L].table ?? '–') })).join('')}</div>
    <p class="hint">${K.levels.some((l) => l.fromTable) ? `Grey numbers come from the ${esc(casterClassName(c, k))} table at your class level; type a number to use your own instead.`
      : 'Leave a level blank if you can\'t cast it yet.'} Bonus spells from a high ${ABILITY_NAMES[k.ability]} are added for you.</p>
    <h3 class="lib-h">${prep ? 'Spells prepared today' : 'Spells known'}</h3>
    ${spells || emptyState('scroll', 'No spells yet', prep ? 'Add the spells you prepared today.' : 'Add the spells you know.')}
    <div class="btn-row gap-top">
      <select id="spell-lvl-${k.id}" aria-label="Level for the new spell">${R.SPELL_LEVELS.map((L) => `<option value="${L}" ${L === 1 ? 'selected' : ''}>Level ${L}</option>`).join('')}</select>
      <button class="btn small" data-act="spell-add" data-k="${k.id}">+ Add by name</button></div>
    <div class="btn-row gap-top"><button class="btn small primary" data-act="spell-pick" data-k="${k.id}">+ Add from the spell list</button></div>
    <div class="btn-row gap-top"><button class="btn small primary" data-act="cst-edit" data-id="${k.id}">Done</button>
      <button class="btn small alt" data-act="cst-del" data-id="${k.id}">Delete</button></div>
  </div>`;
}
function casterCard(k) {
  const c = char(), K = R.casterStats(k, c, D);
  const shown = K.levels.filter((l) => l.has || l.spells.length);
  const levels = shown.map((l) => {
    const L = l.level;
    const warn = [l.tooLow ? `${ABILITY_NAMES[k.ability]} too low to cast these` : '',
      l.overPrepared ? `${l.prepared} prepared but only ${l.perDay} slots` : ''].filter(Boolean).map((w) => `<span class="tag warn">▲ ${w}</span>`).join(' ');
    const head = `<div class="slot-head"><b>${lvlName(L)}</b><span class="muted">DC ${l.dc}${l.bonus ? ` · ${l.base}+${l.bonus} bonus` : ''}</span>
      <span class="grow"></span>${L === 0 ? '<span class="muted">at will</span>' : `<span class="left"><b>${l.left}</b> ${k.style === 'prepared' ? 'left' : `/ ${l.perDay} left`}</span>`}</div>
      ${k.style === 'prepared' && L > 0 && l.perDay > l.prepared ? `<div class="muted sm-text">${l.perDay - l.prepared} of ${l.perDay} slots not prepared</div>` : ''}`;
    let body;
    if (k.style === 'prepared') {
      body = l.spells.map((sp) => {
        const n = R.num(sp.prepared), used = Math.min(n, R.num(sp.cast)), left = n - used;
        return `<div class="spell-row ${L > 0 && !left ? 'spent' : ''}"><span class="grow">${spellName(k, sp)}${L > 0 && n > 1 ? ` <span class="muted">×${n}</span>` : ''}${mmLine(k, sp, K)}</span>
          ${L > 0 ? `${pips(left, n)}<button class="btn small cast-btn" data-act="spell-cast" data-k="${k.id}" data-id="${sp.id}" ${left ? '' : 'disabled'}>Cast</button>` : ''}</div>
          ${ui.spellOpen === sp.id ? spellDetail(k, sp, K) : ''}`;
      }).join('') || '<p class="hint" style="margin:0 0 6px">Nothing prepared. Tap Edit to add spells.</p>';
    } else {
      body = (L === 0 ? '' : `<div class="spell-row"><span class="grow">${pips(l.left, l.perDay)}</span>
          <span class="stepper"><button data-act="slot" data-k="${k.id}" data-l="${L}" data-d="-1" aria-label="Give back a ${lvlName(L)} slot">+</button>
          <button class="cast" data-act="slot" data-k="${k.id}" data-l="${L}" data-d="1" ${l.left ? '' : 'disabled'}>Cast</button></span></div>`) +
        (l.spells.length ? `<div class="known">${l.spells.map((sp) => spellName(k, sp)).join('')}</div>
          ${l.spells.filter((sp) => ui.spellOpen === sp.id).map((sp) => spellDetail(k, sp, K)).join('')}` : '');
    }
    return `<div class="slot-level">${head}${warn ? `<div class="warns">${warn}</div>` : ''}${body}</div>`;
  }).join('');
  return `<section class="card">
    <div class="card-head">${head(esc(k.name || 'Spells'), 'scroll')}<button class="link" data-act="cst-edit" data-id="${k.id}" aria-expanded="${ui.cstEdit === k.id}">${ui.cstEdit === k.id ? 'Close' : 'Edit'}</button></div>
    <p class="calc" style="margin-top:0">Caster level <b>${K.cl}</b> · concentration <b>${signed(K.concentration)}</b> · ${ABILITY_NAMES[k.ability]} ${signed(K.abilityMod)} · ${k.style}</p>
    ${levels || '<p class="hint">Tap Edit and fill in your spells per day.</p>'}
    ${ui.cstEdit === k.id ? casterEditor(k, K) : ''}
  </section>`;
}
function viewDaily() {
  const c = char();
  fillSpellDetails(c);
  const trackers = c.trackers.map((t) => {
    const max = R.trackerMax(t, c), left = Math.max(0, max - R.num(t.used));
    return `<div class="gear-row">
      <button class="gear-main" data-act="trk-edit" data-id="${t.id}" aria-expanded="${ui.trkEdit === t.id}">
        <span class="grow"><div>${icon(trackerIcon(t))} ${esc(t.name || 'Counter')}</div><small>${left} of ${max} left${R.trackerFeatBonus(c, t).length ? ' (with feats)' : ''}${t.reset === 'never' ? ' · doesn’t refill' : ''}${t.notes ? ' · ' + esc(t.notes) : ''}</small>${pips(left, max)}</span></button>
      <span class="stepper"><button data-act="trk" data-id="${t.id}" data-d="-1" aria-label="Get one back">+</button>
        <button class="cast" data-act="trk" data-id="${t.id}" data-d="1" ${left ? '' : 'disabled'}>Use</button></span>
    </div>${ui.trkEdit === t.id ? trackerEditor(t) : ''}`;
  }).join('');
  const lib = ui.trkLib ? `<div class="library"><div class="lib">
      ${Object.entries(R.TRACKER_PRESETS).map(([key, t]) => `<button class="lib-item" data-act="trk-add" data-key="${key}">
        <span class="grow"><b>${esc(t.name)}</b><small>${R.trackerMax(R.newTracker(c, key), c)} for you now</small></span><span class="plus" aria-hidden="true">+</span></button>`).join('')}
      </div><button class="btn small ghost gap-top" data-act="trk-lib">Close the list</button></div>` : '';
  const casterClasses = c.classes.filter((x) => R.CASTER_DEFAULTS[x.preset] && !c.casters.some((k) => k.classId === x.id));
  return `
  <section class="card rest-card">
    <button class="btn primary big-btn" data-act="rest">${icon('rest')}Rest for the night</button>
    <p class="hint">8 hours: heals ${Math.max(1, D.level)} HP and ${8 * Math.max(1, D.level)} nonlethal, refills daily uses and spell slots, ends buffs, and eases fatigue. You can undo it.</p>
  </section>

  <section class="card">
    ${head('Daily uses', 'rest')}
    ${trackers || emptyState('rest', 'Nothing to count yet', 'Track rage, channel energy, ki, wand charges and the like.')}
    ${c.trackers.some((t) => t.fromRule && !t.adopted) ? '<p class="hint">Counters for your feats, traits, class features and powers that say how often a day are added for you from their rules text.</p>' : ''}
    ${c.usesOff?.length ? `<p class="hint">${c.usesOff.length} counter${c.usesOff.length > 1 ? 's' : ''} you deleted won’t come back on ${c.usesOff.length > 1 ? 'their' : 'its'} own. <button class="link" data-act="uses-back">Bring ${c.usesOff.length > 1 ? 'them' : 'it'} back</button></p>` : ''}
    <div class="btn-row gap-top">
      <button class="btn ${ui.trkLib ? 'primary' : ''}" data-act="trk-lib" aria-expanded="${ui.trkLib}">+ Add from list</button>
      <button class="btn" data-act="trk-custom">+ Make your own</button>
    </div>
    ${lib}
  </section>

  ${c.casters.map(casterCard).join('')}

  <section class="card">
    ${head('Spellcasting', 'wand')}
    ${c.casters.length ? '' : emptyState('wand', 'No spell lists yet', 'One list per casting class. Prepared casters choose spells each day and cast each once; spontaneous casters spend slots on any spell they know.')}
    <div class="btn-row">
      ${casterClasses.map((x) => `<button class="btn" data-act="cst-add" data-cls="${x.id}">+ ${esc(x.name)} spells</button>`).join('')}
      <button class="btn" data-act="cst-add" data-cls="">+ ${casterClasses.length || c.casters.length ? 'Other' : 'Add a'} spell list</button>
    </div>
    ${c.casters.length ? '<p class="hint">One list per casting class. Prepared casters choose spells each day and cast each once; spontaneous casters spend slots on any spell they know.</p>' : ''}
  </section>`;
}

// ---------- Skills tab ----------
// ---------- Skills tab (0.45): each row spells out its sum; tags for ability, class skill, armor penalty, trained only ----------
const ABBR = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };
const skillTag = (cls, ic, text, tip) => `<span class="sk-tag ${cls}" title="${esc(tip)}">${icon(ic)}${esc(text)}</span>`;
// The parts of a skill's total in a few words: "3 ranks · +3 class · +5 Str · −5 armor · −2 Shaken".
function skillMath(s) {
  const bits = [];
  for (const p of s.parts) {
    if (!p.applied) continue;
    if (p.label === 'Ranks') { bits.push(p.value ? `<b>${p.value}</b> rank${p.value === 1 ? '' : 's'}` : 'untrained'); continue; }
    if (!p.value) continue;
    const lbl = p.label === 'Trained class skill' ? 'class' : /^Check penalty/.test(p.label) ? 'armor'
      : ABBR[p.label.toLowerCase()] ? p.label : p.label.replace(/^[\w-]+ \((.+)\)$/, '$1');
    bits.push(`<b class="${p.value < 0 ? 'neg' : ''}">${signed(p.value)}</b> ${esc(lbl)}`);
  }
  return bits.join(' · ');
}
const acpOf = (s) => s.parts.find((p) => p.applied && /^Check penalty/.test(p.label))?.value || 0;
function skillTags(s) {
  const acp = acpOf(s);
  return [store.settings.skillGroup ? '' : skillTag('ab', s.ability, ABBR[s.ability], `Uses ${R.ABILITY_NAMES[s.ability]}`),
    s.cs ? skillTag('cls', 'classSkill', 'Class skill', 'A class skill: +3 once it has a rank') : '',
    s.acp ? skillTag(acp ? 'acp on' : 'acp', 'acp', acp ? `Armor ${signed(acp).replace('-', '−')}` : 'Armor penalty', 'Your armor check penalty applies') : '',
    R.skillDef(s.key)?.trained ? skillTag('tr', 'trained', 'Trained only', 'Needs at least 1 rank to use') : '',
    s.overMax ? skillTag('warn', 'flag', 'Over max', 'More ranks than your level') : ''].join('');
}
// Switches that change this skill (Pride, Stonecunning, a druid's home terrain), worked out like the Combat tab's.
const skillSwitches = (c) => switchList(c).filter((b) => b.preset === 'custom' && (b.effects || []).some((e) => e.target.startsWith('skill')));
function switchesFor(c, s, sws) {
  const hits = (t) => t === 'skill' || t === 'skill.' + s.key || t === 'skill@' + s.ability || t === 'skill#' + s.id;
  return sws.filter((b) => b.effects.some((e) => hits(e.target)));
}
function skillGroups(rows) {
  if (!store.settings.skillGroup) return [[null, rows]];
  return R.ABILITIES.map((a) => [a, rows.filter((s) => s.ability === a)]).filter(([, r]) => r.length);
}
const groupHead = (a, tag = 'div') => (a ? `<${tag} class="sk-grp">${icon(a)}${R.ABILITY_NAMES[a]} <small>${signed(D.abilities[a].mod)}</small></${tag}>` : '');
function skillList(c, rows) {
  const sws = skillSwitches(c);
  const sits = (s) => (s.unusable ? '' : sitGroups(switchesFor(c, s, sws)).map((g) => sitLine(c, g, 'skill:' + s.id)).join(''));
  if (store.settings.skillLayout === 'table') {
    const cell = (s, label) => s.parts.filter((p) => p.applied && label(p.label)).reduce((t, p) => t + p.value, 0);
    const tr = (s) => {
      const ab = cell(s, (l) => l.toLowerCase() === s.ability), cls = cell(s, (l) => l === 'Trained class skill');
      const other = s.total - ab - s.ranks - cls, sl = sits(s);
      return `<tr class="${s.unusable ? 'off' : ''}" data-show="skills.#${s.id}">
        <td class="nm">${icon(s.ability)}<span>${esc(s.name)}</span>${s.cs ? icon('classSkill', 'def') : ''}${s.acp ? icon('acp', acpOf(s) ? 'off' : '') : ''}${R.skillDef(s.key)?.trained ? icon('trained') : ''}${s.overMax ? '<span class="sk-tag warn">max</span>' : ''}</td>
        ${s.unusable ? '<td colspan="5" class="tro">trained only</td>' : `<td class="t">${mark('skill.' + s.id)}${signed(s.total)}</td><td>${signed(ab)}</td><td>${s.ranks}</td><td class="${cls ? 'c' : 'z'}">${cls ? '+3' : '—'}</td><td class="${other < 0 ? 'neg' : other ? '' : 'z'}">${other ? signed(other) : '—'}</td>`}</tr>
        ${sl ? `<tr class="sk-sits"><td colspan="6">${sl}</td></tr>` : ''}`;
    };
    return `<table class="sk-table"><thead><tr><th>Skill</th><th>Total</th><th>Abil</th><th>Ranks</th><th>Class</th><th>Other</th></tr></thead>
      ${skillGroups(rows).map(([a, r]) => `<tbody>${a ? `<tr class="grp-row"><th colspan="6">${groupHead(a, 'span')}</th></tr>` : ''}${r.map(tr).join('')}</tbody>`).join('')}</table>
      <p class="hint sk-key">${icon('classSkill', 'def')} class skill · ${icon('acp', 'off')} armor penalty · ${icon('trained')} trained only · Other = armor, racial, trait, feat, item and effects.</p>`;
  }
  const row = (s) => `<div class="skr ${s.unusable ? 'off' : ''}">
      <button class="skr-main" data-show="skills.#${s.id}">
        <span class="skr-top"><span class="nm">${esc(s.name)}</span>${s.unusable ? '<span class="tot tro">trained only</span>' : `${mark('skill.' + s.id)}<span class="tot">${signed(s.total)}</span>`}</span>
        ${s.unusable ? '' : `<span class="skr-math">${skillMath(s)}</span>`}
        <span class="skr-tags">${skillTags(s)}</span>
      </button>${sits(s)}</div>`;
  return skillGroups(rows).map(([a, r]) => `${groupHead(a)}${r.map(row).join('')}`).join('');
}
// One editable row per skill: ranks stepper, class skill tick, other bonus (Skills tab → Edit ranks, and Build → Skills).
function skillEditRows(c, rows) {
  return rows.map((s) => {
    const e = c.skills.find((x) => x.id === s.id);
    const def = R.skillDef(s.key);
    const fromClass = R.isClassSkill({ ...e, cs: false }, c.classes, c);
    const siblings = c.skills.filter((x) => x.key === s.key).length;
    return `<div class="sk-edit">
      <div class="row1">
        <div class="nm">${def.multi
          ? `<label class="field"><span>${def.name} (what kind?)</span><input type="text" data-path="skills.#${s.id}.sub" data-kind="text" value="${esc(e.sub)}" placeholder="e.g. ${def.key === 'craft' ? 'alchemy' : def.key === 'perform' ? 'sing' : 'sailor'}"></label>`
          : esc(s.name)} <small>${s.ability.toUpperCase()}</small></div>
        <div class="tot">${out(`skills.#${s.id}.total`, 'signed')}</div>
        ${def.multi && siblings > 1 ? `<button class="x" data-act="skill-remove" data-id="${s.id}" aria-label="Remove">×</button>` : ''}
      </div>
      <div class="row2">
        <span class="stepper"><button data-act="rank" data-id="${s.id}" data-d="-1" aria-label="One rank fewer">−</button>
          <output>${out(`skills.#${s.id}.ranks`)}</output>
          <button data-act="rank" data-id="${s.id}" data-d="1" aria-label="One rank more">+</button></span>
        <small>ranks</small>
        ${fromClass
          ? `<span class="tag cls">class skill</span>`
          : `<label class="check"><input type="checkbox" data-path="skills.#${s.id}.cs" data-kind="bool" ${e.cs ? 'checked' : ''}> class skill</label>`}
        <label class="check" style="margin-left:auto">other <input type="number" class="tiny-num" data-path="skills.#${s.id}.misc" data-kind="num" value="${esc(e.misc)}"></label>
      </div>
      <p class="hint warn-note sk-over" data-over="${s.id}" ${s.overMax ? '' : 'hidden'}>▲ Over max: no skill can have more ranks than your level (<span data-out="level" data-fmt="plain">${D.level}</span>).</p>
      ${def.multi ? `<button class="link" data-act="skill-add" data-key="${s.key}">+ Add another ${def.name}</button>` : ''}
    </div>`;
  }).join('');
}
function viewSkills() {
  const c = char();
  const over = D.ranks.used > D.ranks.available;
  const filters = [['all', 'All'], ['class', 'Class skills'], ['usable', 'Usable']];
  let rows = D.skills;
  if (ui.skillFilter === 'class') rows = rows.filter((s) => s.cs);
  if (ui.skillFilter === 'usable') rows = rows.filter((s) => !s.unusable);

  const body = ui.skillEdit
    ? skillEditRows(c, rows)
    : skillList(c, rows);

  return `
  <div class="toolbar">
    ${filters.map(([k, t]) => `<button class="chip" data-act="skill-filter" data-f="${k}" aria-pressed="${ui.skillFilter === k}">${t}</button>`).join('')}
    <button class="chip sk-by" data-act="skill-group" aria-pressed="${!!store.settings.skillGroup}">${icon('str')}By ability</button>
  </div>
  <div class="toolbar">
    ${c.pet?.kind === 'familiar' ? `<span class="hint">A familiar uses its own ranks or ${esc(master().name || 'yours')}’s, whichever is better, in each skill.</span>` : `<button class="btn small ${ui.skillEdit ? 'primary' : ''}" data-act="skill-edit">${ui.skillEdit ? 'Done editing' : 'Edit ranks'}</button>
    <span class="ranks-meter ${over ? 'over' : ''}">Ranks <b data-out="ranks.used" data-fmt="plain">${D.ranks.used}</b> of <b>${D.ranks.available}</b> · max ${D.level} a skill</span>`}
  </div>
  <section class="card skills">${body || '<p class="hint">Nothing matches this filter.</p>'}</section>
  <p class="hint">Rank budget = (class ranks + Int modifier, at least 1) per level, plus extra ranks set on the Build page (Finishing touches → Other bonuses).
  A class skill with at least 1 rank gets +3. A line under a skill is a bonus that only counts sometimes; tap it to ${diceMode() === 'off' ? 'count it everywhere' : 'add it to your next roll of that skill'}.
  ${diceMode() === 'off' ? '' : 'Tap a skill to roll it.'}
  Table or rows: Settings (gear) → Look → Skills.</p>`;
}

// ---------- Effects tab ----------
const TARGET_LIST = [...R.TARGETS, ...R.SKILLS.map((s) => ['skill.' + s.key, s.name])];
const TYPE_LIST = R.BONUS_TYPES.map((t) => [t, R.typeLabel(t)]);
const fxCtx = () => ({ bab: D.bab.total, acrobaticsRanks: R.num(char().skills.find((s) => s.key === 'acrobatics')?.ranks), cl: R.casterLevel(char()) });
const buffEffects = (b) => (R.PRESETS[b.preset]?.dynamic ? R.dynamicEffects(b.preset, fxCtx()) : b.effects || []);

function buffEditor(b) {
  const dyn = R.PRESETS[b.preset]?.dynamic;
  const p = (f) => `buffs.#${b.id}.${f}`;
  const lines = dyn
    ? `<p class="calc">The numbers follow your base attack bonus, so they grow as you level. Right now: <b>${esc(R.describeEffects(buffEffects(b)))}</b>.</p>`
    : (b.effects || []).map((e, i) => `
      <div class="fx-line">
        ${selectIn(p(`effects.${i}.target`), 'Changes', { list: TARGET_LIST })}
        ${selectIn(p(`effects.${i}.type`), 'Bonus type', { list: TYPE_LIST })}
        <div class="field amt">${numIn(p(`effects.${i}.value`), 'Amount')}</div>
        <button class="x" data-act="fx-line-del" data-id="${b.id}" data-i="${i}" aria-label="Remove this line">×</button>
      </div>`).join('') + `<button class="link" data-act="fx-line-add" data-id="${b.id}">+ Add a line</button>`;
  return `<div class="sub-card fx-editor">
    <div class="grid">${textIn(p('name'), 'Name')}</div>
    <div class="gap-top">${lines}</div>
    ${R.PRESETS[b.preset]?.dur ? `<p class="calc">Lasts ${R.durationText(R.PRESETS[b.preset].dur)}. Switching it on asks for the caster level and starts the countdown.</p>`
      : R.isOneRound(b) ? '<p class="calc">Lasts until your next turn: switches off at the next round.</p>'
      : `<div class="grid g2 gap-top">${numIn(p('durRounds'), 'Lasts (rounds)', { optional: true, placeholder: 'no timer' })}<span></span></div>`}
    ${char().trackers.length ? `<div class="grid gap-top">${selectIn(p('trackerId'), 'Each round, use 1 from', { list: [['', 'Nothing (doesn’t cost rounds)'], ...char().trackers.map((t) => [t.id, t.name])] })}</div>
      <p class="hint" style="margin-top:4px">For songs and rage: it uses 1 when you switch it on and 1 every round, and switches off when none are left.</p>` : ''}
    <div class="grid gap-top">${textIn(p('notes'), 'Notes', 'caster level, duration, reminders')}</div>
    <p class="hint">Bonuses of the same type don't add up (only the biggest counts), except dodge, circumstance and untyped. Use a minus number for a penalty.</p>
    <div class="btn-row gap-top"><button class="btn small primary" data-act="fx-edit" data-id="${b.id}">Done</button>
      <button class="btn small alt" data-act="fx-del" data-id="${b.id}">Delete</button></div>
  </div>`;
}

// The saved buffs and combat options, with the list to add from (Combat tab → Add effect).
function buffsCard() {
  const c = char();
  const rows = c.buffs.map((b) => {
    const name = b.name || 'Effect';
    const sum = [R.describeEffects(buffEffects(b)) || 'no number changes yet', b.active ? buffTimer(b) : ''].filter(Boolean).join(' · ');
    return `<div class="fx-row">
      <button class="fx-toggle" data-act="fx-toggle" data-id="${b.id}" aria-pressed="${!!b.active}">
        <span class="sw" aria-hidden="true"></span>
        <span class="grow"><div>${esc(name)}</div><small>${esc(sum)}</small></span>
        <span class="state">${b.active ? 'ON' : 'off'}</span></button>
      <button class="x" data-act="fx-edit" data-id="${b.id}" aria-label="Edit ${esc(name)}" aria-expanded="${ui.fxEdit === b.id}">✎</button>
    </div>${ui.fxEdit === b.id ? buffEditor(b) : ''}`;
  }).join('');

  const groups = [...new Set(Object.values(R.PRESETS).map((p) => p.group))];
  const library = ui.library ? `<div class="library">
      ${groups.map((g) => `<h3 class="lib-h">${g}</h3><div class="lib">
        ${Object.entries(R.PRESETS).filter(([, p]) => p.group === g).map(([k, p]) => {
          const have = c.buffs.some((b) => b.preset === k);
          const sum = p.dynamic ? R.describeEffects(R.dynamicEffects(k, fxCtx())) : R.describeEffects(p.effects);
          return `<button class="lib-item" data-act="fx-add" data-key="${k}"><span class="grow"><b>${esc(p.name)}</b><small>${esc(sum)}</small></span>${have ? '<span class="tag cls">added</span>' : '<span class="plus" aria-hidden="true">+</span>'}</button>`;
        }).join('')}</div>`).join('')}
      <button class="btn small ghost gap-top" data-act="fx-library">Close the list</button>
    </div>` : '';

  return `  <section class="card">
    ${head('Buffs &amp; combat options', 'sparkle')}
    ${rows || emptyState('sparkle', 'No buffs saved yet', 'Add the spells and abilities you use often; they stay here, ready to switch on.')}
    <div class="btn-row gap-top">
      <button class="btn ${ui.library ? 'primary' : ''}" data-act="fx-library" aria-expanded="${ui.library}">+ Add from list</button>
      <button class="btn" data-act="fx-custom">+ Make your own</button>
    </div>
    ${library}
  </section>`;
}

// ---------- Combat tab ----------
// Everything for a fight on one page: hit points, defenses (with the bonuses that only count sometimes beside them),
// what's on you, and your turn's actions. It replaced the Actions and Effects tabs.
// Which defense row a sometimes-switch belongs beside; combat options (Power Attack) and the rest stay as chips.
function switchRow(b) {
  if (b.preset !== 'custom') return 'chip';
  const t = (b.effects || []).map((e) => e.target);
  if (t.some((x) => x === 'ac' || x.startsWith('ac.') || x === 'touch' || x === 'flat')) return 'ac';
  if (t.some((x) => x.startsWith('cmd'))) return 'cmd';
  if (t.some((x) => x.startsWith('save'))) return 'saves';
  if (t.includes('init')) return 'init';
  if (t.length && t.every((x) => x.startsWith('skill'))) return 'skill';   // lives on the Skills tab
  return 'chip';
}
// "AC 28 · fighting giants": the number with the switch on, worked out like the sheet does.
// Switches for the same situation (Mobility and a duelist's Enhanced Mobility, Improved and Greater Trip) share one line:
// the number counts them all together, and tapping it flips them all.
function sitGroups(list) {
  const m = new Map();
  for (const b of list) {
    const k = (b.name || '').trim().toLowerCase() || b.id;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(b);
  }
  return [...m.values()];
}
function sitLine(c, g, row) {
  const bs = [].concat(g), b = bs[0], ids = bs.map((x) => x.id), on = bs.every((x) => x.active);
  const withIt = (v) => R.compute({ ...c, buffs: c.buffs.map((x) => (ids.includes(x.id) ? { ...x, active: v } : x)) });
  const A = withIt(true), B = withIt(false);
  let v = '';
  const skId = row.startsWith('skill:') ? row.slice(6) : '';
  if (skId) v = signed(A.skills.find((x) => x.id === skId).total);
  else if (row === 'ac') v = `AC ${A.ac.total}`;
  else if (row === 'cmd') v = `CMD ${A.cmd.total}`;
  else if (row === 'init') v = `Init ${signed(A.init.total)}`;
  else {
    const d = ['fort', 'ref', 'will'].map((k) => [k, A.saves[k].total - B.saves[k].total]).filter(([, x]) => x);
    v = d.length === 3 && d.every(([, x]) => x === d[0][1]) ? `${signed(d[0][1])} saves` : d.map(([k, x]) => `${signed(x)} ${{ fort: 'Fort', ref: 'Ref', will: 'Will' }[k]}`).join(', ');
  }
  // Nothing changes when a bigger bonus of the same type is already counted (two trait bonuses don't stack): say why.
  const stat = { ac: 'ac', cmd: 'cmd', init: 'init' }[row];
  const pick = (X) => (skId ? X.skills.find((x) => x.id === skId) : stat ? X[stat]
    : { total: X.saves.fort.total + X.saves.ref.total + X.saves.will.total, parts: Object.values(X.saves).flatMap((x) => x.parts) });
  let why = skId && pick(A).total !== pick(B).total ? ` · ${signed(pick(A).total - pick(B).total)}` : '';
  if (pick(A).total === pick(B).total) {
    const lost = pick(A).parts.find((p) => !p.applied && bs.some((y) => p.label === y.name));
    const won = lost && pick(A).parts.find((p) => p.applied && p.type === lost.type);
    v = 'No change';
    if (won) why = ` · doesn’t stack with ${won.label.replace(/^\w+ \((.+)\)$/, '$1')}`;
  }
  const infos = bs.map((x) => switchInfo(c, x)), label = [...new Set(infos.map((x) => x.label))].join(' + '), tip = infos.map((x) => x.tip).join('\n\n');
  // With dice on, a line for something you roll (a skill, a save, initiative) means “count it on my next roll”, not “on everywhere”.
  if ((skId || row === 'saves' || row === 'init') && diceMode() !== 'off' && !on) {
    const next = ids.every((id) => ui.nextRoll.has(id));
    return `<button class="sit" data-act="next-roll" data-id="${ids.join(',')}" aria-pressed="${next}" title="${esc(tip)}" data-tip="${esc(tip)}">
    <b>${next ? '✓ ' : ''}${esc(v)}</b> ${esc(lowerFirst(b.name).replace(/^saves? (?=vs|against)/, ''))}<small>${esc(label)}${esc(why)}${next ? ' · on your next roll' : ''}</small></button>`;
  }
  return `<button class="sit" data-act="fx-toggle" data-id="${ids.join(',')}" aria-pressed="${on}" title="${esc(tip)}" data-tip="${esc(tip)}">
    <b>${on ? '✓ ' : ''}${esc(v)}</b> ${esc(lowerFirst(b.name).replace(/^saves? (?=vs|against)/, ''))}<small>${esc(label)}${on ? ' · on' : ''}${esc(why)}</small></button>`;
}
function viewCombat() {
  const c = char(), hp = D.hp, sw = switchList(c), sneakN = D.sneak || D.sneakInfo?.ranged || D.sneakInfo?.firearm || 0;
  const rows = { init: [], ac: [], cmd: [], saves: [], skill: [], chip: [] };
  const asked = new Set(askSwitches(c).map((b) => b.id));
  for (const b of sw) if (!asked.has(b.id)) rows[switchRow(b)].push(b);
  const defRow = (cls, tiles, row) => `<div class="def-row ${rows[row].length ? 'has-sit' : ''}"><div class="grid ${cls}">${tiles}</div>
    ${rows[row].length ? `<div class="sits">${sitGroups(rows[row]).map((g) => sitLine(c, g, row)).join('')}</div>` : ''}</div>`;
  const low = hp.status !== 'ok' || hp.current <= hp.max / 4;
  const hpCard = `<section class="card cb-hp">
    <button class="cb-hp-n ${low ? 'warn' : ''}" data-act="hp"><b>${hp.current}</b><small> / ${hp.max} HP${hp.temp ? ` · +${hp.temp} temp` : ''}${hp.nonlethal ? ` · ${hp.nonlethal} nonlethal` : ''}</small>
      ${low ? `<span class="hp-status warn">${STATUS_TEXT[hp.status]}</span>` : ''}</button>
    <div class="cb-hp-side">${rows.init.length ? '' : tile('init', 'Init', signed(D.init.total), 'mini')}<button class="btn primary" data-act="hp">Damage / heal</button></div>
  </section>`;
  // Initiative with its sometimes-bonuses (Tunnel Fighter underground, a druid's home terrain) beside it, like the defenses.
  const initRow = rows.init.length ? defRow('g1 init-row', tile('init', 'Init', signed(D.init.total), 'mini'), 'init') : '';
  const defense = `<section class="card">
    ${head('Defenses', 'shield')}
    ${defRow('g3', tile('ac', 'AC', D.ac.total, 'mini') + tile('touch', 'Touch', D.touch.total, 'mini') + tile('flat', 'Flat', D.flat.total, 'mini'), 'ac')}
    ${defRow('g2', tile('cmd', 'CMD', D.cmd.total, 'mini') + tile('cmdFlat', 'CMD flat', D.cmdFlat.total, 'mini'), 'cmd')}
    ${defRow('g3', tile('saves.fort', 'Fort', signed(D.saves.fort.total), 'mini') + tile('saves.ref', 'Reflex', signed(D.saves.ref.total), 'mini') + tile('saves.will', 'Will', signed(D.saves.will.total), 'mini'), 'saves')}
    ${rows.ac.length + rows.cmd.length + rows.saves.length ? `<p class="hint" style="margin-bottom:0">Under each row: what it is when a bonus that only counts sometimes applies. Tap one to count it everywhere${diceMode() === 'off' ? '' : ' (for saves: on your next save roll)'}; ${tipHow().toLowerCase()} for where it comes from.</p>` : ''}
  </section>`;
  const timeLeft = (a) => {
    if (a.kind === 'condition') { const n = c.condRounds[a.id]; return n ? `${n} rd left` : ''; }
    const b = c.buffs.find((x) => x.id === a.id);
    return b ? buffTimer(b) : '';
  };
  const onYou = `<section class="card">
    <div class="card-head">${head('On you', 'sparkle')}${D.effects.length ? '<button class="link" data-act="fx-clear">Turn all off</button>' : ''}</div>
    ${D.effects.length ? D.effects.map((a) => { const sb = a.kind !== 'condition' && c.buffs.find((x) => x.id === a.id), lab = sb ? switchInfo(c, sb).label : a.name;
        return `<div class="on-row">
        <span class="grow"><b>${esc(lab)}</b>${a.kind === 'condition' ? ' <span class="tag warn">condition</span>' : ''}<small>${esc([lab !== a.name ? lowerFirst(a.name) : '', a.summary || 'see the note', timeLeft(a)].filter(Boolean).join(' · '))}</small></span>
        ${sb && inParty() && partyRole() !== 'gm' && c === master() && R.shareable(c, sb) && partyPlayers().length ? `<button class="link" data-act="party-share" data-id="${a.id}">${sb.shared ? 'Share again' : 'Share'}</button>` : ''}
        <button class="x" ${a.kind === 'condition' ? `data-act="cond" data-k="${a.id}"` : `data-act="fx-toggle" data-id="${a.id}"`} aria-label="Remove ${esc(lab)}">×</button></div>`; }).join('')
      : emptyState('sparkle', 'Nothing on you', 'Conditions and spells you add show here, with the rounds they have left. Every number they change gets a ▲ or ▼.')}
    <div class="btn-row gap-top"><button class="btn" data-act="conds-open">Apply condition</button>
      <button class="btn ${ui.fxMore ? 'primary' : ''}" data-act="fx-more" aria-expanded="${!!ui.fxMore}">${ui.fxMore ? 'Close effects' : 'Add effect'}</button></div>
  </section>${ui.fxMore ? buffsCard() : ''}`;
  // For your allies (0.84): what your auras, banners, songs and commands give them; reminders only. Four rows, then Show all.
  const allyRows = R.allyReminders(c), allyShown = ui.allyAll ? allyRows : allyRows.slice(0, 4);
  const allyWhen = { always: 'always', use: 'when you use it', off: 'when you use it', on: 'on now' };
  const allies = allyRows.length ? `<section class="card">
    ${head('For your allies', 'people')}<p class="small-note" style="margin:0 0 4px">Reminders only; nothing here is added to your sheet.</p>
    ${allyShown.map((a) => `<div class="on-row ally-row"><span class="grow"><span class="ally-top"><b>${esc(a.n)}</b>
      <span class="ally-when${a.w === 'on' ? ' on' : ''}">${a.w === 'on' ? '▶ ' : a.w === 'always' ? '● ' : '○ '}${allyWhen[a.w]} · ${esc(a.r)}</span></span>
      <small class="ally-t">${esc(a.t)}</small>${(c.classes || []).length > 1 ? `<small>${esc(a.cls)}</small>` : ''}</span></div>`).join('')}
    ${allyRows.length > 4 ? `<div class="btn-row gap-top"><button class="btn small" data-act="ally-all" aria-expanded="${!!ui.allyAll}">${ui.allyAll ? 'Show fewer' : `Show all ${allyRows.length}`}</button></div>` : ''}
  </section>` : '';
  const all = allActions(c).filter((a) => !c.hiddenActions.includes(a.key));
  // Quick picks under Your turn: each attack, the full attacks (two weapons and natural only too, 0.68; a monk's flurry, 0.88), then a combat maneuver.
  const atkRank = (a) => (a.key.startsWith('attack:') ? 0 : a.key === 'fullAttack' ? 1 : a.key === 'fullTwo' ? 2 : a.key === 'fullNatural' ? 3 : a.key.startsWith('flurry:') ? 0.5 : a.key === 'maneuver' ? 4 : -1);
  const atks = all.filter((a) => atkRank(a) >= 0).sort((x, y) => atkRank(x) - atkRank(y));
  const pip = (label, open, done) => `<span class="pip ${open ? '' : 'used'}">${open ? '' : '✓ '}${label}${done ? '' : ''}</span>`;
  const stepTaken = (c.combat.took || []).some((x) => x.key === 'step');
  const turn = `<section class="card">
    <div class="card-head">${head('Your turn', 'combat')}${c.combat.on ? `<span class="act-st">${pip('Standard', R.canAct(c, 'standard'))}${pip('Move', R.canAct(c, 'move'))}${pip('Swift', R.canAct(c, 'swift'))}${pip('5-ft step', !stepTaken && !R.actionBlock(c, 'step'))}</span>` : ''}</div>
    <div class="act-list">${atks.map((a) => actButton(c, a, false)).join('')}</div>
    ${rows.chip.length ? `<div class="gap-top">${switchChips(c, rows.chip)}</div><p class="hint" style="margin-bottom:0">Tap a switch to count it; ${tipHow().toLowerCase()} for what it does.</p>` : ''}
    ${sneakN && diceMode() !== 'off' ? `<button class="sit gap-top" data-act="next-roll" data-id="sneak" aria-pressed="${ui.nextRoll.has('sneak')}"><b>${ui.nextRoll.has('sneak') ? '✓ ' : ''}+${sneakN}${D.sneakInfo?.knife ? 'd8/d4' : 'd6'}</b> sneak attack, target flat-footed or flanked<small>Sneak Attack${ui.nextRoll.has('sneak') ? ' · on your next attack' : ' · tap to add to your next attack'}</small></button>` : ''}
    ${asked.size ? `<p class="hint" style="margin-bottom:0">Asked about on each attack: ${esc([...asked].map((id) => switchInfo(c, c.buffs.find((x) => x.id === id)).label).join(', '))}.</p>` : ''}
  </section>`;
  const more = `<details class="sec more-acts" data-sec="moreActions" ${store.settings.open.moreActions ? 'open' : ''}><summary>All actions</summary><div class="body">${actionSections(c)}</div></details>`;
  const log = diceMode() === 'off' ? [] : rollLog();
  const rolls = log.length ? `<section class="card">${head('Rolls', 'd20')}<div class="roll-log">${log.slice(0, 5).map(rollRow).join('')}</div>
    <div class="btn-row gap-top"><button class="btn small" data-act="rolls-open">All rolls (${log.length})</button></div></section>` : '';
  const gmTop = inParty() && partyRole() === 'gm' ? gmCard() : '', partyBox = inParty() && partyRole() !== 'gm' ? partyCard() : '';
  return `${gmTop}${partyShareCard(c)}${hpCard.replace('</section>', `${initRow}</section>`)}${defense}${onYou}${allies}${partyBox}${turn}${rolls}${more}`;
}
// Switches that depend on who you're attacking (Hatred vs orcs, favored enemy): asked about on every attack, not chips.
const ATTACK_TARGETS = /^(attack|damage|melee|ranged|confirm)/;
const askSwitches = (c) => switchList(c).filter((b) => b.preset === 'custom' && !b.active && (b.effects || []).some((e) => ATTACK_TARGETS.test(e.target)));
// The sheet's numbers as if these switches were on, for this one attack.
const attackWith = (c, on) => (on.length ? R.compute({ ...c, buffs: c.buffs.map((b) => (on.some((x) => x.id === b.id) ? { ...b, active: true } : b)) }) : D);
function targetDrawer() {
  const c = char(), s = drawerState, a = allActions(c).find((x) => x.key === s.key);
  const id = s.atk ?? a?.do.id, full = s.full ?? a?.do.full, name = s.name ?? a?.name;
  const qs = s.qs.map((q) => c.buffs.find((b) => b.id === q)).filter(Boolean);
  const two = !!a?.do.two;   // two weapons (0.66): the main hand at its two-weapon penalty
  const hit = (on) => { const at = (two ? R.compute(R.asTwoWeapon({ ...c, buffs: c.buffs.map((b) => (on.some((x) => x.id === b.id) ? { ...b, active: true } : b)) })) : attackWith(c, on)).attacks.find((x) => x.id === id);
    // A confirm bonus doesn't move the attack total, so say what the confirm roll gets.
    const fl = a?.do.flurry && R.flurryOf(c, attackWith(c, on), id);
    return at ? `${fl ? iters(fl.attacks) : full ? iters(at.attacks) : signed(at.attacks[0])}${at.confirm ? ` (${signed(at.attacks[0] + at.confirm)} to confirm)` : ''}` : ''; };
  const ask = (b) => { const { label, tip } = switchInfo(c, b); return `<b>${esc(label)}</b> (${esc(lowerFirst(b.name))}): does it apply to this target?<small>${esc(tip.split('\n').at(-1))}</small>`; };
  if (qs.length === 1) return `<div class="grab"></div><h3>${esc(name)}</h3>
    <p class="target-q">${ask(qs[0])}</p>
    <div class="btn-row gap-top"><button class="btn primary" data-tans="yes">Yes · ${hit(qs)}</button><button class="btn" data-tans="no">No · ${hit([])}</button></div>
    <div class="btn-row gap-top"><button class="btn ghost" data-act="close">Cancel</button></div>`;
  const yes = qs.filter((b) => s.yes.includes(b.id));
  return `<div class="grab"></div><h3>${esc(name)}</h3><p class="hint">Tick what’s true of this target.</p>
    ${qs.map((b) => `<button class="target-q tq" data-tq="${b.id}" aria-pressed="${s.yes.includes(b.id)}">${s.yes.includes(b.id) ? '✓ ' : ''}${ask(b)}</button>`).join('')}
    <div class="btn-row gap-top"><button class="btn primary" data-tgo>Attack · ${hit(yes)}</button><button class="btn ghost" data-act="close">Cancel</button></div>`;
}
// Apply condition: every condition, then how long it lasts.
function condsDrawer() {
  const c = char(), conds = c.conditions || {};
  return `<div class="grab"></div><h3>Apply condition</h3>
    <div class="cond-grid">${Object.entries(R.CONDITIONS).map(([k, d]) => `<button class="cond" data-cpick="${k}" aria-pressed="${!!conds[k]}"
      title="${esc(R.describeEffects(d.effects) || d.note)}">${conds[k] ? '<span aria-hidden="true">✓ </span>' : ''}${esc(d.name)}</button>`).join('')}</div>
    <p class="hint">${c.combat.on ? 'Then pick how many rounds it lasts. ' : ''}Tap one that’s on to take it off. Worse fear levels replace milder ones, and exhausted covers fatigued.</p>
    <div class="btn-row gap-top"><button class="btn ghost" data-act="close">Close</button></div>`;
}


// ---------- Build page ----------
const sec = (id, title, body, dflt = false) =>
  `<details class="sec" data-sec="${id}" ${store.settings.open[id] ?? dflt ? 'open' : ''}><summary>${title}</summary><div class="body">${body}</div></details>`;

// A custom class whose name matches one from the class list (e.g. a typed-in "Skald").
const listClassFor = (cl) => {
  if (cl?.preset !== 'custom') return '';
  const n = String(cl.name || '').toLowerCase().trim();
  return Object.keys(R.CLASSES).find((k) => k === n || R.CLASSES[k].name.toLowerCase() === n) || '';
};
const casterClassName = (c, k) => c.classes.find((x) => x.id === k.classId)?.name || 'class';
// What the app does for a class feature, as small tags.
function featureTags(f, cl) {
  const t = [];
  if (f.fx?.length) t.push('counted');
  if (f.sw?.length) t.push(`switch on Combat`);
  if (f.uses) t.push('counter on Daily');
  if (f.feat) t.push(`bonus feat${(f.lv || []).filter((x) => x <= R.num(cl.level)).length > 1 ? 's' : ''}`);
  return t.map((x) => `<span class="tag cls">${x}</span>`).join(' ');
}
const ordinal = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
// The features a class has at its level, folded away under one line.
// Favored class bonuses taken in this class: +1 HP, +1 skill rank or the race's option, each a count.
function favoredBlock(c, cl) {
  if (R.isPrestige(cl)) return '';
  const fc = cl.fc || R.newFc(), taken = R.fcTaken(cl), L = R.num(cl.level);
  const opts = R.fcOptions(c, cl), o = R.fcOption(c, cl), p = (f) => `classes.#${cl.id}.fc.${f}`;
  const said = [fc.hp && `+${fc.hp} HP`, fc.skill && `+${fc.skill} skill rank${fc.skill === 1 ? '' : 's'}`, fc.alt && `${fc.alt}× race option`].filter(Boolean).join(', ');
  const gives = o && R.num(fc.alt) ? (o.t ? ` (now ${signed(R.fcAmount(o, fc.alt))}${o.t === 'speed' ? ' ft' : ''}, counted)` : o.f ? ` (now +${R.fcAmount(o, fc.alt)} on the ${esc(o.f.replace(/\s*\((ex|su|sp)\)/i, ''))} counter)` : '') : '';
  return `<details class="class-feats" ${ui.fcOpen === cl.id ? 'open' : ''} data-fc-open="${cl.id}">
    <summary>Favored class bonus <span class="muted">${said ? `· ${esc(said)}` : '· none'}</span>${taken > L ? ` <span class="tag warn">▲ ${taken} for ${L} level${L === 1 ? '' : 's'}</span>` : ''}</summary>
    <div class="grid ${o ? 'g3' : 'g2'} gap-top">${numIn(p('hp'), '+1 HP', { min: 0 })}${numIn(p('skill'), '+1 skill rank', { min: 0 })}${o ? numIn(p('alt'), 'Race option', { min: 0 }) : ''}</div>
    ${opts.length > 1 ? `<div class="grid gap-top">${selectIn(p('pick'), 'Race option', { list: opts.map((x, i) => [i, x.s]), kind: 'num' })}</div>` : ''}
    ${o ? `<p class="calc">${esc(c.raceInfo.n)} option: ${esc(o.s)}${gives}</p>` : c.raceInfo ? '' : '<p class="hint">Choose your race from the list on Build to see its favored class option.</p>'}
    <p class="hint">Count how many times you took each one in this class; the app adds the HP and ranks. Already counted them in Other HP or Extra skill ranks? Take them out there.</p>
  </details>`;
}
function classFeatureList(cl) {
  const e = R.classEntry(cl);
  if (!e) return '';
  const fs = R.classFeatures(cl), L = R.num(cl.level), ch = R.archChanges(cl);
  const has = new Set(fs.filter((f) => !f.arch).map((f) => f.n));
  // The class's own features in order, then the archetypes'; replaced ones stay in the list, crossed out.
  const gone = e.features.filter((f) => !has.has(f.n) && (f.lv?.[0] || 1) <= L && ch[f.n]);
  const rows = [...fs.filter((f) => !f.arch), ...gone, ...fs.filter((f) => f.arch)];
  const next = e.features.filter((f) => !f.opt && (f.lv?.[0] || 1) > L && !(ch[f.n] || []).some((x) => !x.alt && !x.at)).sort((a, b) => a.lv[0] - b.lv[0])[0];
  const line = (f) => {
    const by = ch[f.n] || [], out = !f.arch && !has.has(f.n);
    if (out) return `<div class="trait-line off"><div><b><s>${esc(f.n)}</s></b> <span class="muted">replaced by ${esc([...new Set(by.map((x) => x.a))].join(', '))}</span></div></div>`;
    const from = f.from || f.lv?.[0] || 1, up = (f.lv || []).filter((x) => x > from && x <= L);
    const lost = f.arch ? [] : by.filter((x) => !x.alt && x.at), alt = f.arch ? [] : by.filter((x) => x.alt);
    return `<div class="trait-line${f.arch ? ' arch' : ''}"><div><b>${esc(f.n)}</b> <span class="muted">${ordinal(from)}${up.length ? `, better at ${up.map(ordinal).join(', ')}` : ''}</span>
        ${f.arch ? `<span class="tag">${esc(f.arch)}</span>` : ''} ${featureTags(f, cl)}</div>
      ${f.s ? `<div class="muted sm-text">${esc(f.s)}</div>` : ''}
      ${lost.length ? `<div class="muted sm-text">Not at ${lost.flatMap((x) => x.at).map(ordinal).join(', ')} (${esc([...new Set(lost.map((x) => x.a))].join(', '))})</div>` : ''}
      ${alt.length ? `<div class="muted sm-text">Changed by ${esc([...new Set(alt.map((x) => x.a))].join(', '))}</div>` : ''}
      ${f.arch && f.rep?.length ? `<div class="muted sm-text">In place of ${esc(f.rep.map((n) => n.replace(/\s*\((ex|su|sp)\)/i, '')).join(', '))}</div>` : ''}</div>`;
  };
  return `<details class="class-feats" ${ui.classOpen === cl.id ? 'open' : ''} data-class-feats="${cl.id}">
    <summary>Class features at level ${L} <span class="muted">(${fs.length})</span></summary>
    <div class="trait-list">${rows.map(line).join('') || '<p class="hint">No features at this level.</p>'}</div>
    ${next ? `<p class="hint">Next: ${esc(next.n)} at ${ordinal(next.lv[0])} level.</p>` : ''}
    ${R.classOptions(cl).length ? `<p class="hint">Options to choose from (see the full rules for when): ${esc(R.classOptions(cl).map((f) => f.n.replace(/\s*\((ex|su|sp)\)/i, '')).join(', '))}.</p>` : ''}
    <div class="btn-row"><a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a></div>
  </details>`;
}
// Archetypes on a class: one chip each, a button to add more, and a ▲ line for every clash.
function archBlock(cl) {
  if (!R.classEntry(cl) || R.isPrestige(cl)) return '';
  const arch = cl.arch || [], clashes = R.archClashes(cl);
  return `<div class="arch-row gap-top">
    ${arch.map((a) => `<span class="arch-chip"><a href="https://aonprd.com/${encodeURI(a.u || '')}" target="_blank" rel="noopener">${esc(a.n)}</a>${offBook(a) ? ' <span class="warn-text" title="From a switched-off book">▲</span>' : ''}
      <button class="x" data-act="arch-out" data-id="${cl.id}" data-k="${esc(a.k)}" aria-label="Take off the ${esc(a.n)} archetype">×</button></span>`).join('')}
    <button class="btn small" data-act="arch-pick" data-id="${cl.id}">+ ${arch.length ? 'Another' : 'Add an'} archetype</button></div>
    ${arch.some((a) => a.repText?.length) ? `<p class="hint">Also changes: ${esc([...new Set(arch.flatMap((a) => a.repText || []))].join(', '))}. See each archetype’s full rules.</p>` : ''}
    ${Object.entries(clashes.reduce((m, x) => { const k = x.a.join(' and '); (m[k] = m[k] || []).push(x.n.replace(/\s*\((ex|su|sp)\)/i, '')); return m; }, {}))
      .map(([who, what]) => `<p class="clash">▲ <b>${esc(who)}</b> both change <b>${esc(what.join(', '))}</b>. They don’t normally stack; keep both only if your GM agrees.</p>`).join('')}
    ${arch.filter((a) => R.archOtherRace(char(), a)).map((a) => `<p class="clash">▲ <b>${esc(a.n)}</b> is a racial archetype for ${esc(R.titleCase(a.race))} characters. Keep it only if your GM agrees.</p>`).join('')}
    ${arch.map((a) => [a, R.archMissing(cl, a)]).filter(([, m]) => m.length).map(([a, m]) => `<p class="clash">▲ <b>${esc(a.n)}</b> changes <b>${esc(m.map((n) => n.replace(/\s*\((ex|su|sp)\)/i, '')).join(', '))}</b>, which the unchained class doesn’t have. Keep it only if your GM agrees.</p>`).join('')}`;
}
const isPr = (k) => !!R.CLASSES[k]?.list?.pr;
const PRESET_LIST = [...Object.entries(R.CLASSES).filter(([k]) => !isPr(k)).map(([k, v]) => [k, v.name]).sort((a, b) => a[1].localeCompare(b[1])),
  ...Object.entries(R.CLASSES).filter(([k]) => isPr(k)).map(([k, v]) => [k, `${v.name} (prestige)`]).sort((a, b) => a[1].localeCompare(b[1])),
  ['custom', 'Custom / other']];
// A prestige class: its requirements (✓ met, ▲ not met, ? the app can't check) and which class its spellcasting advances.
const REQ_MARK = { ok: ['✓', 'met'], no: ['▲', 'not met'], '?': ['?', 'not checked'] };
function prestigeBlock(c, cl) {
  const e = R.classEntry(cl);
  if (!e?.pr) return '';
  const reqs = R.prestigeReqs(c, D, cl), unmet = reqs.filter((r) => r.st === 'no').length;
  const adv = (e.adv || []).map((a, i) => {
    const ch = R.advanceChoices(c, a.kind), cur = (cl.adv || [])[i] || '';
    const kind = { arcane: 'arcane', divine: 'divine', alchemist: 'alchemist', any: '' }[a.kind];
    return `<label class="field gap-top"><span>Adds ${kind ? kind + ' ' : ''}caster levels to (at ${a.lv.length === 10 ? 'every level' : a.lv.map(ordinal).join(', ')})</span>
      <select data-adv="${cl.id}" data-i="${i}">${ch.map((x) => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
        <option value="none" ${cur === 'none' || !ch.length ? 'selected' : ''}>${ch.length ? 'None' : `None: no ${kind || 'casting'} class yet`}</option></select></label>`;
  }).join('');
  return `<details class="class-feats" ${ui.reqOpen === cl.id || unmet ? 'open' : ''} data-req-open="${cl.id}">
      <summary>Requirements ${unmet ? `<span class="tag warn">▲ ${unmet} not met</span>` : '<span class="muted">(prestige class)</span>'}</summary>
      <div class="trait-list">${reqs.map((r) => `<div class="trait-line req-${r.st === '?' ? 'unk' : r.st}"><div><b><span aria-label="${REQ_MARK[r.st][1]}">${REQ_MARK[r.st][0]}</span> ${esc(r.n)}</b></div>
        <div class="muted sm-text">${esc(r.t)}</div>${r.miss.length ? `<div class="sm-text clash-text">Missing: ${esc(r.miss.join(', '))}</div>` : ''}</div>`).join('')}</div>
      ${unmet ? '<p class="hint">Taking the class anyway is allowed (your GM may have reasons); the ▲ stays as a reminder.</p>' : ''}
    </details>${adv}`;
}
const BAB_LIST = [['full', 'Full (+1 per level)'], ['3/4', 'Three-quarter'], ['1/2', 'Half']];
const SAVE_LIST = [['good', 'Good'], ['poor', 'Poor']];
const AB_LIST = ABILITIES.map((a) => [a, ABILITY_NAMES[a]]);

// The Build page and the New character steps share one order (0.89): the Core Rulebook's way of making a character,
// with the name first and alignment and deity just before class (paladins, monks and clerics' domains depend on them).
// Each step is a list of [subheading, html] parts; the Build page shows a step as one folding section.
const BUILD_STEPS = [
  { k: 'name', t: 'Name', intro: 'Start with a name. Nothing here is final: you can change any of it later from the menu.' },
  { k: 'abilities', t: 'Ability scores', intro: 'Type the six scores you rolled or bought. Leave your race out for now: the next step adds its adjustments for you.' },
  { k: 'race', t: 'Race', intro: 'Your race adjusts your ability scores and gives you a size, speed, languages and racial traits.' },
  { k: 'beliefs', t: 'Alignment and deity', intro: 'Some classes need a certain alignment, and clerics, inquisitors and warpriests draw their domains and favored weapon from a deity.' },
  { k: 'class', t: 'Class', intro: 'Pick your class and level. A new character usually starts at 1st level: Add a level is here whenever you go up. Class choices and companions appear once your class has them.' },
  { k: 'skills', t: 'Skills', intro: 'Each level gives you skill ranks: your class’s ranks plus your Intelligence modifier. A class skill gets +3 once it has a rank.' },
  { k: 'feats', t: 'Feats and traits', intro: 'Everyone gets a feat at 1st level and every odd level after; your race and class can add more. Most campaigns also allow two traits.' },
  { k: 'gear', t: 'Weapons and gear', intro: 'Add the weapons you fight with, and your armor: wearing it sets your AC. The rest of your gear can wait for the Gear tab.' },
  { k: 'finish', t: 'Finishing touches', intro: 'The app works out most numbers itself. Fill in your hit dice (at 1st level, the most your hit die can roll), anything that’s always on, and how your hero shows in your list.' },
];
const BUILD_OPEN = { name: true };   // a fresh install opens the first step; after that each step remembers
function buildParts(c) {
  const name = `
    <div class="grid">${textIn('name', 'Character name')}</div>
    <div class="grid g2 gap-top">${textIn('player', 'Player')}<div></div></div>
    <div class="grid g2 gap-top">${selectIn('xpTrack', 'XP speed', { list: [['slow', 'Slow'], ['medium', 'Medium'], ['fast', 'Fast']] })}
      ${numIn('xp', 'XP total', { min: 0 })}</div>
    <p class="hint">XP speed is whichever track your GM uses: it sets how much XP each level takes.</p>`;
  const race = `${raceBlock(c)}
    <div class="grid g2 gap-top">${selectIn('size', 'Size', { list: R.SIZES.map((s) => [s.key, s.name]) })}
      <div class="field" style="justify-content:end">${checkIn('quadruped', 'Four-legged')}</div></div>`;
  const beliefs = `
    <div class="grid g2">${selectIn('alignment', 'Alignment', { list: [['', 'Choose…'], ...R.ALIGNMENTS.map(([k, n]) => [k, `${n} (${k})`]),
      ...(c.alignment && !R.ALIGNMENTS.some(([k]) => k === c.alignment) ? [[c.alignment, c.alignment]] : [])] })}${textIn('deity', 'Deity', 'Pick or type').replace('autocomplete="off"', 'autocomplete="off" list="deity-names"')}</div>
    <datalist id="deity-names">${R.DEITIES.map((g) => `<option value="${esc(g.n)}">${esc(g.al)}</option>`).join('')}</datalist>
    ${deityCard(c)}`;
  const look = `
    <div class="grid">${textIn('label', 'List label (optional)', `${classLine(c)} · HP`)}</div>
    <p class="hint">Shown under the name in your Characters list, in place of race, classes and HP. Handy for “Monday night campaign”.</p>
    <div class="crest-edit gap-top"${tintStyle(c)}>${portraitOf(c, 'md')}
      <div class="grow">${textIn('crest', 'Crest letters', `${crestLetters({ ...c, crest: '' })} (from the name)`)}
        <div class="btn-row" style="margin-top:6px"><label class="btn small">${c.portrait ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/*" id="portrait-in" hidden></label>
          ${c.portrait ? '<button class="btn small ghost" data-act="portrait-off">Use the crest</button>' : ''}</div></div></div>
    <p class="hint">The crest shows on the Sheet and in your character list. Its letters come from the name unless you type your own (up to 3). A picture stays on this phone and in backups, but isn’t sent in share links.</p>`;
  const classes = c.pet ? '' : c.classes.map((cl) => `
    <div class="sub-card">
      <div class="head">
        ${selectIn(`classes.#${cl.id}.preset`, 'Class', { list: PRESET_LIST.filter(([k]) => k === cl.preset || !offBook(R.CLASSES[k]?.list)) })}
        <div class="field" style="max-width:84px">${numIn(`classes.#${cl.id}.level`, 'Level', { min: 0 })}</div>
        ${c.classes.length > 1 ? `<button class="x" data-act="class-remove" data-id="${cl.id}" aria-label="Remove class">×</button>` : ''}
      </div>
      ${offNote(R.CLASSES[cl.preset]?.list)}
      ${cl.preset === 'custom' ? `
        <div class="grid g2 gap-top">${textIn(`classes.#${cl.id}.name`, 'Class name')}
          ${selectIn(`classes.#${cl.id}.hd`, 'Hit die', { list: [[6, 'd6'], [8, 'd8'], [10, 'd10'], [12, 'd12']], kind: 'num' })}</div>
        <div class="grid g2 gap-top">${selectIn(`classes.#${cl.id}.bab`, 'Base attack', { list: BAB_LIST })}
          ${numIn(`classes.#${cl.id}.ranks`, 'Skill ranks / level', { min: 0 })}</div>
        <div class="grid g3 gap-top">${selectIn(`classes.#${cl.id}.fort`, 'Fort', { list: SAVE_LIST })}
          ${selectIn(`classes.#${cl.id}.ref`, 'Reflex', { list: SAVE_LIST })}${selectIn(`classes.#${cl.id}.will`, 'Will', { list: SAVE_LIST })}</div>
        <p class="hint">Tick this class's class skills yourself on the Skills tab (Edit ranks).</p>
        ${favoredBlock(c, cl)}
        ${listClassFor(cl) ? `<div class="btn-row gap-top"><button class="btn small primary" data-act="class-use-list" data-id="${cl.id}">Use the ${esc(R.CLASSES[listClassFor(cl)].name)} from the class list</button></div>
          <p class="hint">Brings its features, daily uses and spells per day. Your level stays; its numbers replace the ones above.</p>` : ''}`
      : `${prestigeBlock(c, cl)}${archBlock(cl)}${styleBlock(cl)}${classFeatureList(cl)}${favoredBlock(c, cl)}<p class="calc">d${cl.hd} · ${BAB_LIST.find((b) => b[0] === cl.bab)[1].toLowerCase()} BAB · good saves: ${['fort', 'ref', 'will'].filter((s) => cl[s] === 'good').map((s) => ({ fort: 'Fort', ref: 'Reflex', will: 'Will' }[s])).join(', ') || 'none'} · ${cl.ranks} + Int ranks/level</p>`}
    </div>`).join('') + `<div class="btn-row"><button class="btn small primary" data-act="level-up">${icon('levelUp')}Add a level</button><button class="btn small" data-act="class-add">+ Add a class</button></div>
    <p class="calc">BAB <b>${out('bab.total', 'signed')}</b> · Fort <b>${out('saves.fort.total', 'signed')}</b> · Ref <b>${out('saves.ref.total', 'signed')}</b> · Will <b>${out('saves.will.total', 'signed')}</b></p>`;

  const abilities = `<div class="ab-row ab-head"><span></span><span>Score</span><span>Item bonus</span><span>Mod</span></div>` +
    ABILITIES.map((a) => `
    <div class="ab-row">
      <div class="key">${icon(a)}${a.toUpperCase()}</div>
      ${numIn(`abilities.${a}.base`, `${ABILITY_NAMES[a]} score`, { min: 0, bare: true })}
      ${numIn(`abilities.${a}.enh`, `${ABILITY_NAMES[a]} item bonus`, { min: 0, placeholder: '0', bare: true })}
      <div class="res"><b>${out(`abilities.${a}.mod`, 'signed')}</b><small>score ${out(`abilities.${a}.score`)}</small></div>
    </div>`).join('') +
    (c.raceInfo ? `<p class="hint">Score = your permanent score <b>before your race</b> (level-up increases included); ${esc(c.raceInfo.n)} adjustments
      ${esc(raceAbText(c) || '(none chosen yet)')} are added for you.` : `<p class="hint">Score = your permanent score with any level-up increases. Choosing your race from the race list adds its adjustments for you (it asks first if these already include them); with a typed-in race, include them here.`) + ` Item bonus = an enhancement item such as a belt or headband. Spells, rage and conditions go on the Combat tab instead.</p>`;

  const hp = `
    <div class="grid g2">${numIn('hp.rolled', 'Hit dice total', { min: 0 })}${numIn('hp.misc', 'Other HP')}</div>
    <p class="hint">Hit dice total = what you rolled (or took) for every level, before Con. The app adds Con × level for you, Toughness once it’s in your feats, and favored class HP from each class card. Other HP is for anything else.</p>
    <p class="calc">Max HP <b>${out('hp.max')}</b></p>`;

  const defense = `
    <div class="grid g2">${numIn('defense.natural', 'Natural armor')}${numIn('defense.deflection', 'Deflection')}</div>
    <div class="grid g2 gap-top">${numIn('defense.dodge', 'Dodge')}${numIn('defense.misc', 'Other')}</div>
    <p class="hint">Armor and shields come from what you wear on the <button class="link" data-tab-go="gear">Gear tab</button>, along with max Dex, armor check penalty and speed. Use these boxes for always-on bonuses such as a ring of protection (deflection). The Dodge feat counts itself from your feats.</p>
    <p class="calc">AC <b>${out('ac.total')}</b> · touch <b>${out('touch.total')}</b> · flat-footed <b>${out('flat.total')}</b> · CMD <b>${out('cmd.total')}</b></p>`;

  const other = `
    <div class="grid g3">${numIn('misc.init', 'Initiative')}${numIn('speed.base', 'Base speed', { min: 0 })}${numIn('extraRanks', 'Extra skill ranks')}</div>
    <div class="grid g3 gap-top">${numIn('misc.fort', 'Fort other')}${numIn('misc.ref', 'Reflex other')}${numIn('misc.will', 'Will other')}</div>
    <div class="grid g3 gap-top">${numIn('misc.resistance', 'Resistance (all saves)', { min: 0 })}${numIn('misc.cmb', 'CMB other')}${numIn('misc.cmd', 'CMD other')}</div>
    <div class="gap-top">${checkIn('cmbUsesDex', 'CMB uses Dex')}</div>
    <p class="hint">Extra skill ranks covers anything the app doesn’t count (favored class ranks are set on each class card)${char().raceInfo ? ' (race ranks are counted for you)' : ', and a human’s bonus rank'}. Tiny and smaller creatures, and anyone with Agile Maneuvers in their feats, use Dex for CMB automatically.</p>`;

  const P = R.weaponProfs(c);
  const profRow = `<div class="sub-card"><div class="small-note">Proficient with${c.weaponProf.auto ? ' (from your class)' : ''}</div>
    <div class="toolbar">${[['simple', 'Simple'], ['martial', 'Martial'], ['firearm', 'Firearms']].map(([g, t]) =>
      `<button class="chip" data-act="prof-group" data-g="${g}" aria-pressed="${P.groups.includes(g)}">${t}</button>`).join('')}</div>
    <label class="field gap-top"><span>Also proficient with</span><input type="text" id="prof-names" value="${esc(P.names)}" placeholder="whip, longsword" autocomplete="off"></label>
    ${!P.known && c.weaponProf.auto ? '<p class="hint warn-note">▲ A custom class doesn’t say what it’s proficient with: tap the chips to set it.</p>' : ''}
    ${!c.weaponProf.auto ? '<button class="link" data-act="prof-reset">Go back to your class’s list</button>' : ''}</div>`;
  const attacks = (c.pet ? '' : profRow) + c.attacks.map((w) => {
    const a = D.attacks.find((x) => x.id === w.id);
    const p = (f) => `attacks.#${w.id}.${f}`, monk = w.fromClass === R.MONK_UNARMED;
    return `<div class="sub-card">
      <div class="head"><span class="head-ico">${icon(w.kind === 'ranged' ? 'ranged' : 'melee')}</span>${textIn(p('name'), 'Weapon', 'e.g. Longsword')}
        ${monk ? '' : `<button class="x" data-act="attack-remove" data-id="${w.id}" aria-label="Remove weapon">×</button>`}</div>
      ${monk ? `<p class="hint">From your monk levels: always ready, no hand needed. The damage dice follow your monk level and size, every hit adds your full Strength, and you choose lethal or nonlethal with no penalty.</p>
        <div class="gap-top">${checkIn(p('nonlethal'), 'Nonlethal')}</div>` : w.natural ? '' : offNote(listEntry('weapons', w.base || w.name))}${w.art ? `<div class="gap-top">${artBlock(w)}</div>` : ''}
      <div class="grid g3 gap-top">
        ${selectIn(p('kind'), 'Type', { list: [['melee', 'Melee'], ['ranged', 'Ranged']] })}
        ${selectIn(p('ability'), 'Hit with', { list: AB_LIST.map(([k]) => [k, k.toUpperCase()]) })}
        ${numIn(p('enh'), 'Enhancement', { min: 0, placeholder: '0' })}
      </div>
      <div class="grid g3 gap-top">
        ${monk ? `<div class="field"><span>Damage dice</span><b style="padding:8px 0">${esc(a?.dice || w.dice)}</b></div>` : textIn(p('dice'), 'Damage dice', '1d8')}
        ${selectIn(p('dmgAbility'), 'Damage adds', { list: [['str', 'STR'], ['dex', 'DEX'], ['none', 'Nothing']] })}
        ${selectIn(p('dmgMult'), '×', { list: [[1, '×1'], [1.5, '×1½ (two hands)'], [0.5, '×½ (off hand)']], kind: 'num' })}
      </div>
      <div class="grid g3 gap-top">
        ${numIn(p('misc'), 'Attack other')}${numIn(p('dmgMisc'), 'Damage other')}${textIn(p('crit'), 'Critical', '19-20/×2')}
      </div>
      <div class="grid g2 gap-top">${numIn(p('weight'), R.sizeWeightMult(w, c.size) !== 1 ? 'Weight (lb, Medium)' : 'Weight (lb)', { min: 0, placeholder: '0' })}
        ${selectIn(p('ammoId'), 'Uses ammo', { list: [['', 'None'], ...c.gear.filter((g) => g.kind === 'ammo').map((g) => [g.id, g.name])] })}</div>
      ${w.natural ? '' : sizeWeightNote(w)}
      <div class="grid gap-top">${textIn(p('notes'), 'Notes', 'range, special, etc.')}</div>
      <div class="btn-row gap-top" style="gap:16px">${checkIn(p('mw'), 'Masterwork')}${checkIn(p('proficient'), 'Proficient')}</div>
      ${magicBlock(w, 'weapon')}
      ${w.proficient === false ? '<p class="hint warn-note">▲ Not proficient: −4 to hit. Untick only if your GM agrees otherwise.</p>' : ''}
      <p class="calc">To hit <b data-out="attacks.#${w.id}.attacks" data-fmt="iters">${iters(a.attacks)}</b> · damage <b data-out="attacks.#${w.id}.damageText" data-fmt="plain">${esc(a.damageText)}</b></p>
    </div>`;
  }).join('') + `<div class="btn-row"><button class="btn small primary" data-act="pick-open" data-list="weapons" data-then="build">+ Add from the weapon list</button>
    <button class="btn small" data-act="attack-add">+ Make your own</button></div>
    <p class="hint">Enhancement adds to attack and damage; masterwork gives +1 to attack only, and they don't stack. Extra attacks from a high BAB are listed automatically.</p>`;

  const feats = featsSection(c);
  const traits = traitsSection(c);

  const notes = `<label class="field"><span>Notes</span><textarea data-path="notes" data-kind="text" rows="5">${esc(c.notes)}</textarea></label>`;

  const choices = c.pet ? '' : choicesSection(c);
  return {
    name: [['', name]], abilities: [['', abilities]], race: [['', race]], beliefs: [['', beliefs]],
    class: [['Classes and levels', classes], ...(choices ? [['Class choices', choices]] : []), ['Companions and familiars', petsSection(c, store.settings.tab === 'create')]],
    skills: [['', skillsPart(c)]], feats: [['Feats', feats], ['Traits and drawbacks', traits]],
    gear: [['Weapons', attacks], ['Armor and gear', gearPart(c)]],
    finish: [['Hit points', hp], ['Armor class', defense], ['Other bonuses', other], ['Look', look], ['Notes', notes]],
    // a companion's own Build tab
    pet: [['', c.pet ? petBuild(c) : '']], petAbilities: [['', c.pet ? petAbilities() : '']], defense: [['', defense]], attacks: [['', attacks]], other: [['', other]], notes: [['', notes]],
  };
}
const partsHtml = (parts) => parts.map(([t, h]) => (t ? `<h3 class="build-sub">${t}</h3>` : '') + h).join('');
// The skill ranks on Build (0.89), the same rows as the Skills tab's Edit ranks.
function skillsPart(c) {
  if (c.pet) return '';
  const rows = ui.skillFilter === 'class' ? D.skills.filter((s) => s.cs) : D.skills;
  return `<div class="toolbar">${[['all', 'All'], ['class', 'Class skills']].map(([k, t]) =>
      `<button class="chip" data-act="skill-filter" data-f="${k}" aria-pressed="${(ui.skillFilter === 'class' ? 'class' : 'all') === k}">${t}</button>`).join('')}
    <span class="ranks-meter ${D.ranks.used > D.ranks.available ? 'over' : ''}">Ranks <b data-out="ranks.used" data-fmt="plain">${D.ranks.used}</b> of <b>${D.ranks.available}</b> · max ${D.level} a skill</span></div>
    <div class="skills">${skillEditRows(c, rows)}</div>
    <p class="hint">Rank budget = (class ranks + Int modifier, at least 1) per level, plus extra ranks under Finishing touches → Other bonuses. Your race’s extra ranks and favored class ranks are counted for you.</p>`;
}
// Armor and other gear on Build (0.89): what you wear and carry, with the item list to add from. The Gear tab has the rest.
function gearPart(c) {
  if (c.pet) return '';
  const worn = c.gear.filter((g) => g.slot), packed = c.gear.filter((g) => !g.slot);
  const names = (list) => list.map((g) => esc(g.name || 'Item')).join(', ');
  return `${worn.length ? `<p class="small-note"><b>Wearing:</b> ${names(worn)}</p>` : ''}${packed.length ? `<p class="small-note"><b>Carrying:</b> ${names(packed)}</p>` : ''}
    ${c.gear.length ? '' : '<p class="small-note muted">Nothing yet.</p>'}
    <div class="btn-row gap-top"><button class="btn small primary" data-act="pick-open" data-list="items" data-then="pack">+ Add armor or gear from the list</button></div>
    <p class="hint">Armor, shields and worn items go straight on (Add and wear it). Money, load, ammo and the paper doll are on the <button class="link" data-tab-go="gear">Gear tab</button>.</p>`;
}
function viewBuild() {
  const c = char(), P = buildParts(c);
  const top = `<div class="build-head"><div class="grow"><div class="small-note muted">Editing</div><b>${esc(c.name || 'Unnamed hero')}</b></div>
    <button class="btn small" data-act="build-done">Done</button></div>`;
  if (c.pet) return top + sec('pet', R.PET_KINDS[c.pet.kind], partsHtml(P.pet)) + sec('abilities', 'Ability scores', partsHtml(P.petAbilities)) +
    sec('defense', 'Armor class', partsHtml(P.defense)) + sec('attacks', 'Attacks', partsHtml(P.attacks)) + sec('feats', 'Feats', P.feats[0][1]) +
    sec('other', 'Other bonuses', partsHtml(P.other)) + sec('notes', 'Notes', partsHtml(P.notes));
  return top + BUILD_STEPS.map((s, i) => sec(s.k, `<span class="sec-t"><span class="step-n">${i + 1}</span>${s.t}</span>`, partsHtml(P[s.k]), BUILD_OPEN[s.k])).join('');
}

// ---------- New character steps (0.89) ----------
// New character walks through the Build steps one screen at a time. Everything saves as you go; the place is kept in
// settings.wizard {id, step}, so Finish later (or leaving for another tab) can pick up where you were.
const wizChar = () => { const w = store.settings.wizard; return w && store.characters.find((x) => x.id === w.id); };
function startWizard(c) {
  store.settings.wizard = { id: c.id, step: 0 };
  store.activeId = c.id; store.settings.pet = ''; recalc();
  goTab('create');
}
function wizardTo(i) {
  const w = store.settings.wizard;
  w.step = Math.max(0, Math.min(BUILD_STEPS.length - 1, i));
  save(); render(); $('#view').scrollTo(0, 0);
}
function viewCreate() {
  const c = char(), w = store.settings.wizard, i = w.step, s = BUILD_STEPS[i], P = buildParts(c), last = i === BUILD_STEPS.length - 1;
  return `<section class="wiz">
    <div class="wiz-top"><span class="small-note muted">New character · step ${i + 1} of ${BUILD_STEPS.length}</span>
      <button class="link" data-act="wiz-later">Finish later</button></div>
    <div class="wiz-bar">${BUILD_STEPS.map((x, j) => `<button data-act="wiz-go" data-i="${j}" class="${j < i ? 'done' : j === i ? 'now' : ''}" aria-label="Step ${j + 1}: ${x.t}"${j === i ? ' aria-current="step"' : ''}></button>`).join('')}</div>
    <h1 class="wiz-h">${s.t}</h1>
    <p class="hint wiz-intro">${s.intro}</p>
    <div class="wiz-body">${partsHtml(P[s.k])}</div>
  </section>
  <div class="wiz-nav">${i ? '<button class="btn" data-act="wiz-back">Back</button>' : '<span></span>'}
    ${last ? '<button class="btn primary" data-act="wiz-finish">Finish</button>' : `<button class="btn primary" data-act="wiz-next">Next: ${BUILD_STEPS[i + 1].t}</button>`}</div>`;
}
// On the Sheet while a new character is unfinished: the way back in.
function wizardStrip() {
  const w = store.settings.wizard, c = wizChar();
  if (!c || c.id !== master().id) return '';
  return `<div class="wiz-strip"><button class="fx-strip" data-act="wiz-resume"><span class="grow"><b>Finish making ${esc(c.name || 'your hero')}</b> · step ${w.step + 1} of ${BUILD_STEPS.length}: ${BUILD_STEPS[w.step].t}</span><span class="go">Continue ›</span></button>
    <button class="x" data-act="wiz-stop" aria-label="Stop the new character steps">×</button></div>`;
}

// ---------- Menu tab ----------
// A problem report (report.js). The character goes in as a share link only when the player ticks the box.
function bugReport(link = '') {
  const c = char(), installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return Report.reportText({ text: ui.bugText, version: APP_VERSION, device: navigator.userAgent, screen: `${innerWidth}×${innerHeight}`,
    installed, tab: ui.lastTab || 'sheet', character: ui.bugChar ? { name: c.name || 'Unnamed', line: classLine(c), link: link || '(made when you send)' } : null,
    errors: Report.readErrors(localStorage) });
}
async function sendBugReport(how) {
  const c = char();
  if (!String(ui.bugText || '').trim()) { toast('Say what happened first.'); $('#bug-text')?.focus(); return; }
  let link = '';
  if (ui.bugChar) { try { link = (await Share.shareLink(c, location.origin + location.pathname)).url; } catch (e) { link = `(couldn't make the link: ${e.message})`; } }
  const text = bugReport(link);
  if (how === 'send') {
    try { await navigator.share({ title: 'Hero Ledger problem report', text }); ui.bugText = ''; render(); toast('Thanks! Report handed to your app.'); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Report copied. Paste it into a message to whoever gave you the app.'); }
  catch { toast('Couldn’t copy. Open “What gets sent” and copy it from there.'); }
}
// Sample characters (samples.js): built from the rules lists when added, so the lists load only then.
async function addSample(key) {
  toast('Building the sample…');
  try {
    const { c } = await Samples.buildSample(Samples.SAMPLES.find((r) => r.key === key));
    store.characters.push(c); store.activeId = c.id; recalc(); save(); goTab('sheet');
    toast(`${c.name} added. Delete it from the menu when you're done.`);
  } catch (e) { toast('Couldn’t build the sample: ' + e.message); }
}
// ---------- What's new ----------
// Versions as numbers to compare: '0.24.1' → [0, 24, 1].
const verNum = (v) => String(v || '0').split('.').map(Number);
const newerThan = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const changeBlock = (ch) => `<div class="change"><h3>${esc(ch.v)} · ${esc(ch.title)}</h3><ul>${ch.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
// Shown at the top of the Sheet once after an update: everything since the version last seen (just the newest if unknown).
function whatsNewCard() {
  const seen = store.settings.seenVersion;
  if (seen === APP_VERSION) return '';
  const fresh = seen ? CHANGES.filter((ch) => newerThan(ch.v, seen)) : CHANGES.slice(0, 1);
  if (!fresh.length) return '';
  return `<section class="card whats-new">
    <div class="card-head">${head('What’s new', 'sparkle')}<span class="muted small-note">version ${esc(APP_VERSION)}</span></div>
    ${fresh.slice(0, 3).map(changeBlock).join('')}
    ${fresh.length > 3 ? `<p class="hint">And ${fresh.length - 3} earlier update${fresh.length - 3 === 1 ? '' : 's'}: settings → What’s new.</p>` : ''}
    <div class="btn-row gap-top"><button class="btn primary" data-act="news-seen">Got it</button></div>
  </section>`;
}
function newsCard() {
  return `<section class="card">
    ${head('What’s new', 'sparkle')}
    <p class="hint" style="margin-top:0">You’re on version ${esc(APP_VERSION)}. Every update, newest first:</p>
    ${CHANGES.map((ch, i) => `<details class="change-d" ${i === 0 ? 'open' : ''}><summary>${esc(ch.v)} · ${esc(ch.title)}</summary><ul>${ch.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>`).join('')}
  </section>`;
}
// Menu cards fold (0.88.2): tap a card's heading to open or close it. Characters starts open, the rest closed; each card
// remembers how you left it. A backup that's due keeps its card open.
const MENU_OPEN = { characters: true };
function fold(key, html) {
  if (!html) return '';
  const saved = store.settings.open['menu_' + key], open = (key === 'characters' && backupDue()) || (saved ?? MENU_OPEN[key] ?? false);
  return html.replace(/^\s*<section class="card">\s*(<h2[\s\S]*?<\/h2>)/, (m, h) => `<details class="card fold" data-sec="menu_${key}" ${open ? 'open' : ''}><summary>${h}</summary>`)
    .replace(/<\/section>\s*$/, '</details>');
}
function viewMenu() {
  const theme = store.settings.theme;
  const chars = [...store.characters].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  return `
  ${fold('characters', `<section class="card">
    ${head('Characters', 'people')}
    ${chars.map((c) => {
      const d = c.id === store.activeId ? D : R.compute(c), open = c.id === store.activeId, nm = esc(c.name || 'Unnamed');
      // Each character is its own box (double border when it's the open one) with its tools on a strip underneath (0.88.4).
      return `<div class="char-box${open ? ' open' : ''}"><button class="list-btn char-btn" data-act="switch" data-id="${c.id}"${tintStyle(c)}>${portraitOf(c, 'sm')}
        <span class="grow"><div>${nm}</div><small>${esc(c.label?.trim() || `${classLine(c)} · HP ${d.hp.current}/${d.hp.max}`)}</small></span>
        ${open ? '<span class="tag cls">open</span>' : ''}</button>
        ${wizChar()?.id === c.id ? `<button class="link wiz-cont" data-act="wiz-resume">Finish making ${nm}: step ${store.settings.wizard.step + 1} of ${BUILD_STEPS.length} ›</button>` : ''}
        <div class="char-tools">
          <button class="tool-btn" data-act="char-edit" data-id="${c.id}" aria-label="Edit ${nm}: race, class, abilities, feats, gear" title="Edit">${icon('edit')}</button>
          <button class="tool-btn" data-act="books-open" data-id="${c.id}" aria-label="Books for ${nm}${c.booksOff?.length ? ` (${c.booksOff.length} off)` : ''}" title="Books">${icon('int')}${c.booksOff?.length ? `<span class="count">${c.booksOff.length}</span>` : ''}</button>
          <button class="tool-btn" data-act="char-dup" data-id="${c.id}" aria-label="Duplicate ${nm}" title="Duplicate">${icon('copy')}</button>
          <button class="tool-btn" data-act="share" data-id="${c.id}" aria-label="Share ${nm} as a link or QR code" title="Share">${icon('share')}</button>
          <button class="tool-btn" data-act="export-one" data-id="${c.id}" aria-label="Export ${nm} as a backup file" title="Export">${icon('save')}</button>
          <button class="tool-btn del" data-act="char-del" data-id="${c.id}" aria-label="Delete ${nm}" title="Delete">${icon('trash')}</button>
        </div></div>`;
    }).join('')}
    <div class="btn-row gap-top">
      <button class="btn" data-act="char-new">New character</button>
      <button class="btn" data-act="export-all">Export all</button>
      <button class="btn primary" data-act="import">Import</button>
      <input type="file" id="import-file" accept=".json,application/json" hidden>
    </div>
    ${backupDue() ? `<p class="hint warn-text" style="margin-bottom:0">▲ ${store.settings.lastBackup ? `Your last backup was ${daysAgo(store.settings.lastBackup)}, and your characters have changed since.` : 'You haven\u2019t made a backup yet.'} Export one now: clearing Chrome\u2019s data or losing the phone would erase your characters.</p>`
      : `<p class="hint" style="margin-bottom:0">${store.settings.lastBackup ? `Last backup ${daysAgo(store.settings.lastBackup)}.` : 'No backup yet.'} Characters live on this device only. Export a backup file now and then, and import it to move a character to another device.</p>`}
  </section>`)}

  ${fold('party', partyMenu())}

  ${fold('samples', `<section class="card">
    ${head('Sample characters', 'people')}
    <p class="hint" style="margin-top:0">Ready-made characters for trying things out. Adding one makes a new copy; your own characters aren’t touched.</p>
    ${Samples.SAMPLES.map((x) => `<button class="list-btn" data-act="sample-add" data-key="${x.key}">
      <span class="grow"><div>${esc(x.name)}</div>${sampleLines(x)}</span><span class="plus" aria-hidden="true">+</span></button>`).join('')}
  </section>`)}

  ${fold('compendium', `<section class="card">
    ${head('Compendium', 'int')}
    <p class="hint" style="margin-top:0">Browse the rules lists without a character in mind: search, filter and sort them, and add anything you like to ${esc(char().name || 'this character')}.</p>
    ${COMP_LISTS.map(([k, n, blurb]) => `<button class="list-btn" data-act="comp-open" data-list="${k}">
      <span class="grow"><div>${esc(n)}</div><small>${esc(blurb)}</small></span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
  </section>`)}

  ${fold('homebrew', `<section class="card">
    ${head('Homebrew', 'potion')}
    <p class="hint" style="margin-top:0">Your own feats, gear, weapons, spells, traits, companions and familiars. They join the lists with a Homebrew tag and filter, and the app counts their bonuses like any others. ${HB.countOf(store.homebrew) ? `You have ${esc(HB.summary(store.homebrew))}.` : 'None yet.'}</p>
    <div class="toolbar">${Object.entries(HB.HB_LISTS).map(([k, t]) => `<button class="chip" data-act="hb-new" data-list="${k}">+ ${esc(t)}</button>`).join('')}</div>
    <div class="btn-row gap-top">${HB.countOf(store.homebrew) ? '<button class="btn" data-act="hb-export">Send to a file</button>' : ''}
      <button class="btn" data-act="import">Import a file</button></div>
    <p class="hint">Send the file to your players: importing it adds the entries to their lists. Characters keep their own copy of what they took, so a shared character works without the file. Export all (under Backup) includes your homebrew.</p>
  </section>`)}`;
}
// The gear (0.88.4): app settings and app-level cards, so the menu keeps to characters and the rules.
function viewSettings() {
  const theme = store.settings.theme;
  return `
  ${fold('look', `<section class="card">
    ${head('Look', 'eyes')}
    <div class="toolbar" style="margin:0">
      ${[['auto', 'Match phone'], ['dark', 'Dark'], ['light', 'Light']].map(([k, t]) =>
        `<button class="chip" data-act="theme" data-theme="${k}" aria-pressed="${theme === k}">${t}</button>`).join('')}
    </div>
    <h3 class="lib-h">Display font</h3>
    <div class="toolbar" style="margin:0">
      ${FONTS.map(([k, t]) => `<button class="chip font-chip" data-act="font" data-v="${k}" aria-pressed="${(store.settings.font || 'cinzel') === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">For character names, card titles and crests. Everything else keeps the plain font.</p>
    <h3 class="lib-h">Feat slots</h3>
    <div class="toolbar" style="margin:0">
      ${[['boxes', 'Boxes'], ['list', 'List']].map(([k, t]) => `<button class="chip" data-act="feat-layout" data-v="${k}" aria-pressed="${(store.settings.featLayout || 'boxes') === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">On Build: boxes grouped by what gives each slot, or one row per slot.</p>
    <h3 class="lib-h">Dice</h3>
    <div class="toolbar" style="margin:0">
      ${DICE_MODES.map(([k, t]) => `<button class="chip" data-act="dice-mode" data-v="${k}" aria-pressed="${diceMode() === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">Tap a skill, save, initiative or ability to roll it. Roll for me rolls a d20 at once; I roll my own asks which number your die showed and adds the rest. Either way the other is one tap away, and every roll goes in the log on the Combat tab. Off: tapping a number shows how it adds up.</p>
    <h3 class="lib-h">Skills</h3>
    <div class="toolbar" style="margin:0">
      ${[['rows', 'Rows'], ['table', 'Table']].map(([k, t]) => `<button class="chip" data-act="skill-layout" data-v="${k}" aria-pressed="${(store.settings.skillLayout || 'rows') === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">Rows spell out each total in words; the table lays it out in columns like a paper sheet (best on a wide screen).</p>
    <h3 class="lib-h">Card headings</h3>
    <div class="toolbar" style="margin:0">
      ${[['ribbon', 'Ribbon'], ['tab', 'Tab'], ['plain', 'Plain']].map(([k, t]) => `<button class="chip" data-act="headings" data-v="${k}" aria-pressed="${(store.settings.headings || 'ribbon') === k}">${t}</button>`).join('')}
    </div>
    <h3 class="lib-h">App mark</h3>
    <div class="toolbar" style="margin:0">
      ${[['menu', 'On the Menu button'], ['left', 'At the left']].map(([k, t]) => `<button class="chip" data-act="top-mark" data-v="${k}" aria-pressed="${(store.settings.topMark || 'menu') === k}">${t}</button>`).join('')}
    </div>
    <h3 class="lib-h">Sheet banner</h3>
    <div class="toolbar" style="margin:0">
      ${[['full', 'Full'], ['compact', 'Compact']].map(([k, t]) => `<button class="chip" data-act="banner" data-v="${k}" aria-pressed="${(store.settings.banner || 'full') === k}">${t}</button>`).join('')}
    </div>
    <h3 class="lib-h">Class colours</h3>
    <div class="toolbar" style="margin:0">
      ${[[true, 'On'], [false, 'Off']].map(([k, t]) => `<button class="chip" data-act="class-colours" data-on="${k}" aria-pressed="${(store.settings.classColours !== false) === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">Each class family tints its crest, banner and card ribbons: gold for divine casters, steel for fighters, violet for arcane casters, green for nature, rose for skill classes, red for raging ones, sky blue for monks. Off makes them all blue. The colour is only decoration.</p>
    <h3 class="lib-h">Motion</h3>
    <div class="toolbar" style="margin:0">
      ${[[true, 'On'], [false, 'Off']].map(([k, t]) => `<button class="chip" data-act="motion" data-on="${k}" aria-pressed="${(store.settings.motion !== false) === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">Numbers count up or down when they change, and the HP bar slides. Always off if your phone is set to reduce motion.</p>
    <h3 class="lib-h">Vibrate on taps</h3>
    <div class="toolbar" style="margin:0">
      ${[[true, 'On'], [false, 'Off']].map(([k, t]) => `<button class="chip" data-act="haptics" data-on="${k}" aria-pressed="${(store.settings.haptics !== false) === k}">${t}</button>`).join('')}
    </div>
    <p class="hint" style="margin:6px 0 0">A short buzz on each tap, on phones that let web apps vibrate (most Android phones; iPhones don’t). Every tap also shows a small ripple.</p>
    <h3 class="lib-h">Text size</h3>
    <div class="toolbar" style="margin:0">
      ${Object.entries(TEXT_SIZES).map(([k, [t]]) =>
        `<button class="chip" data-act="text-size" data-size="${k}" aria-pressed="${store.settings.textSize === k}">${t}</button>`).join('')}
    </div>
  </section>`)}

  ${fold('screen', `<section class="card">
    ${head('Screen', 'phone')}
    <button class="fx-toggle" data-act="wake" aria-pressed="${!!store.settings.wake}">
      <span class="grow"><b>Keep the screen on</b><small>While Hero Ledger is open, your phone won\u2019t lock.</small></span>
      <span class="state">${store.settings.wake ? 'On' : 'Off'}</span><span class="sw" aria-hidden="true"></span></button>
    ${store.settings.wake ? `<h3 class="lib-h">Dim the app after</h3>
    <div class="toolbar" style="margin:0">
      ${[[1, '1 min'], [2, '2 min'], [5, '5 min'], [10, '10 min'], [0, 'Never']].map(([m, t]) =>
        `<button class="chip" data-act="dim-after" data-min="${m}" aria-pressed="${R.num(store.settings.dimAfter) === m}">${t}</button>`).join('')}
    </div>
    <p class="hint">Phones don\u2019t let web pages change the real brightness, so the app darkens itself instead; a tap brings it back without pressing anything. After 30 minutes dimmed, your phone may lock as usual to save battery.</p>` : ''}
    ${'wakeLock' in navigator ? '' : '<p class="hint warn-text">This browser can\u2019t keep the screen on.</p>'}
  </section>`)}

  ${fold('news', newsCard())}

  ${fold('report', `<section class="card">
    ${head('Report a problem', 'flag')}
    <p class="hint" style="margin-top:0">Something wrong, missing or confusing? Describe it and send it to whoever gave you the app. The app adds the details that help find it: its version, your phone and browser, the tab you were on, and any errors it hit recently.</p>
    <label class="field"><span>What happened, and what did you expect?</span><textarea id="bug-text" rows="4" placeholder="e.g. My AC went down by 2 when I put on my ring">${esc(ui.bugText || '')}</textarea></label>
    <label class="check gap-top"><input type="checkbox" id="bug-char" ${ui.bugChar ? 'checked' : ''}> Include ${esc(char().name || 'this character')}, so the problem can be seen</label>
    <details class="gap-top"><summary class="hint">What gets sent</summary><pre class="report-preview">${esc(bugReport())}</pre></details>
    <div class="btn-row gap-top">${navigator.share ? '<button class="btn primary" data-act="bug-send">Send…</button>' : ''}
      <button class="btn ${navigator.share ? '' : 'primary'}" data-act="bug-copy">Copy</button></div>
    ${Report.readErrors(localStorage).length ? `<p class="hint">${Report.readErrors(localStorage).length} recent app error${Report.readErrors(localStorage).length === 1 ? '' : 's'} will be included. <button class="link" data-act="bug-clear">Clear them</button></p>` : ''}
  </section>`)}

  ${fold('about', `<section class="card">
    ${head('About', 'info')}
    <p class="legal" style="margin-top:0">Hero Ledger ${APP_VERSION}. A character sheet for first-edition d20 fantasy play. Game mechanics follow the Open Game Content
    published under the Open Game License v1.0a; all wording and design here are original. See <a href="OGL.txt" target="_blank" rel="noopener">OGL.txt</a>.</p>
    <div class="btn-row">${updateButton()}<button class="btn small" data-act="welcome-show">Show the welcome screen</button></div>
    ${ui.upd === 'ready' ? '<p class="hint">Tap it to update: the app reloads with the new version. Your characters stay as they are.</p>'
      : ui.upd === 'error' ? '<p class="hint warn-note">▲ Couldn’t reach the site. Try again with a connection.</p>' : ''}
  </section>`)}`;
}

// ---------- Backup reminder, text size ----------
const DAY = 86400000;
const daysAgo = (t) => { const d = Math.floor((Date.now() - t) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
// Due when two weeks have passed since the last backup (or first use) and something changed since.
function backupDue() {
  const S = store.settings, since = S.lastBackup || S.firstUse || Date.now();
  return Date.now() - since > 14 * DAY && store.characters.some((c) => (c.updated || 0) > (S.lastBackup || 0));
}
const TEXT_SIZES = { normal: ['Normal', 1], large: ['Large', 1.15], larger: ['Larger', 1.3] };
function applyTextSize() {
  document.documentElement.style.setProperty('--zoom', (TEXT_SIZES[store.settings.textSize] || TEXT_SIZES.normal)[1]);
}

// ---------- Keep the screen on, dim after a while ----------
let wakeLock = null, dimTimer = null, sleepTimer = null;
async function applyWake() {
  const want = store.settings.wake && document.visibilityState === 'visible' && 'wakeLock' in navigator;
  if (want && !wakeLock) {
    try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    catch { /* battery saver or no permission: the phone just behaves as usual */ }
  } else if (!want && wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  nudge();
}
function setDim(on) {
  $('#dim').hidden = !on;
  clearTimeout(sleepTimer);
  if (on) sleepTimer = setTimeout(() => { wakeLock?.release().catch(() => {}); wakeLock = null; }, 30 * 60000);
}
// Any touch or key restarts the dim countdown.
function nudge() {
  clearTimeout(dimTimer);
  const mins = R.num(store.settings.dimAfter);
  if (store.settings.wake && mins > 0) dimTimer = setTimeout(() => setDim(true), mins * 60000);
}
['pointerdown', 'keydown', 'wheel'].forEach((ev) => document.addEventListener(ev, () => { if ($('#dim').hidden) nudge(); }, { capture: true, passive: true }));
// The dark layer swallows the whole tap and only lifts once the finger is up and the click has landed
// on it, so waking the screen never presses whatever is underneath.
const wakeUp = () => { setDim(false); applyWake(); };
['pointerdown', 'touchstart', 'mousedown'].forEach((ev) => $('#dim').addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); }));
$('#dim').addEventListener('pointerup', (e) => { e.preventDefault(); e.stopPropagation(); setTimeout(wakeUp, 350); });
$('#dim').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });

// ---------- Tap feedback ----------
// Every tap on something you can press gets a short ripple where your finger was (it sits outside the screen's
// content, so it survives the redraw a tap usually causes) and, on phones that allow it, a short buzz: a tick for
// most buttons, a firmer one for the main button of a card. Taken on click, so scrolling never buzzes.
const TAPPABLE = 'button, a[href], summary, label, select, [data-act], [data-show], [data-tab-go], [role="button"]';
function tapFeedback(e) {
  const el = e.target.closest?.(TAPPABLE);
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
  if (e.clientX || e.clientY) {
    const dot = document.createElement('span');
    dot.className = 'tap-dot';
    dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px';
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 420);
  }
  if (store.settings.haptics !== false && navigator.vibrate) {
    try { navigator.vibrate(el.classList.contains('primary') || el.classList.contains('cast') ? 16 : 8); } catch { /* not allowed here */ }
  }
}
document.addEventListener('click', tapFeedback, true);
document.addEventListener('touchstart', () => {}, { passive: true }); // lets :active show on iPhones
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { setDim(false); applyWake(); } });

// ---------- Swipe between tabs ----------
const TAB_ORDER = ['sheet', 'combat', 'gear', 'daily', 'skills'];
let swipe = null;
$('#view').addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  swipe = e.touches.length === 1 && !e.target.closest('input, select, textarea, .loadbar') && t.clientX > 24 && t.clientX < innerWidth - 24
    ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
}, { passive: true });
$('#view').addEventListener('touchend', (e) => {
  if (!swipe || drawerState) { swipe = null; return; }
  const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  const quick = Date.now() - swipe.at < 700;
  swipe = null;
  if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const i = TAB_ORDER.indexOf(store.settings.tab);
  const next = TAB_ORDER[i + (dx < 0 ? 1 : -1)];
  if (i < 0 || !next) return;
  goTab(next);
  const v = $('#view');
  v.classList.remove('slide-l', 'slide-r'); void v.offsetWidth; v.classList.add(dx < 0 ? 'slide-l' : 'slide-r');
}, { passive: true });

// ---------- Rendering ----------
const VIEWS = { sheet: viewSheet, combat: viewCombat, gear: viewGear, daily: viewDaily, skills: viewSkills, build: viewBuild, create: viewCreate, menu: viewMenu, settings: viewSettings };
// ---------- Motion ----------
// After each redraw, numbers on the sheet that changed count from the old value to the new one, with a short glow
// (blue going up, orange going down), and the HP bar slides. Only for the same character; Menu → Look → Motion turns it
// off, and so does a phone set to reduce motion.
const motionOn = () => store.settings.motion !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;
const numMemory = { id: null, vals: new Map(), bar: null };
const NUM_SEL = '#view .stat .big, #view .hero-q .v, #view .hp-line b, #view .hero-hp b';
function animateNumbers() {
  const id = store.settings.tab + ':' + char().id, same = numMemory.id === id, on = motionOn();
  numMemory.id = id;
  const count = new Map();
  for (const el of document.querySelectorAll(NUM_SEL)) {
    const t = el.textContent.trim(), m = t.match(/^([+−-]?)(\d+)$/);
    if (!m) continue;
    const v = (m[1] === '-' || m[1] === '−' ? -1 : 1) * Number(m[2]);
    const base = (el.closest('[data-show]')?.dataset.show || el.className || 'n'), n = count.get(base) || 0;
    count.set(base, n + 1);
    const key = base + '#' + n, prev = numMemory.vals.get(key);
    numMemory.vals.set(key, v);
    if (on && same && prev != null && prev !== v) rollNumber(el, prev, v, m[1] !== '' || prev < 0, t.includes('−') || m[1] === '+' ? '−' : '-');
  }
  const fill = $('#view .hero-banner .bar .fill');
  if (fill) {
    const w = fill.style.width, was = numMemory.bar;
    numMemory.bar = w;
    if (on && same && was != null && was !== w) {
      fill.style.transition = 'none'; fill.style.width = was;
      void fill.offsetWidth;
      fill.style.transition = 'width .55s cubic-bezier(.2,.8,.2,1)'; fill.style.width = w;
    }
  }
}
function rollNumber(el, from, to, sign, minus) {
  const fmt = (x) => (sign ? (x < 0 ? minus : '+') : x < 0 ? minus : '') + Math.abs(x);
  const text = [...el.childNodes].reverse().find((x) => x.nodeType === 3 && x.textContent.trim());
  if (!text) return;
  el.classList.add(to > from ? 'num-up' : 'num-down');
  text.textContent = fmt(from);   // start from the old number, not a flash of the new one
  const t0 = performance.now(), dur = Math.min(700, 300 + 40 * Math.abs(to - from));
  let done = false;
  const step = (now) => {
    if (done || !el.isConnected) return;
    const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3;
    text.textContent = fmt(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step); else done = true;
  };
  requestAnimationFrame(step);
  setTimeout(() => { done = true; text.textContent = fmt(to); }, dur + 60);   // always land on the real value
  setTimeout(() => el.classList.remove('num-up', 'num-down'), 1000);
}

// ---------- Welcome (first visit only) ----------
function welcomeView() {
  return `<section class="welcome">
    ${markSvg(84)}
    <h1 class="welcome-word">Hero Ledger</h1>
    <p class="welcome-lead">A character sheet that does the math. Build your hero once, and every bonus, buff and condition is counted for you at the table, even offline.</p>
    <button class="btn primary welcome-go" data-act="welcome-new">${icon('levelUp')}Make my hero</button>
    <h2 class="welcome-h">Or try one of ours</h2>
    <div class="welcome-samples">${Samples.SAMPLES.map((x) => {
      const { key: k, name: n, classes } = x;
      const look = { name: n, classes: (classes || []).map((x) => ({ preset: x.c, name: x.c, level: x.lv })) };   // just enough for a crest
      return `<button class="list-btn char-btn" data-act="welcome-sample" data-key="${k}"${tintStyle(look)}>${crestOf(look, 'sm')}
      <span class="grow"><div>${esc(n)}</div>${sampleLines(x)}</span><span class="go">›</span></button>`;
    }).join('')}</div>
    <button class="link welcome-skip" data-act="welcome-restore">I have a backup or a share link</button>
  </section>`;
}
// An empty spot: a drawing in a dashed ring, a short title and what to do.
const emptyState = (ic, title, text) => `<div class="empty-state"><span class="es-art">${icon(ic)}</span><b>${title}</b><p class="hint">${text}</p></div>`;

// The open character's class colour tints the whole page (card ribbons, tabs); blue when class colours are off.
function applyTint() {
  const L = crestLook(char()), on = store.settings.classColours !== false && L.tint, root = document.documentElement.style;
  if (on) { root.setProperty('--tint', L.tint); root.setProperty('--on-tint', '#14161c'); }
  else { root.removeProperty('--tint'); root.removeProperty('--on-tint'); }
}
function render() {
  const pet = !!char().pet;
  applyTint();
  document.body.classList.toggle('welcoming', !store.settings.welcomed);
  if (!store.settings.welcomed) { $('#view').innerHTML = welcomeView(); return; }
  if (['actions', 'effects'].includes(store.settings.tab)) store.settings.tab = 'combat';   // the two tabs Combat replaced (0.42)
  if (store.settings.wizard && !wizChar()) delete store.settings.wizard;   // its character was deleted
  if (store.settings.tab === 'create') {   // the steps always work on their own character, never a companion
    const w = wizChar();
    if (!w) store.settings.tab = 'sheet';
    else if (char() !== w) { store.activeId = w.id; store.settings.pet = ''; recalc(); applyTint(); }
  }
  const tab = VIEWS[store.settings.tab] && !(pet && ['gear', 'daily'].includes(store.settings.tab)) ? store.settings.tab : 'sheet';
  document.querySelectorAll('#tabs [data-tab="gear"], #tabs [data-tab="daily"]').forEach((b) => { b.hidden = pet; });
  renderTop();
  $('#view').innerHTML = (['sheet', 'combat'].includes(tab) && !char().combat.on
    ? `<button class="btn combat-start" data-act="combat-start">${icon('combat')}Start combat</button>` : '') + (tab === 'sheet' ? wizardStrip() : '') + partyOffers() + VIEWS[tab]();
  renderCombat();
  document.querySelectorAll('#tabs button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (drawerState) renderDrawer();
  $('#top [data-act="menu"]')?.toggleAttribute('aria-current', tab === 'menu');
  $('#top [data-act="settings"]')?.toggleAttribute('aria-current', tab === 'settings');
  animateNumbers();
  partyPulse();
}
function refreshOutputs() {
  document.querySelectorAll('[data-out]').forEach((el) => {
    const v = getPath(D, el.dataset.out);
    if (v === undefined) return;
    el.textContent = el.dataset.fmt === 'signed' ? signed(v) : el.dataset.fmt === 'iters' ? iters(v) : v;
  });
  // Rank editor rows (0.89.2): the over-max warning follows the + and − buttons without a redraw.
  document.querySelectorAll('[data-over]').forEach((el) => { el.hidden = !D.skills.find((s) => s.id === el.dataset.over)?.overMax; });
  const meter = $('.ranks-meter');
  if (meter) meter.classList.toggle('over', D.ranks.used > D.ranks.available);
  renderTop();
}
function goTab(tab, openSec) {
  if (!['menu', 'settings'].includes(store.settings.tab)) ui.lastTab = store.settings.tab;   // a problem report says where the player was
  store.settings.tab = tab;
  if (openSec) store.settings.open[openSec] = true;
  save(); render(); $('#view').scrollTo(0, 0);
}

// ---------- Drawer: breakdowns and HP ----------
let drawerState = null;
const TITLES = {
  ac: 'Armor Class', touch: 'Touch AC', flat: 'Flat-footed AC', cmb: 'Combat maneuver bonus', cmd: 'Combat maneuver defense',
  cmdFlat: 'CMD while flat-footed', init: 'Initiative', bab: 'Base attack bonus', speed: 'Speed (ft)', hp: 'Maximum hit points',
  melee: 'Melee attack (base)', ranged: 'Ranged attack (base)', 'saves.fort': 'Fortitude save', 'saves.ref': 'Reflex save', 'saves.will': 'Will save',
};
function titleFor(key) {
  if (TITLES[key]) return TITLES[key];
  if (key.startsWith('abilities.')) return ABILITY_NAMES[key.split('.')[1]];
  const v = getPath(D, key.replace(/\.(hit|dmg)$/, ''));
  if (key.startsWith('attacks.')) return `${v?.name || 'Weapon'}: ${key.endsWith('.dmg') ? 'damage' : 'attack'}`;
  if (key.startsWith('skills.')) return v?.name || 'Skill';
  return key;
}
const SIGNED_KEYS = (k) => !['ac', 'touch', 'flat', 'cmd', 'cmdFlat', 'speed', 'hp'].includes(k) && !k.startsWith('abilities.');

// In-app question in the bottom panel. Resolves with the chosen button's value, or null if closed.
let askResolve = null;
function ask({ title, body = '', buttons }) {
  if (askResolve) askResolve(null);
  return new Promise((res) => { askResolve = res; openDrawer({ type: 'ask', title, body, buttons }); });
}
// The favored class bonus for the new level: defaults to what this class has been taking.
function fcLevelChoice(c, pickId, st) {
  const cl = c.classes.find((x) => x.id === pickId) || (pickId.startsWith('new:') ? { preset: pickId.slice(4), fc: R.newFc() } : null);
  if (cl && R.isPrestige(cl)) return '';
  const fc = cl?.fc || R.newFc(), o = cl ? R.fcOption(c, cl) : null;
  const usual = ['hp', 'skill', 'alt'].filter((k) => R.num(fc[k])).sort((a, b) => R.num(fc[b]) - R.num(fc[a]))[0] || '';
  const v = st.fcb ?? usual;
  const list = [['', 'None (not my favored class)'], ['hp', '+1 hit point'], ['skill', '+1 skill rank'], ...(o ? [['alt', `Race option: ${o.s}`]] : [])];
  return `<label class="field gap-top"><span>Favored class bonus</span><select id="lv-fcb">${list.map(([k, t]) =>
    `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
}
function levelUpDrawer() {
  const c = char(), st = drawerState;
  const have = c.classes.filter((x) => x.preset !== 'custom' || x.name).map((x) => [x.id, `${x.name} ${R.num(x.level)} → ${R.num(x.level) + 1}`, x.hd]);
  const fresh = Object.entries(R.CLASSES).filter(([k, v]) => !c.classes.some((x) => x.preset === k) && !offBook(v.list));
  const others = [...fresh.filter(([k]) => !isPr(k)).map(([k, v]) => ['new:' + k, v.name, v.hd])
    .sort((a, b) => a[1].localeCompare(b[1])), ['new:custom', 'Custom / other class', 8]];
  const prestige = fresh.filter(([k]) => isPr(k)).map(([k, v]) => {
    const miss = R.prestigeReqs(c, D, { preset: k, level: 0, bab: v.bab }).filter((r) => r.st === 'no').flatMap((r) => r.miss);
    return ['new:' + k, v.name, v.hd, miss];
  }).sort((a, b) => a[3].length - b[3].length || a[1].localeCompare(b[1]));
  const all = [...have, ...others, ...prestige];
  const pick = all.find((o) => o[0] === st.pick) || all[0];
  const first = D.level === 0;
  const avg = first ? pick[2] : Math.floor(pick[2] / 2) + 1;
  const opt = ([v, t, hd, miss]) => `<button class="lib-item ${v === pick[0] ? 'picked' : ''}" data-lv-pick="${v}" aria-pressed="${v === pick[0]}">
      <span class="grow"><b>${esc(t)}</b><small>d${hd} hit die${miss ? (miss.length ? ` · ▲ needs ${esc(miss.join(', '))}` : ' · requirements met (the ones the app can check)') : ''}</small></span><span class="plus" aria-hidden="true">${v === pick[0] ? '✓' : ''}</span></button>`;
  return `<div class="grab"></div><h3>Add a level</h3>
    <p class="hint" style="margin-top:4px">You're level ${D.level}. Pick the class that gets the new level.</p>
    <h3 class="lib-h">Your classes</h3><div class="lib">${have.map(opt).join('') || '<p class="hint">None yet.</p>'}</div>
    <details class="sec more-classes" ${String(st.pick || '').startsWith('new:') && !isPr(String(st.pick).slice(4)) ? 'open' : ''}><summary>Start a new class</summary><div class="lib">${others.map(opt).join('')}</div></details>
    <details class="sec more-classes" ${isPr(String(st.pick || '').slice(4)) ? 'open' : ''}><summary>Start a prestige class</summary>
      <p class="hint">Ones you qualify for come first. ▲ marks requirements you don't meet yet; taking it anyway is allowed.</p><div class="lib">${prestige.map(opt).join('')}</div></details>
    <label class="field gap-top"><span>Hit points rolled (d${pick[2]}, before Con)</span>
      <input id="lv-hp" type="number" inputmode="numeric" min="1" max="${pick[2]}" value="${esc(st.hp ?? avg)}"></label>
    <p class="hint">${first ? 'First level takes the full hit die.' : `Average is ${avg}.`} Con is added for you.</p>
    ${fcLevelChoice(c, pick[0], st)}
    <div class="btn-row gap-top"><button class="btn primary" data-lv-go="${pick[0]}">${icon('levelUp')}Add the level</button><button class="btn ghost" data-act="close">Cancel</button></div>`;
}
function renderDrawer() {
  const dr = $('#drawer');
  if (drawerState.type === 'ask') {
    const st = drawerState;
    dr.innerHTML = `<div class="grab"></div><h3>${esc(st.title)}</h3>${st.body ? `<p class="hint">${st.body}</p>` : ''}
      <div class="btn-row gap-top">${st.buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-ask="${i}">${esc(b.label)}</button>`).join('')}</div>`;
    return;
  }
  if (drawerState.type === 'levelup') { dr.innerHTML = levelUpDrawer(); return; }
  if (drawerState.type === 'share') { dr.innerHTML = shareDrawer(); return; }
  if (drawerState.type === 'slot') { dr.innerHTML = slotDrawer(); return; }
  if (drawerState.type === 'dur') { dr.innerHTML = durDrawer(); return; }
  if (drawerState.type === 'hb') { dr.innerHTML = homebrewDrawer(); return; }
  if (drawerState.type === 'draw') { dr.innerHTML = drawDrawer(); return; }
  if (drawerState.type === 'books') { dr.innerHTML = booksDrawer(); return; }
  if (drawerState.type === 'pick') { dr.innerHTML = pickDrawer(); return; }
  if (drawerState.type === 'cast') { dr.innerHTML = castDrawer(); return; }
  if (drawerState.type === 'poison') { dr.innerHTML = poisonDrawer(); return; }
  if (drawerState.type === 'cdur') { dr.innerHTML = condDrawer(); return; }
  if (drawerState.type === 'conds') { dr.innerHTML = condsDrawer(); return; }
  if (drawerState.type === 'target') { dr.innerHTML = targetDrawer(); return; }
  if (drawerState.type === 'roll') { dr.innerHTML = rollDrawer(); return; }
  if (drawerState.type === 'rolls') { dr.innerHTML = rollsDrawer(); return; }
  if (drawerState.type === 'atk') { dr.innerHTML = attackRollDrawer(); return; }
  if (drawerState.type === 'spell') { dr.innerHTML = spellRollDrawer(); return; }
  if (drawerState.type === 'conc') { dr.innerHTML = concDrawer(); return; }
  if (drawerState.type === 'hp') {
    const hp = D.hp;
    dr.innerHTML = `<div class="grab"></div><h3>Hit points</h3>
      <div class="total">${hp.current}<small class="muted"> / ${hp.max}</small></div>
      <div class="pills"><span class="pill">Temp <b>${hp.temp}</b></span><span class="pill">Nonlethal <b>${hp.nonlethal}</b></span>
        <span class="pill">${STATUS_TEXT[hp.status]}</span></div>
      <input id="hp-amt" class="hp-input" type="number" inputmode="numeric" min="0" placeholder="Amount" aria-label="Amount">
      <div class="grid g2">
        <button class="btn primary" data-hp="damage">Take damage</button>
        <button class="btn" data-hp="heal">Heal</button>
        <button class="btn alt" data-hp="nonlethal">Nonlethal damage</button>
        <button class="btn" data-hp="temp">Set temp HP</button>
      </div>
      <div class="btn-row gap-top"><button class="btn ghost" data-hp="full">Full heal</button><button class="btn ghost" data-act="close">Close</button></div>
      <p class="hint">Damage comes off temp HP first. Healing also removes the same amount of nonlethal damage.</p>`;
    return;
  }
  const key = drawerState.key;
  const isAbility = key.startsWith('abilities.');
  let s = getPath(D, key);
  if (!s) { closeDrawer(); return; }
  const fmt = (v) => (SIGNED_KEYS(key) ? signed(v) : v);
  const parts = s.parts.map((p) => `<li class="${p.applied ? '' : 'skip'}">
      <span>${esc(p.label)}${p.type && !['base', 'untyped'].includes(p.type) && (!p.applied || !p.label.toLowerCase().startsWith(p.type)) ? ` <small>${p.type} bonus${p.applied ? '' : ': a bigger one of this type wins, so it doesn’t add'}</small>` : ''}</span>
      <span class="v">${p.type === 'base' && p.label.startsWith('Base') ? p.value : signed(p.value)}</span></li>`).join('');
  const where = (key.startsWith('skills.') ? 'Change ranks on the Skills tab (Edit ranks); other numbers on the <button class="link" data-tab-go="build">Build page</button>.' : 'Change the inputs on the <button class="link" data-tab-go="build">Build page</button>.')
    + ' Buffs and conditions are on the Combat tab.';
  dr.innerHTML = `<div class="grab"></div><h3>${esc(titleFor(key))}</h3>
    <div class="total">${isAbility ? `${s.score} <small class="muted">(${signed(s.mod)})</small>` : key.endsWith('.dmg') ? esc(getPath(D, key.replace(/\.dmg$/, '')).damageText) : key.endsWith('.hit') ? iters(getPath(D, key.replace(/\.hit$/, '')).attacks) : fmt(s.total)}</div>
    <ul class="parts">${parts || '<li><span>Nothing adds to this yet.</span></li>'}</ul>
    <p class="hint">${where}</p>
    <div class="btn-row gap-top">${rollable(key) ? `<button class="btn primary" data-roll-key="${esc(key)}">Roll it</button>` : ''}<button class="btn ghost" data-act="close">Close</button></div>`;
}
// ---------- Dice (0.46): tap a skill, save, initiative, ability or CMB to roll it ----------
const DICE_MODES = [['auto', 'Roll for me'], ['manual', 'I roll my own'], ['off', 'Off']];
const diceMode = () => store.settings.dice || 'auto';
const rollable = (key) => diceMode() !== 'off' && /^(skills\.#[\w-]+|saves\.(fort|ref|will)|init|cmb|abilities\.(str|dex|con|int|wis|cha))$/.test(key);
// A fair d20 from the browser's crypto source (the tiny modulo bias of 2^32 % 20 is far below anything a table would notice).
const rollDie = (n = 20) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return (a[0] % n) + 1; };
const D20_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3 43 14v20L24 45 5 34V14Z"/><path class="facet" d="M24 3 14 30h20ZM5 14l9 16M43 14l-9 16M14 30l10 15 10-15M5 34l9-4M43 34l-9-4"/></svg>';
// Which switches could change this roll: the custom ones aimed at it (Stonecunning at Perception, Hardy at saves, Tunnel Fighter at initiative).
function rollTargets(key) {
  if (key.startsWith('skills.#')) { const s = D.skills.find((x) => x.id === key.slice(8)); return (t) => t === 'skill' || t === 'skill.' + s?.key || t === 'skill@' + s?.ability || t === 'skill#' + s?.id; }
  if (key.startsWith('saves.')) { const k = key.slice(6); return (t) => t === 'save' || t === 'save.' + k || t === 'saves' || t === k; }
  if (key.startsWith('abilities.')) { const a = key.slice(10); return (t) => t === a; }
  return (t) => t === key;
}
const rollBonus = (c, key, add) => {
  const X = add.length ? R.compute({ ...c, buffs: c.buffs.map((b) => (add.includes(b.id) ? { ...b, active: true } : b)) }) : D;
  const s = getPath(X, key);
  return key.startsWith('abilities.') ? s.mod : s.total;
};
function rollSwitches(c, key) {
  const hit = rollTargets(key), base = rollBonus(c, key, []);
  return switchList(c).filter((b) => b.preset === 'custom' && !b.active && (b.effects || []).some((e) => hit(e.target)))
    .map((b) => ({ b, d: rollBonus(c, key, [b.id]) - base })).filter((x) => x.d);
}
const rollLog = () => (store.rolls[char().id] ||= []);
function logRoll(st) {
  const c = char(), bonus = rollBonus(c, st.key, st.add);
  const e = { id: st.logId || R.uid(), t: Date.now(), name: titleFor(st.key), die: st.die, bonus, total: st.die + bonus, how: st.how,
    adds: st.add.map((id) => switchInfo(c, c.buffs.find((b) => b.id === id)).label) };
  const log = rollLog(), i = log.findIndex((x) => x.id === e.id);
  if (i >= 0) log[i] = e; else log.unshift(e);
  log.length = Math.min(log.length, 50);
  st.logId = e.id; save();
}
function openRoll(key) {
  const c = char();
  const add = rollSwitches(c, key).map((x) => x.b.id).filter((id) => ui.nextRoll.has(id));
  add.forEach((id) => ui.nextRoll.delete(id));
  const st = { type: 'roll', key, add, die: null, how: 'app', logId: null, spin: 0 };
  if (diceMode() === 'auto') { st.die = rollDie(); st.spin = 1; logRoll(st); }
  openDrawer(st);
  render();
}
const natBadge = (key, die) => (die === 20 ? `<span class="nat n20">★ Natural 20${key.startsWith('saves.') ? ': always succeeds' : ''}</span>`
  : die === 1 ? `<span class="nat n1">✕ Natural 1${key.startsWith('saves.') ? ': always fails' : ''}</span>` : '');
function rollDrawer() {
  const c = char(), st = drawerState, bonus = rollBonus(c, st.key, st.add), sw = rollSwitches(c, st.key);
  const skill = st.key.startsWith('skills.#'), pad = st.die == null || st.pad;
  const spin = st.spin && motionOn(); st.spin = 0;   // the die spins once per roll, not on every redraw
  const take = st.how === 'take10' ? 'Took 10' : st.how === 'take20' ? 'Took 20' : '';
  const chips = [
    ...sw.map(({ b, d }) => `<button class="chip" data-radd="${b.id}" aria-pressed="${st.add.includes(b.id)}">${st.add.includes(b.id) ? '✓ ' : ''}${esc(switchInfo(c, b).label)} ${signed(d)}<small> ${esc(lowerFirst(b.name))}</small></button>`),
    ...(skill ? [10, 20].map((n) => `<button class="chip" data-rtake="${n}" aria-pressed="${st.how === 'take' + n}">Take ${n} · ${signed(n + bonus).replace('+', '')}</button>`) : []),
  ].join('');
  return `<div class="grab"></div><h3>${esc(titleFor(st.key))} <small class="muted">${signed(bonus)}</small></h3>
    ${st.die == null ? '<p class="hint" style="margin:0">Which number did your d20 show?</p>' : `<div class="roll-res">
      <div class="die ${spin ? 'spin' : ''} ${st.die === 20 ? 'n20' : st.die === 1 ? 'n1' : ''}">${D20_SVG}<span>${st.die}</span></div>
      <div><div class="roll-tot">${st.die + bonus}</div><div class="roll-eq">${take || st.die} ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}${st.how === 'yours' ? ' · your die' : ''} ${natBadge(st.key, take ? 0 : st.die)}</div></div></div>`}
    ${pad ? `<div class="roll-pad">${Array.from({ length: 20 }, (_, i) => `<button data-rpad="${i + 1}" aria-pressed="${st.how === 'yours' && st.die === i + 1}">${i + 1}</button>`).join('')}</div>` : ''}
    ${chips ? `<div class="roll-chips">${chips}</div>` : ''}
    <div class="btn-row gap-top">
      <button class="btn primary" data-ract="again">${st.die == null ? 'Roll for me' : 'Roll again'}</button>
      ${pad ? '' : '<button class="btn" data-ract="mine">Enter my roll</button>'}
      <button class="btn ghost" data-ract="how">How it adds up</button>
    </div>
    ${rollLog().length ? `<button class="link" data-act="rolls-open">Roll log (${rollLog().length})</button>` : ''}`;
}
function rollsDrawer() {
  const log = rollLog();
  return `<div class="grab"></div><h3>Roll log <small class="muted">${esc(char().name || '')}</small></h3>
    ${log.length ? `<div class="roll-log">${log.map(rollRow).join('')}</div>` : '<p class="hint">No rolls yet. Tap a skill, save, initiative or ability to roll it.</p>'}
    <p class="hint">Tap a roll to copy it for the GM. The last 50 rolls are kept, on this device only.</p>
    <div class="btn-row gap-top">${log.length ? '<button class="btn" data-rlog="copy">Copy all</button><button class="btn ghost" data-rlog="clear">Clear</button>' : ''}<button class="btn ghost" data-act="close">Close</button></div>`;
}
const rollText = (e) => (e.kind === 'dmg' ? `${e.name}: ${e.total} (${e.detail})`
  : `${e.name}: ${e.total} (${e.how === 'take10' ? 'took 10' : e.how === 'take20' ? 'took 20' : `d20 ${e.die}`} ${e.bonus < 0 ? '−' : '+'} ${Math.abs(e.bonus)}${e.adds.length ? `, with ${e.adds.join(', ')}` : ''}${e.note ? `; ${e.note}` : ''})`);
const rollWhen = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const rollRow = (e) => {
  const how = e.how === 'yours' ? 'your die' : e.how?.startsWith('take') ? e.how.replace('take', 'took ') : 'rolled';
  const eq = e.kind === 'dmg' ? esc(e.detail) : `${e.how?.startsWith('take') ? e.how.slice(4) : e.die} ${e.bonus < 0 ? '−' : '+'} ${Math.abs(e.bonus)}`;
  return `<button class="roll-row" data-act="roll-copy" data-id="${e.id}"><span class="nm">${esc(e.name)}<small>${rollWhen(e.t)} · ${how}${e.adds?.length ? ' · ' + esc(e.adds.join(', ')) : ''}${e.note ? ' · ' + esc(e.note) : ''}</small></span>
  ${e.kind === 'dmg' || e.how?.startsWith('take') ? '' : natBadge('', e.die)}<span class="eq">${eq}</span><b>${e.total}</b></button>`;
};
// ---------- Attack rolls (0.47): to hit, crit threats and confirmation, damage dice ----------
const plusMinus = (v) => `${v < 0 ? '−' : '+'} ${Math.abs(v)}`;
const critOf = (crit) => { const m = String(crit || '20/×2').match(/^(\d+)(?:-\d+)?\/[×x](\d+)/); return { lo: m ? +m[1] : 20, mult: m ? +m[2] : 2 }; };
// "1d12", "2d6+1", "1d6 fire" → dice groups and a flat number (anything after the dice is a label).
function parseDice(expr) {
  const out = { dice: [], flat: 0 };
  for (const m of String(expr || '').replace(/\s+/g, '').matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
    if (m[3]) out.dice.push([Math.max(1, +(m[2] || 1)) * (m[1] === '-' ? -1 : 1), +m[3]]);
    else out.flat += (m[4] === '-' ? -1 : 1) * +m[5];
  }
  return out;
}
const diceText = (dice) => dice.map(([n, f]) => `${n}d${f}`).join(' + ');
// Roll a weapon's damage, as parts: the weapon's dice and flat bonus (once per crit multiplier), extra dice like flaming
// (once), burst dice (crits only) and sneak attack (precision, never multiplied). Chips on the roll add or drop the last two.
// Your own dice: `mine` is what all your dice came to, and the sheet adds the flat bonuses.
// The chips an attack can show, like the bonuses on skill rolls: extra damage that only counts sometimes.
// pre: ticked from the start. crit: only on a crit. hit: also adds to the attack roll (bane). Precision dice and
// extra-damage dice are never multiplied on a crit.
function atkChips(at, full, mult) {
  const I = D.sneakInfo || {}, out = [], wpn = `${at.base} ${at.name}`, ranged = at.kind === 'ranged', gun = R.FIREARM.test(wpn);
  const n = (I.dice || 0) + (ranged ? I.ranged || 0 : 0) + (gun ? I.firearm || 0 : 0);
  if (n) {
    const f = I.knife ? (R.KNIFE_BLADES.test(wpn) ? 8 : 4) : 6;
    out.push({ key: 'sneak', label: `Sneak Attack +${n}d${f}`, small: I.knife ? `flat-footed or flanked · ${f === 8 ? 'd8s' : 'd4s'} (Knife Master)` : 'flat-footed or flanked', dice: [[n, f]], what: `${n}d${f} sneak attack` });
    if (f === 6 && ((I.bold && at.twoHand && !ranged) || I.prejudice))
      out.push({ key: 'sneak8', label: `Sneak dice d8s`, small: I.bold && at.twoHand ? 'charging · Bold Strike' : 'your hated foe · Extreme Prejudice', needs: 'sneak' });
  }
  if (I.studied) out.push({ key: 'studied', label: `Studied Strike +${I.studied}d6`, small: 'your studied target · ends the study', dice: [[I.studied, 6]], what: `${I.studied}d6 studied strike` });
  if (!ranged && R.hasFeat(char(), 'Precise Strike')) out.push({ key: 'precise', label: 'Precise Strike +1d6', small: 'flanking with an ally who has it too', dice: [[1, 6]], what: '1d6 precise strike' });
  if (D.vital && !full) {
    const w = parseDice(at.dice).dice.map(([k, f]) => [k * D.vital, f]);
    if (w.length) out.push({ key: 'vital', label: `${['', 'Vital Strike', 'Improved Vital Strike', 'Greater Vital Strike'][D.vital]} +${diceText(w)}`, small: 'one attack as your standard action', dice: w, what: `${diceText(w)} vital strike` });
  }
  R.condProps(at.props).forEach((p, k) => out.push({ key: 'cp' + k, label: `${p.n} +${p.dice}${p.flat ? ` +${p.flat}` : ''}`, small: p.hit ? `${p.vs} · +${p.hit} to hit too` : p.vs, dice: parseDice(p.dice).dice, flat: p.flat, hit: p.hit, what: `${p.dice}${p.flat ? ` +${p.flat}` : ''} ${p.n.toLowerCase()}` }));
  const S = D.classRolls?.smite;
  if (S) out.push({ key: 'smite', label: `${S.name} +${S.hit} hit, +${S.dmg} damage`, small: `${S.vs} foe · first hit ×2 vs ${S.double}`, flat: S.dmg, hit: S.hit, mult: true, what: `from ${S.name.toLowerCase()}` });
  for (const b of R.critDice(at.props, mult)) out.push({ key: 'burst', label: `${b.n} +${b.dice}`, small: 'on a crit', pre: true, crit: true, dice: parseDice(b.dice).dice, what: `${b.dice} (${b.n.toLowerCase()})` });
  return out;
}
// Roll a weapon's damage, as parts: the weapon's dice and flat bonus (once per crit multiplier), extra dice like flaming
// (once), then whichever chips are ticked. Your own dice: `mine` is what all your dice came to, and the sheet adds the flat bonuses.
function dmgParts(at, crit, mult, chips, full = false) {
  const times = crit ? mult : 1, base = parseDice(at.dice);
  const parts = [{ key: 'base', dice: base.dice.map(([n, f]) => [n * times, f]), flat: (at.dmg.total + base.flat) * times, what: diceText(base.dice.map(([n, f]) => [n * times, f])) }];
  (at.extra || []).forEach((x, k) => { const p = parseDice(x); parts.push({ key: 'x' + k, dice: p.dice, flat: p.flat, what: x.trim() }); });
  for (const ch of atkChips(at, full, mult)) {
    if (!chips[ch.key] || (!ch.dice && !ch.flat) || (ch.crit && !crit)) continue;
    let dice = ch.dice || [];
    if (ch.key === 'sneak' && chips.sneak8) dice = dice.map(([n]) => [n, 8]);
    // Chips that change their dice get a new key, so a re-tick rolls them afresh.
    // Bane's +2 is enhancement damage, multiplied on a crit like the weapon's own.
    parts.push({ key: ch.key + ':' + diceText(dice), dice, flat: (ch.flat || 0) * (ch.hit || ch.mult ? times : 1), what: !ch.dice || dice === ch.dice ? ch.what : `${diceText(dice)} sneak attack` });
  }
  return parts;
}
const rollPart = (p) => ({ ...p, faces: p.dice.flatMap(([n, f]) => Array.from({ length: n }, () => rollDie(f))) });
function dmgResult(parts, crit, mine = null) {
  const flat = parts.reduce((t, p) => t + p.flat, 0), rolled = mine ?? parts.reduce((t, p) => t + (p.faces || []).reduce((a, b) => a + b, 0), 0);
  // Parts with no dice (a smite's damage) only add to the flat bonus; say what's in it.
  const only = parts.filter((p) => !p.dice?.length && p.key !== 'base' && p.flat), what = parts.filter((p) => !only.includes(p))
    .map((p) => (mine == null && p.faces?.length ? `${p.what} [${p.faces.join(', ')}]` : p.what)).filter(Boolean).join(' + ');
  return { parts, crit, mine, total: Math.max(1, rolled + flat), detail: `${what}${mine != null ? ` [your dice ${mine}]` : ''}${flat ? ` ${plusMinus(flat)}` : ''}${only.map((p) => ` (${p.flat} ${p.what})`).join('')}` };
}
function rollDamage(at, crit, mult, mine = null, chips = {}, full = false) {
  const parts = dmgParts(at, crit, mult, chips, full);
  return dmgResult(mine == null ? parts.map(rollPart) : parts, crit, mine);
}
// A chip changed: keep the dice already rolled, roll only what's new, drop what's gone. Your own dice: ask again.
function rechip(st) {
  const at = atkNow(st), { mult } = critOf(at.crit);
  const add = atkChips(at, st.full, mult).filter((x) => st.chips[x.key] && x.hit).reduce((t, x) => t + x.hit, 0), delta = add - (st.hitAdd || 0);
  st.hitAdd = add;
  for (const [i, r] of st.rows.entries()) {
    r.bonus += delta;
    if (!r.dmg) { if (delta && r.die != null) logAttack(st, r, i); continue; }
    if (r.dmg.mine != null) { r.dmg = null; logAttack(st, r, i); continue; }
    const ra = atkOf(st, r), want = dmgParts(ra, r.dmg.crit, critOf(ra.crit).mult, st.chips, st.full), had = new Map(r.dmg.parts.map((p) => [p.key, p]));
    r.dmg = dmgResult(want.map((p) => (had.has(p.key) ? had.get(p.key) : rollPart(p))), r.dmg.crit);
    logAttack(st, r, i);
  }
}
const yesBuffs = (c, ids) => (ids || []).map((id) => c.buffs.find((b) => b.id === id)).filter(Boolean);
const atkNow = (st) => { const c = char(); return attackWith(c, yesBuffs(c, st.yes)).attacks.find((x) => x.id === st.atk); };
// The weapon one row of the roll uses: its own (a creature's claw or bite in a full attack), else the roll's.
// A natural attack beside a weapon (sec2) uses its numbers as a secondary attack.
const atkOf = (st, r) => {
  if (!r?.atk) return atkNow(st);
  const c = char(), on = yesBuffs(c, st.yes);
  if (!r.sec2 && !r.tw) return attackWith(c, on).attacks.find((x) => x.id === r.atk) || atkNow(st);
  const cc = on.length ? { ...c, buffs: c.buffs.map((b) => (on.some((x) => x.id === b.id) ? { ...b, active: true } : b)) } : c;
  const tw = r.tw ? R.asTwoWeapon(cc) : cc;   // two-weapon fighting (0.66): each hand at its own penalty
  return R.compute(r.sec2 ? R.asSecondary(tw) : tw).attacks.find((x) => x.id === r.atk) || atkNow(st);
};
function rollAttackFromSheet(id) {
  const c = char(), at = D.attacks.find((x) => x.id === id), qs = askSwitches(c);
  if (!at) return;
  if (qs.length) openDrawer({ type: 'target', roll: true, atk: id, full: false, name: `Attack: ${at.name}`, qs: qs.map((b) => b.id), yes: [] });
  else openAttackRoll(id, false, []);
}
function openAttackRoll(atk, full, yes = [], opts = {}) {
  const st = { type: 'atk', atk, full, yes, spin: 1, rows: [], chips: { burst: true, sneak: ui.nextRoll.has('sneak'), smite: !!ui.smiteOn, vital: !!opts.vital && !full }, hitAdd: 0 }, at = atkNow(st);
  if (!at) return;
  ui.nextRoll.delete('sneak');
  if (!atkChips(at, full, critOf(at.crit).mult).some((x) => x.key === 'sneak')) st.chips.sneak = false;
  // Chips on from the start that add to hit (a smite already running) count from the first roll.
  st.hitAdd = atkChips(at, full, critOf(at.crit).mult).filter((x) => st.chips[x.key] && x.hit).reduce((t, x) => t + x.hit, 0);
  const blank = { die: null, conf: null, res: null, dmg: null, how: 'app', logId: null, dlogId: null };
  st.rows = (full ? at.attacks : [at.attacks[0]]).map((bonus) => ({ bonus: bonus + st.hitAdd, ...blank }));
  // A creature's full attack (0.61): every natural attack, each as many times as it has (Claw ×4 is four rows), secondary ones at their lower bonus.
  if (full && opts.natural) {
    st.natural = true; st.rows = [];
    const all = attackWith(char(), yesBuffs(char(), yes)).attacks;
    for (const { w, n } of R.naturalStrikes(char())) {
      const a = all.find((x) => x.id === w.id); if (!a) continue;
      const base = a.name.replace(/\s*×\s*\d+\s*$/, '');
      for (let k = 0; k < n; k++) st.rows.push({ atk: w.id, label: n > 1 ? `${base} ${k + 1}` : base, bonus: a.attacks[0] + st.hitAdd, ...blank });
    }
    if (!st.rows.length) return;
  }
  // A weapon and natural attacks in one full attack (0.62): the weapon's attacks, then each natural one as secondary.
  if (full && opts.mixed) {
    const mixed = R.mixedNatural(char());
    if (mixed.length) {
      st.mixed = true;
      st.rows = at.attacks.map((b, k) => ({ label: at.attacks.length > 1 ? `${at.name} ${k + 1}` : at.name, bonus: b + st.hitAdd, ...blank }));
      for (const { w, n } of mixed) {
        const s = atkOf(st, { atk: w.id, sec2: true }); if (!s) continue;
        const base = w.name.replace(/\s*×\s*\d+\s*$/, '');
        for (let k = 0; k < n; k++) st.rows.push({ atk: w.id, sec2: true, label: n > 1 ? `${base} ${k + 1}` : base, bonus: s.attacks[0] + st.hitAdd, ...blank });
      }
    }
  }
  // Two weapons (0.66): the main hand's attacks, the off hand's, then natural attacks as secondary.
  const T = full && opts.two ? R.twoWeapons(char()) : null;
  if (T) {
    st.two = true; st.mixed = false; st.rows = [];
    const put = (w, label, sec2) => {
      const s = atkOf(st, { atk: w.id, tw: true, sec2 }); if (!s) return;
      const n = sec2 ? sec2 : s.attacks.length, list = sec2 ? Array(n).fill(s.attacks[0]) : s.attacks;
      list.forEach((b, k) => st.rows.push({ atk: w.id, tw: true, ...(sec2 ? { sec2: true } : {}), label: n > 1 ? `${label} ${k + 1}` : label, bonus: b + st.hitAdd, ...blank }));
    };
    put(T.main, T.main.name || 'Weapon');
    put(T.off, T.off.double ? T.off.name : `${T.off.name || 'Weapon'} (off hand)`);
    for (const { w, n } of R.mixedNatural(char())) put(w, w.name.replace(/\s*×\s*\d+\s*$/, ''), n);
  }
  // Flurry of blows (0.88): the monk's flurry attacks with one weapon; 1 ki buys one more at the highest bonus.
  if (full && opts.flurry) {
    const F = R.flurryOf(char(), attackWith(char(), yesBuffs(char(), yes)), atk);
    if (F) { st.flurry = true; st.rows = F.attacks.map((b) => ({ bonus: b + st.hitAdd, ...blank })); }
  }
  if (diceMode() === 'auto') st.rows.forEach((r, i) => { r.die = rollDie(); afterDie(st, r, i); });
  openDrawer(st); render();
}
// The ki extra attack in a flurry: switching it on spends 1 ki and adds a row at the highest bonus; off gives the ki back.
function flurryKi(st) {
  const c = char(), t = R.kiTracker(c), F = R.flurryOf(c, attackWith(c, yesBuffs(c, st.yes)), st.atk);
  if (!F || F.ki == null) return;
  const had = st.rows.findIndex((r) => r.ki);
  if (had >= 0) {
    const r = st.rows[had];
    store.rolls[c.id] = rollLog().filter((x) => x.id !== r.logId && x.id !== r.dlogId);
    st.rows.splice(had, 1);
    if (t && st.kiSpent) t.used = Math.max(0, R.num(t.used) - 1);
    st.kiSpent = false; touched(true); return;
  }
  if (t && R.trackerLeft(t, c) <= 0) { toast(`No ${t.name} left.`); return; }
  if (t) t.used = R.num(t.used) + 1;
  st.kiSpent = !!t;
  const r = { ki: true, label: 'Ki', bonus: F.ki + (st.hitAdd || 0), die: null, conf: null, res: null, dmg: null, how: 'app', logId: null, dlogId: null };
  const at = st.rows.findIndex((x) => x.bonus < r.bonus);
  st.rows.splice(at < 0 ? st.rows.length : at, 0, r);
  if (diceMode() === 'auto' && !st.rows.some((x) => x.how === 'yours')) { r.die = rollDie(); afterDie(st, r, st.rows.indexOf(r)); }
  else r.how = st.rows.some((x) => x.how === 'yours') ? 'yours' : 'app';
  touched(true);
}
// What a natural attack does on a hit besides damage (0.64): free combat maneuvers to roll, and reminders for the GM.
const RIDER_MOVES = {
  trip: ['Trip', 'Trip for free: no attack of opportunity, and a failed trip doesn’t trip it in return.', 0],
  grab: ['Grab', 'Grab for free: start a grapple without an attack of opportunity, +4 from grab (a foe its size or smaller).', 4],
  pull: ['Pull', 'Pull for free: a combat maneuver to pull the target 5 ft closer.', 0],
  push: ['Push', 'Push for free: a combat maneuver to push the target 5 ft away.', 0],
};
function riderHtml(c, st, r) {
  const ra = atkOf(st, r), X = ra?.riders || {}, pz = r.pz;
  if (!ra?.riders && !pz) return '';
  const moves = Object.entries(RIDER_MOVES).filter(([k]) => X[k]).map(([k, [name, text, plus]]) => {
    const cmb = D.cmb.total + plus, got = r.rid?.[k];
    return `<div class="rider"><p>${esc(text)}</p><div class="btn-row">
      <button class="btn small" data-rider="${k}">${got ? 'Roll again' : `Roll ${name.toLowerCase()}`} · CMB ${signed(cmb)}</button>
      ${got ? `<span>${got.die} ${plusMinus(got.cmb)} = <b>${got.die + got.cmb}</b> vs its CMD</span>` : ''}</div></div>`;
  }).join('');
  const notes = [
    X.poison ? `Tell your GM: the target makes a Fort save${ra.poisonDc ? ` (DC ${ra.poisonDc})` : ''} or is poisoned${ra.poisonText ? `: ${ra.poisonText}.` : '. What the poison does is in its notes.'}` : '',
    X.bleed ? `Tell your GM: the target takes ${X.bleed} bleed damage at the start of each of its turns until it’s healed.` : '',
    X.attach ? 'Tell your GM: it attaches, holding on to the target and moving with it, until it’s pulled off.' : '',
    pz ? `Tell your GM: ${pzTell(pz)}. The poison on your weapon is used up.` : '',
  ].filter(Boolean).map((t) => `<p class="rider-note">${esc(t)}</p>`).join('');
  return moves + notes;
}
// What a crit's confirmation roll adds on top of the attack bonus: confirm bonuses (Critical Focus, switches said yes to), and
// Improved Devastating Strike's +2 per Vital Strike step when the vital strike chip is on.
const confOf = (st, r) => (atkOf(st, r)?.confirm || 0) + (st.chips?.vital && R.hasFeat(char(), 'Improved Devastating Strike') ? 2 * (D.vital || 0) : 0);
const isThreat = (st, r) => r.die != null && r.die !== 1 && r.die >= critOf(atkOf(st, r).crit).lo;
function afterDie(st, r, i) {
  if (isThreat(st, r) && diceMode() === 'auto' && r.how === 'app') r.conf = rollDie();
  if (r.die === 1) r.res = 'miss';
  logAttack(st, r, i);
}
function logAttack(st, r, i) {
  const c = char(), at = atkOf(st, r), log = rollLog();
  const e = { id: r.logId || R.uid(), t: Date.now(), name: r.label ? `${r.label} attack` : `${at.name}${st.full ? ` attack ${i + 1}` : ' attack'}`, die: r.die, bonus: r.bonus, total: r.die + r.bonus,
    how: r.how, adds: yesBuffs(c, st.yes).map((b) => switchInfo(c, b).label),
    note: [r.conf != null ? `confirm ${r.conf} ${plusMinus(r.bonus + confOf(st, r))} = ${r.conf + r.bonus + confOf(st, r)}` : isThreat(st, r) ? 'threat' : '', r.res === 'miss' ? 'missed' : r.res === 'crit' ? 'crit' : r.res === 'hit' ? 'hit' : ''].filter(Boolean).join(', ') };
  const k = log.findIndex((x) => x.id === e.id);
  if (k >= 0) log[k] = e; else log.unshift(e);
  log.length = Math.min(log.length, 50); r.logId = e.id;
  if (r.dmg) {
    const d = { id: r.dlogId || R.uid(), t: Date.now(), kind: 'dmg', name: `${r.label || at.name} damage${r.dmg.crit ? ' (crit)' : ''}`, total: r.dmg.total, detail: r.dmg.detail, how: r.how, adds: e.adds };
    const j = log.findIndex((x) => x.id === d.id);
    if (j >= 0) log[j] = d; else log.unshift(d);
    r.dlogId = d.id;
  }
  save();
}
// What's still missing for an attack: its d20, then (on a threat) the confirmation roll. Your own dice fill these in order.
function nextBlank(st) {
  for (const [i, r] of st.rows.entries()) {
    if (r.die == null) return { i, f: 'die' };
    if (isThreat(st, r) && r.conf == null) return { i, f: 'conf' };
  }
  return null;
}
function attackRollDrawer() {
  const c = char(), st = drawerState, at = atkNow(st);
  if (!at) return '<p class="hint">That weapon is gone.</p>';
  const { mult } = critOf(at.crit), blank = nextBlank(st), spin = st.spin && motionOn(); st.spin = 0;
  const yes = yesBuffs(c, st.yes).map((b) => switchInfo(c, b).label);
  const chips = atkChips(at, st.full, mult).filter((x) => !x.needs || st.chips[x.needs]).map((x) => `<button class="chip" data-achip="${x.key}" aria-pressed="${!!st.chips[x.key]}">${st.chips[x.key] ? '✓ ' : ''}${esc(x.label)}<small> ${esc(x.small)}</small></button>`).join('');
  const F = st.flurry ? R.flurryOf(c, attackWith(c, yesBuffs(c, st.yes)), st.atk) : null, kt = R.kiTracker(c), kiOn = st.rows.some((r) => r.ki);
  const kiChip = F?.ki != null ? `<button class="chip" data-aki aria-pressed="${kiOn}">${kiOn ? '✓ ' : ''}+1 ki attack<small> ${kiOn ? 'spent 1 ki' : `one more at ${signed(F.ki + (st.hitAdd || 0))}`}${kt ? ` · ${R.trackerLeft(kt, c)} ki left` : ''}</small></button>` : '';
  const chipRow = chips || kiChip ? `<div class="roll-chips">${kiChip}${chips}</div>` : '';
  const leftOut = (st.mixed || st.natural || st.two) && R.naturalStrikes(c).reduce((t, x) => t + x.n, 0) < R.naturalFull(c).reduce((t, w) => t + R.naturalCount(w), 0);
  const T2 = st.two && R.twoWeapons(c);
  const natNote = [T2 ? `Two-weapon fighting: ${String(T2.pen[0]).replace('-', '−')} main hand, ${String(T2.pen[1]).replace('-', '−')} off hand${[T2.feat ? 'Two-Weapon Fighting' : '', T2.light ? 'a light off-hand weapon' : ''].filter(Boolean).length ? ` (with ${[T2.feat ? 'Two-Weapon Fighting' : '', T2.light ? (T2.off.double ? 'the other end, which counts as light' : 'a light off-hand weapon') : ''].filter(Boolean).join(' and ')})` : ''}. The off hand adds ${T2.doubleSlice ? 'all your Strength (Double Slice)' : 'half your Strength'} to damage.` : '',
    (st.mixed || st.two) && st.rows.some((r) => r.sec2) ? `With a weapon, natural attacks are secondary: ${R.hasFeat(c, 'Multiattack') ? '−2 (Multiattack)' : '−5'} to hit and half your Strength on damage.` : '',
    leftOut ? 'A claw or slam can’t strike with a hand that holds a weapon or shield, so those are left out.' : '',
    F ? (F.unchained ? `Flurry of blows: one extra attack at your highest bonus${F.level >= 11 ? ' (two from 11th level)' : ''}, no penalty.` : `Flurry of blows: −2 on every attack, your monk levels count as full base attack, and extra attacks as two-weapon fighting${F.level >= 15 ? ' (three from 15th)' : F.level >= 8 ? ' (two from 8th)' : ''}.`) + ' Each attack can be an unarmed strike or a monk weapon.' : ''].filter(Boolean).join(' ');
  const ownDice = (r) => { const ra = atkOf(st, r); return dmgParts(ra, r.res === 'crit', critOf(ra.crit).mult, st.chips, st.full).map((p) => p.what).filter((w) => /d\d/.test(w)).join(' + '); };
  const lab = (r, i) => (r.label ? `${esc(r.label)} ` : st.full ? `${i + 1}. ` : '');
  const row = (r, i) => {
    if (r.die == null) return `<div class="atk-roll wait"><span class="ar-n">${lab(r, i)}${signed(r.bonus)}</span><span class="muted">waiting for your d20</span></div>`;
    const threat = isThreat(st, r), tot = r.die + r.bonus;
    const res = r.res ? `<div class="ar-res ${r.res}">${r.res === 'miss' ? (r.die === 1 ? 'Natural 1: a miss' : 'Missed') : r.res === 'crit' ? 'Critical hit' : 'Hit'}
        ${r.die === 1 ? '' : `<button class="link" data-ares="">change</button>`}</div>`
      : `<div class="btn-row ar-btns">${threat && r.conf != null ? `<button class="btn small primary" data-ares="crit">It hit · crit</button>` : ''}
        <button class="btn small ${threat && r.conf != null ? '' : 'primary'}" data-ares="hit">${threat ? 'Just a hit' : 'Hit'}</button>
        ${r.die === 20 ? '' : '<button class="btn small" data-ares="miss">Missed</button>'}</div>`;
    const dmg = r.res === 'hit' || r.res === 'crit'
      ? (r.dmg ? `<div class="ar-dmg"><span>Damage${r.dmg.crit ? ` (crit ×${critOf(atkOf(st, r).crit).mult})` : ''}</span><b>${r.dmg.total}</b><small>${esc(r.dmg.detail)}</small></div>`
        : `<div class="ar-dmg ask"><span>Damage: roll ${esc(ownDice(r))}; your dice came to</span><input type="number" inputmode="numeric" min="0" class="tiny-num" data-rdmg-in="${i}">
            <button class="btn small" data-rdmg="${i}">Add it up</button><button class="btn small ghost" data-rdmg-roll="${i}">Roll for me</button></div>`) : '';
    return `<div class="atk-roll" data-i="${i}">
      <div class="ar-top"><span class="ar-n">${lab(r, i)}${signed(r.bonus)}</span>
        <span class="die mini ${spin ? 'spin' : ''} ${r.die === 20 ? 'n20' : r.die === 1 ? 'n1' : ''}">${D20_SVG}<span>${r.die}</span></span>
        <b class="ar-tot">${tot}</b>${natBadge('', r.die)}</div>
      ${threat ? `<div class="threat">Critical threat${r.conf != null ? ` · confirm: ${r.conf} ${plusMinus(r.bonus + confOf(st, r))} = <b>${r.conf + r.bonus + confOf(st, r)}</b>${r.conf === 20 ? ' (natural 20)' : r.conf === 1 ? ' (natural 1)' : ''}` : ' · roll again to confirm'}</div>` : ''}
      ${res}${dmg}${r.res === 'hit' || r.res === 'crit' ? riderHtml(c, st, r) : ''}${r.die === 1 && atkOf(st, r)?.poisoned && !R.poisonUse(c) ? '<p class="rider-note">Natural 1 with a poisoned weapon: make a DC 15 Reflex save or poison yourself.</p>' : ''}</div>`;
  };
  const padFor = blank && (diceMode() === 'manual' || st.rows.some((r) => r.how === 'yours')) ? blank : null;
  return `<div class="grab"></div><h3>${esc(st.natural || st.mixed || st.two ? `Full attack: ${[...new Set(st.rows.map((r) => r.label.replace(/ \d+$/, '')))].join(', ')}` : st.flurry ? `Flurry of blows: ${at.name}` : st.full ? `Full attack: ${at.name}` : `${st.chips.vital && D.vital ? R.VITAL_NAMES[D.vital] : 'Attack'}: ${at.name}`)} <small class="muted">${at.poisoned && !st.full ? `poisoned (${esc(at.poisoned.n)}) · ` : ''}${yes.length ? `with ${esc(yes.join(', '))} · ` : ''}${st.mixed || st.two ? '' : `<span class="nowrap">crit ${esc(at.crit)}</span>`}</small></h3>
    ${chipRow}
    ${natNote ? `<p class="hint" style="margin:0 0 6px">${natNote}</p>` : ''}
    <div class="atk-rolls">${st.rows.map(row).join('')}</div>
    ${padFor ? `<p class="hint" style="margin:8px 0 0">${padFor.f === 'conf' ? `Confirm the crit${st.full ? ` on ${st.rows[padFor.i].label || `attack ${padFor.i + 1}`}` : ''}: which number did your d20 show?` : `${st.full ? `${st.rows[padFor.i].label || `Attack ${padFor.i + 1}`}: w` : 'W'}hich number did your d20 show?`}</p>
      <div class="roll-pad">${Array.from({ length: 20 }, (_, k) => `<button data-apad="${k + 1}">${k + 1}</button>`).join('')}</div>` : ''}
    <p class="hint" style="margin:6px 0 0">Only your GM knows the target’s AC: say whether each attack hit, and the damage rolls.</p>
    <div class="btn-row gap-top">
      ${blank && !padFor ? '' : `<button class="btn primary" data-aact="again">Roll again</button>`}
      ${padFor ? '' : '<button class="btn" data-aact="mine">Enter my rolls</button>'}
      <button class="btn ghost" data-act="close">Close</button>
    </div>`;
}
// ---------- Spell rolls (0.50): damage and healing dice, save DC, spell resistance, metamagic ----------
// A spell's roll data: from the sheet's copy, else the spell list (loaded on first need).
function spellR(sp) {
  if (sp?.d?.r) return sp.d.r;
  if (!DB_BASE.spells) { if (!LOADING_IX.spells) { LOADING_IX.spells = true; loadDb('spells').then(() => render()).catch(() => {}); } return null; }
  const n = String(sp?.name || '').toLowerCase();
  return n ? DB_BASE.spells.find((e) => e.n.toLowerCase() === n)?.r || null : null;
}
const MM = [['emp', 'Empower Spell', 'Empower', '×1½', 2], ['max', 'Maximize Spell', 'Maximize', 'highest rolls', 3], ['int', 'Intensified Spell', 'Intensified', '+5 levels to the cap', 1]];
// opts.mm: metamagic picked when casting (a spontaneous caster); a prepared spell brings its own. Its DC is from its real level.
async function openSpellRoll(kId, spId, opts = {}) {
  const c = char(), k = c.casters.find((x) => x.id === kId), sp = k?.spells.find((x) => x.id === spId);
  if (!sp) return;
  if (!spellR(sp) && !DB_BASE.spells) await loadDb('spells').catch(() => {});
  const r = spellR(sp);
  if (!r) { toast(`${sp.name || 'That spell'} has no damage or healing dice to roll.`); return; }
  const s = R.spellSlot(c, k.style === 'prepared' ? sp : { ...sp, mm: opts.mm || [], heighten: opts.hi ?? '' });
  const K = R.casterStats(k, c, D), L = s.real;
  const st = { type: 'spell', kId, spId, L, r, cl: K.cl, dc: K.levels[L]?.dc, conc: K.concentration, chips: { surp: ui.nextRoll.has('sneak') && !!D.sneakInfo?.spells,
    ...Object.fromEntries(MM.filter(([, feat]) => s.mm.includes(feat)).map(([key]) => [key, true])) }, rolls: null, mine: null, how: 'app', logId: null, applied: false, srRoll: null, hits: null };
  if (st.chips.surp) ui.nextRoll.delete('sneak');
  // Rays and touch spells (0.51): an attack roll for each, like a weapon's; only hits deal damage, a confirmed 20 doubles it.
  if (spellAtk(st) === 'bw') { st.chips.all = !opts.cast || /ally/i.test(sp.name); st.hits = bwHits(st); }   // cast this round: one attack (a spiritual ally gets all of them)
  else if (spellAtk(st)) st.hits = Array.from({ length: R.spellDice(r, st.cl).count }, () => ({ die: null, conf: null, res: null }));
  if (diceMode() === 'auto') { rollSpell(st); st.hits?.forEach((h, i) => { spellDie(st, h, rollDie()); logSpellAtk(st, i); }); logSpell(st); }
  else st.how = 'yours';
  openDrawer(st); render();
}
function spellParts(st) {
  const sd = R.spellDice(st.r, st.cl, { intensified: !!st.chips.int });
  if (spellAtk(st) === 'bw') sd.count = st.hits?.length || 1;   // a spiritual weapon: one damage roll per attack it makes
  const surp = st.chips.surp && D.sneak && sd.k === 'dmg' ? [{ key: 'surp', dice: [[D.sneak, 6]], flat: 0, t: 'sneak attack' }] : [];
  return { ...sd, each: (i) => [...sd.parts, ...(i === 0 ? surp : [])] };
}
// The attack a spell needs, if it's one the sheet rolls: rays and ranged touch (Dex), melee touch (Str), normal attacks.
// Healing spells only attack the unwilling, so they don't get rows.
const spellAtk = (st) => (st.r.atk && st.r.k === 'dmg' ? st.r.atk : '');
// Spiritual weapon and spiritual ally (0.82): their own attack, your base attack bonus + Wisdom modifier, with an extra
// attack at −5 for each +5 of base attack bonus past the first (not in the round it's cast). Your feats don't change it.
const bwAttacks = () => Math.min(4, 1 + Math.floor(Math.max(0, D.bab.total - 1) / 5));
const bwHits = (st) => Array.from({ length: st.chips.all ? bwAttacks() : 1 }, () => ({ die: null, conf: null, res: null }));
function spellAtkBonus(st, i = 0) {
  if (st.abil?.key === 'bomb') return D.classRolls.bomb.atk;
  const a = spellAtk(st), c = char();
  if (a === 'bw') return D.bab.total + D.abilities.wis.mod - 5 * i;
  const wf = a === 'rt' && (c.feats || []).some((f) => /^weapon focus/i.test(f.name) && /ray/i.test(f.choice || f.name)) ? 1 : 0;
  return (a === 'rt' || a === 'r' ? D.ranged.total : D.melee.total) + wf;
}
function spellDie(st, h, die) {
  if (h.die == null) { h.die = die; if (die === 1) h.res = 'miss'; if (die === 20 && st.how === 'app' && diceMode() === 'auto') h.conf = rollDie(); }
  else if (h.die === 20 && h.conf == null) h.conf = die;
}
function rollSpell(st, keep = false) {
  const sd = spellParts(st), old = keep && st.rolls;
  st.rolls = Array.from({ length: sd.count }, (_, i) => sd.each(i).map((p) => {
    const was = old?.[i]?.find((q) => q.key === p.key && diceText(q.dice) === diceText(p.dice));
    return was ? { ...p, faces: was.faces } : rollPart(p);
  }));
  st.mine = null; st.how = 'app'; st.applied = false;
}
// One ray or missile: dice, then Maximize/Empower on the spell's own dice (sneak attack dice are never changed), then flat.
function spellTotal(st, parts, mine = null, crit = false) {
  let total = 0; const bits = [];
  for (let p of parts) {
    // A critical hit rolls the spell's dice twice and doubles its bonuses; sneak attack dice stay as they are.
    if (crit && p.key !== 'surp') {
      if (mine == null && !p.extra) p.extra = p.dice.flatMap(([n, f]) => Array.from({ length: n }, () => rollDie(f)));
      p = { ...p, dice: p.dice.map(([n, f]) => [n * 2, f]), faces: [...(p.faces || []), ...(p.extra || [])], flat: p.flat * 2 };
    }
    const most = p.dice.reduce((t, [n, f]) => t + n * f, 0);
    const rolled = mine != null ? (p.key === 'main' ? mine : 0) : (p.faces || []).reduce((a, b) => a + b, 0);
    let v = rolled;
    const mm = p.key !== 'surp';
    if (mm && st.chips.max) v = most + (st.chips.emp ? Math.floor(rolled / 2) : 0);
    else if (mm && st.chips.emp) v = Math.floor(rolled * 1.5);
    total += v + p.flat;
    const what = `${diceText(p.dice)}${p.t ? ` ${p.t}` : ''}`;
    const faces = mine != null ? (p.key === 'main' ? ` [your dice ${mine}]` : '') : p.faces?.length ? ` [${p.faces.join(', ')}]` : '';
    const how = mm && st.chips.max ? (st.chips.emp ? ' maximized, +½ of the roll' : ' maximized') : mm && st.chips.emp ? ' ×1½' : '';
    bits.push(`${what}${st.chips.max && mm ? '' : faces}${how}${p.flat ? ` ${plusMinus(p.flat)}` : ''}`);
  }
  return { total: Math.max(st.r.k === 'heal' || st.r.k === 'temp' ? 0 : 1, total), detail: bits.join(' + ') };
}
// The spell a roll is for: one from your spell lists, or the one inside a wand, scroll or potion (0.52).
function spellOf(st) {
  if (st.item) return { name: st.item.label, d: st.item.d };
  const sp = char().casters.find((x) => x.id === st.kId)?.spells.find((x) => x.id === st.spId);
  return sp ? { name: sp.name, d: sp.d || DB_BASE.spells?.find((e) => e.n.toLowerCase() === String(sp.name).toLowerCase()) || {} } : null;
}
// A wand, scroll or potion's spell, once the spell list has loaded (only names that start with one load it).
function itemSp(name) {
  if (!/^\s*(wand|scroll|potion|oil)/i.test(name || '')) return null;
  if (!DB_BASE.spells) { if (!LOADING_IX.spells) { LOADING_IX.spells = true; loadDb('spells').then(() => render()).catch(() => {}); } return null; }
  return R.itemSpell(name, DB_BASE.spells);
}
// A daily counter was spent: roll what it's for (a wand's spell, channel, a touch, a bomb) or start a smite.
function trackerRoll(t, d = {}) {
  if (!t) return;
  const X = D.classRolls || {}, n = t.name || '';
  if (d.abil === 'smite' || (!d.abil && X.smite && X.smite.tracker.test(n))) { startSmite(); return; }
  if (d.abil) { openAbilRoll(d.abil, d.i || 0); return; }
  if (/^\s*(wand|scroll|potion|oil)/i.test(n)) { openItemRoll(n); return; }
  const ci = (X.channel || []).findIndex((ch) => ch.cost === 1 && ch.tracker.test(n));
  if (ci >= 0) openAbilRoll('channel', ci);
  else if (X.touch?.tracker.test(n)) openAbilRoll('touch');
  else if (X.bomb?.tracker.test(n)) openAbilRoll('bomb');
  else { const pw = choicePowers(char()).find((x) => n.toLowerCase().includes(x.n.toLowerCase())); if (pw) openPowerRoll(pw.n, pw.id); }
}
function startSmite(quiet = false) {
  const S = D.classRolls?.smite;
  if (!S) return '';
  ui.smiteOn = true;
  const msg = `+${S.hit} to hit and +${S.dmg} damage on your attack rolls until combat ends`;
  if (!quiet) toast(`${S.name}: ${msg}.`);
  return msg;
}
async function openItemRoll(name) {
  if (diceMode() === 'off') return;
  if (!DB_BASE.spells) await loadDb('spells').catch(() => {});
  const it = R.itemSpell(name, DB_BASE.spells);
  if (!it) return;
  const st = { type: 'spell', item: it, L: it.L, r: it.d.r, cl: it.cl, dc: it.dc, chips: {}, rolls: null, mine: null, how: 'app', logId: null, applied: false, srRoll: null, hits: null };
  if (spellAtk(st)) st.hits = Array.from({ length: R.spellDice(st.r, st.cl).count }, () => ({ die: null, conf: null, res: null }));
  if (diceMode() === 'auto') { rollSpell(st); st.hits?.forEach((h, i) => { spellDie(st, h, rollDie()); logSpellAtk(st, i); }); logSpell(st); }
  else st.how = 'yours';
  openDrawer(st); render();
}
function spellResults(st) {
  if (!st.rolls && st.mine == null && !st.hits) return null;
  const sd = spellParts(st);
  // Your own dice for several missiles: one total for all of them, each missile's flat bonus counted.
  const all = (parts) => parts.map((p) => ({ ...p, dice: p.dice.map(([n, f]) => [n * sd.count, f]), flat: p.flat * sd.count }));
  if (st.hits) {
    // One result per attack: nothing for a miss or an attack not decided yet.
    const each = st.hits.map((h, i) => (h.res === 'hit' || h.res === 'crit'
      ? (h.mine != null ? spellTotal(st, sd.each(i), h.mine, h.res === 'crit') : st.rolls ? spellTotal(st, st.rolls[i], null, h.res === 'crit') : null) : null));
    return { each, sum: each.reduce((t, x) => t + (x?.total || 0), 0), hits: true };
  }
  const each = st.mine != null ? [spellTotal(st, sd.count > 1 ? all(sd.each(0)) : sd.each(0), st.mine)] : st.rolls.map((parts) => spellTotal(st, parts));
  return { each, sum: each.reduce((t, x) => t + x.total, 0), allMine: st.mine != null && sd.count > 1 };
}
function logSpell(st) {
  const sp = spellOf(st), res = spellResults(st);
  if (!sp || !res) return;
  const word = st.r.k === 'heal' ? 'healing' : st.r.k === 'temp' ? 'temporary HP' : 'damage';
  const mm = MM.filter(([key]) => st.chips[key]).map(([, , n]) => n).concat(st.chips.surp ? ['Surprise Spells'] : []);
  const done = res.each.filter(Boolean);
  if (!done.length) return;
  const e = { id: st.logId || R.uid(), t: Date.now(), kind: 'dmg', name: `${sp.name} ${word}${done.length > 1 ? ` (${done.length})` : ''}`, total: res.sum,
    detail: done.map((x) => x.detail).join(' · '), how: st.how, adds: mm };
  const log = rollLog(), i = log.findIndex((x) => x.id === e.id);
  if (i >= 0) log[i] = e; else log.unshift(e);
  log.length = Math.min(log.length, 50); st.logId = e.id; save();
}
function logSpellAtk(st, i) {
  const sp = spellOf(st), h = st.hits[i], bonus = spellAtkBonus(st, i), cf = spellAtk(st) === 'bw' ? 0 : D.confirm?.total || 0;
  if (!sp || h.die == null) return;
  const e = { id: h.logId || R.uid(), t: Date.now(), name: `${sp.name}${st.hits.length > 1 ? ` ${i + 1}` : ''} attack`, die: h.die, bonus, total: h.die + bonus, how: st.how, adds: [],
    note: [h.conf != null ? `confirm ${h.conf} ${plusMinus(bonus + cf)} = ${h.conf + bonus + cf}` : h.die === 20 ? 'threat' : '', h.res === 'miss' ? 'missed' : h.res || ''].filter(Boolean).join(', ') };
  const log = rollLog(), k = log.findIndex((x) => x.id === e.id);
  if (k >= 0) log[k] = e; else log.unshift(e);
  log.length = Math.min(log.length, 50); h.logId = e.id; save();
}
// The next d20 your own dice fill in: an attack, then its confirmation on a 20.
const spellBlank = (st) => { for (const [i, h] of (st.hits || []).entries()) { if (h.die == null) return { i, f: 'die' }; if (h.die === 20 && h.conf == null) return { i, f: 'conf' }; } return null; };
function spellHitRows(st, sd, res, many, label, word) {
  const bw = spellAtk(st) === 'bw', kind = { rt: 'ranged touch', mt: 'melee touch', r: 'ranged', m: 'melee', bw: 'its own' }[spellAtk(st)];
  const conf = bw ? 0 : D.confirm?.total || 0;   // your feats don't help a spiritual weapon confirm
  const rows = st.hits.map((h, i) => {
    const bonus = spellAtkBonus(st, i), n = many ? `${label} ${i + 1}: ` : '';
    if (h.die == null) return `<div class="atk-roll wait"><span class="ar-n">${n}${signed(bonus)}</span><span class="muted">waiting for your d20</span></div>`;
    const threat = h.die === 20, tot = h.die + bonus;
    const resLine = h.res ? `<div class="ar-res ${h.res}">${h.res === 'miss' ? (h.die === 1 ? 'Natural 1: a miss' : 'Missed') : h.res === 'crit' ? 'Critical hit' : 'Hit'}
        ${h.die === 1 ? '' : `<button class="link" data-shit="${i}" data-v="">change</button>`}</div>`
      : `<div class="btn-row ar-btns">${threat && h.conf != null ? `<button class="btn small primary" data-shit="${i}" data-v="crit">It hit · crit</button>` : ''}
        <button class="btn small ${threat && h.conf != null ? '' : 'primary'}" data-shit="${i}" data-v="hit">${threat ? 'Just a hit' : 'Hit'}</button>
        ${h.die === 20 ? '' : `<button class="btn small" data-shit="${i}" data-v="miss">Missed</button>`}</div>`;
    const x = res?.each[i];
    const dmg = h.res === 'hit' || h.res === 'crit' ? (x ? `<div class="ar-dmg"><span>${word}${h.res === 'crit' ? ' (crit ×2)' : ''}</span><b>${x.total}</b><small>${esc(x.detail)}</small></div>`
      : `<div class="ar-dmg ask"><span>${word}: roll ${esc(sd.each(i).map((p) => `${diceText(p.dice.map(([a, f]) => [h.res === 'crit' && p.key !== 'surp' ? a * 2 : a, f]))}${p.t ? ` ${p.t}` : ''}`).join(' + '))}; your dice came to</span>
          <input type="number" inputmode="numeric" min="0" class="tiny-num" data-shit-in="${i}"><button class="btn small" data-sact="hit-mine" data-i="${i}">Add it up</button><button class="btn small ghost" data-sact="hit-roll" data-i="${i}">Roll for me</button></div>`) : '';
    return `<div class="atk-roll"><div class="ar-top"><span class="ar-n">${n}${signed(bonus)}</span>
        <span class="die mini ${h.die === 20 ? 'n20' : h.die === 1 ? 'n1' : ''}">${D20_SVG}<span>${h.die}</span></span><b class="ar-tot">${tot}</b>${natBadge('', h.die)}</div>
      ${threat ? `<div class="threat">Critical threat${h.conf != null ? ` · confirm: ${h.conf} ${plusMinus(bonus + conf)} = <b>${h.conf + bonus + conf}</b>` : ' · roll again to confirm'}</div>` : ''}
      ${resLine}${dmg}</div>`;
  }).join('');
  const blank = spellBlank(st), pad = blank && st.how === 'yours';
  const hitN = res ? res.each.filter(Boolean).length : 0;
  const bonus = spellAtkBonus(st);
  return `<p class="small-note" style="margin:0 0 6px">${esc(kind[0].toUpperCase() + kind.slice(1))} attack ${signed(bonus)}${bw ? ` (base attack ${signed(D.bab.total)}, Wis ${signed(D.abilities.wis.mod)})` : ''} · crit on a 20 (×2)</p>
    <div class="atk-rolls">${rows}</div>
    ${hitN > 1 ? `<p class="small-note" style="margin:6px 0 0">${hitN === 2 ? 'Both hits' : `All ${hitN} hits`} at one target: <b>${res.sum}</b></p>` : ''}
    ${pad ? `<p class="hint" style="margin:8px 0 0">${blank.f === 'conf' ? 'Confirm the crit' : `${many ? `${label} ${blank.i + 1}: w` : 'W'}hich number did your d20 show?`}${blank.f === 'conf' ? ': which number did your d20 show?' : ''}</p>
      <div class="roll-pad">${Array.from({ length: 20 }, (_, k) => `<button data-spad="${k + 1}">${k + 1}</button>`).join('')}</div>` : ''}
    ${st.splash ? `<p class="small-note" style="margin:6px 0 0">Splash: <b>${st.splash.n}</b> ${esc(st.splash.t)} to everyone within ${st.splash.ft} ft <span class="pill">Reflex · DC ${st.splash.dc} half</span></p>
      <p class="hint" style="margin:4px 0 0">${st.hits.some((h) => h.res === 'miss') ? 'Missed: it lands 1d8 squares off and still splashes.' : 'A miss lands 1d8 squares off and still splashes.'}</p>` : ''}
    <p class="hint" style="margin:6px 0 0">Only your GM knows the target’s AC: say whether each one hit.</p>`;
}
function spellRollDrawer() {
  const c = char(), st = drawerState, sp = spellOf(st);
  if (!sp) return '<p class="hint">That spell is gone.</p>';
  const d = sp.d, sd = spellParts(st), res = spellResults(st);
  const heal = st.r.k === 'heal', temp = st.r.k === 'temp', half = /half/i.test(d.sv || ''), save = d.sv && R.spellHasSave(d.sv) && !/harmless/i.test(d.sv);
  const pill = save ? `<span class="pill">${esc(d.sv.replace(/\s*\(.*\)/, ''))} · <b>DC ${st.dc}</b></span>` : '';
  // A wand, scroll or potion's spell is set when it's made: your metamagic feats and Surprise Spells don't change it.
  const mmChips = st.abil ? abilChips(st) : st.item ? [] : MM.filter(([key, feat]) => R.hasFeat(c, feat) && (key !== 'int' || sd.canIntensify)).map(([key, , label, what, up]) =>
    `<button class="chip" data-schip="${key}" aria-pressed="${!!st.chips[key]}">${st.chips[key] ? '✓ ' : ''}${label}<small> ${what} · a ${lvlName(Math.min(9, st.L + up)).toLowerCase()} slot</small></button>`);
  if (spellAtk(st) === 'bw' && bwAttacks() > 1 && !/ally/i.test(sp.name)) mmChips.push(`<button class="chip" data-schip="all" aria-pressed="${!!st.chips.all}">${st.chips.all ? '✓ ' : ''}A later round: ${bwAttacks()} attacks<small> · just one the round you cast it</small></button>`);
  if (!st.item && D.sneak && D.sneakInfo?.spells && sd.k === 'dmg') mmChips.push(`<button class="chip" data-schip="surp" aria-pressed="${!!st.chips.surp}">${st.chips.surp ? '✓ ' : ''}Surprise Spells +${D.sneak}d6<small> flat-footed targets</small></button>`);
  const chipRow = pill || mmChips.length ? `<div class="roll-chips">${pill}${mmChips.join('')}</div>` : '';
  const word = heal ? 'Heals' : temp ? 'Temporary HP' : 'Damage';
  const many = sd.count > 1, label = st.r.n ? (/ray/i.test(sp.name + (d.area || '')) ? 'Ray' : 'Missile') : spellAtk(st) === 'bw' ? 'Attack' : 'Hit';
  let body;
  if (st.hits) body = spellHitRows(st, sd, res, many, label, word);
  else if (!res) {
    const dice = sd.each(0).map((p) => `${diceText(p.dice)}${p.t ? ` ${p.t}` : ''}`).join(' + ');
    const allDice = many ? sd.each(0).map((p) => `${diceText(p.dice.map(([n, f]) => [n * sd.count, f]))}${p.t ? ` ${p.t}` : ''}`).join(' + ') : dice;
    body = `<div class="ar-dmg ask"><span>${word}${many ? ` (${sd.count} ${label.toLowerCase()}s)` : ''}: roll ${esc(allDice)}; your dice came to</span><input type="number" inputmode="numeric" min="0" class="tiny-num" id="spell-mine">
      <button class="btn small" data-sact="mine-add">Add it up</button><button class="btn small ghost" data-sact="roll">Roll for me</button></div>`;
  } else {
    const rows = res.each.map((x, i) => `<div class="ar-dmg">${res.allMine ? `<span>All ${sd.count}</span>` : many ? `<span>${label} ${i + 1}</span>` : `<span>${word}</span>`}<b>${x.total}</b><small>${esc(x.detail)}</small></div>`).join('');
    body = `<div class="atk-roll">${rows}
      ${res.each.length > 1 ? `<p class="small-note" style="margin:6px 0 0">${res.each.length === 2 ? 'Both' : `All ${res.each.length}`} at one target: <b>${res.sum}</b></p>` : ''}
      ${!heal && !temp && half ? `<p class="small-note" style="margin:6px 0 0">Made the save: <b>${Math.floor(res.sum / 2)}</b></p>` : ''}
      ${heal ? healButtons(st, res) : ''}
      ${temp ? `<div class="btn-row gap-top"><button class="btn small primary" data-sact="temp" ${st.applied ? 'disabled' : ''}>${st.applied ? `Added ✓` : `Give me ${res.sum} temp HP`}</button></div>` : ''}
    </div>`;
  }
  const drunk = st.item?.kind === 'potion';   // you drink it: no attack, no undead to worry about
  const notes = [
    st.r.atk && !st.hits && !drunk ? `Needs a ${{ rt: 'ranged touch', mt: 'melee touch', r: 'ranged', m: 'melee' }[st.r.atk]} attack${heal ? ' against an unwilling target' : ''}${many ? ' for each' : ''}.` : '',
    st.r.undead && !drunk ? (heal ? 'Undead take it as damage instead (Will half).' : 'Undead are healed by it instead.') : '',
    st.item && !st.item.set && !st.abil ? `Caster level ${st.cl}, the lowest for a ${lvlName(st.L).toLowerCase()} spell; if yours is higher, add (CL ${st.cl + 2}) to its name.` : '',
    sd.parts.some((p) => p.capped) ? `At its most dice${!st.item && R.hasFeat(c, 'Intensified Spell') && sd.canIntensify && !st.chips.int ? ' (Intensified raises the cap)' : ''}.` : '',
    st.r.note ? st.r.note[0].toUpperCase() + st.r.note.slice(1) + '.' : '',
    ...(st.notes || []),
  ].filter(Boolean);
  const chI = channelInstead(st);
  const srOn = /^yes/i.test(d.sr || '') && !/harmless/i.test(d.sr || '');
  const sr = srOn ? `<div class="sr-line">${st.srRoll ? `Spell resistance check: <span class="die mini">${D20_SVG}<span>${st.srRoll.die}</span></span> ${st.srRoll.die} + ${st.cl} = <b>${st.srRoll.die + st.cl}</b>
      <button class="link" data-sact="sr">again</button>` : `Spell resistance: <button class="btn small" data-sact="sr">Roll d20 + ${st.cl}</button>`}</div>` : '';
  return `<div class="grab"></div><h3>${esc(sp.name)} <small class="muted">${st.item?.sub ? esc(st.item.sub) : `${lvlName(st.L)}${st.item ? ' spell' : ''} · caster level ${st.cl}`}</small></h3>
    ${chipRow}${body}
    ${notes.length ? `<p class="hint" style="margin:6px 0 0">${esc(notes.join(' '))}</p>` : ''}
    ${sr}
    ${st.item ? '' : '<div class="sr-line"><button class="btn small ghost" data-sact="conc">Concentration check</button></div>'}
    ${chI >= 0 ? `<div class="sr-line"><button class="btn small ghost" data-sact="channel" data-i="${chI}">Channel energy instead (uses ${D.classRolls.channel[chI].cost - 1} more)</button></div>` : ''}
    <div class="btn-row gap-top">
      ${res && !(st.hits && spellBlank(st) && st.how === 'yours') ? `<button class="btn primary" data-sact="roll">Roll again</button><button class="btn" data-sact="mine">Enter my ${st.hits ? 'rolls' : 'dice'}</button>` : ''}
      <button class="btn ghost" data-act="close">Close</button>
    </div>`;
}
// ---------- Concentration (0.51): d20 + caster level + casting ability, against a DC set by what's distracting you ----------
const CONC = [
  ['def', 'Casting defensively', (L) => 15 + 2 * L, '', true], ['hurt', 'Hurt while casting', (L, a) => 10 + a + L, 'damage taken'],
  ['cont', 'Ongoing damage', (L, a) => 10 + Math.floor(a / 2) + L, 'damage this round'], ['grap', 'Grappled or pinned', (L, a) => 10 + a + L, 'their CMB', true],
  ['ent', 'Entangled', (L) => 15 + L], ['spell', 'Distracted by a spell', (L, a) => a, 'its save DC'],
  ['vig', 'Vigorous motion', (L) => 10 + L], ['vio', 'Violent motion', (L) => 15 + L], ['xvio', 'Extremely violent motion', (L) => 20 + L],
  ['rain', 'Wind or driving rain', (L) => 5 + L], ['storm', 'Hail, sleet or a storm', (L) => 10 + L],
];
function openConc(kId, L = 1) { openDrawer({ type: 'conc', kId, L, why: '', amt: '', die: null, how: diceMode() === 'manual' ? 'yours' : 'app' }); }
function concBonus(st) {
  const c = char(), k = c.casters.find((x) => x.id === st.kId), K = k && R.casterStats(k, c, D);
  const why = CONC.find((x) => x[0] === st.why), cc = R.hasFeat(c, 'Combat Casting') && why?.[4] ? 4 : 0;
  return { base: K ? K.concentration : 0, cc, total: (K ? K.concentration : 0) + cc, name: k?.name || 'Spells' };
}
function concDrawer() {
  const st = drawerState, b = concBonus(st), why = CONC.find((x) => x[0] === st.why);
  const dc = why ? why[2](st.L, Math.max(0, Math.floor(R.num(st.amt)))) : null, needAmt = why?.[3];
  const chips = CONC.map(([k, label, f, amt]) => `<button class="chip" data-conc="${k}" aria-pressed="${st.why === k}">${st.why === k ? '✓ ' : ''}${label}<small> ${amt ? (k === 'spell' ? 'its save DC' : `DC 10 + ${k === 'cont' ? '½ ' : ''}${amt.split(' ').slice(-1)[0] === 'CMB' ? 'CMB' : 'damage'} + ${st.L}`) : `DC ${f(st.L)}`}</small></button>`).join('');
  const levels = Array.from({ length: 10 }, (_, L) => `<button class="chip" data-conc-l="${L}" aria-pressed="${st.L === L}">${L}</button>`).join('');
  const ready = !!why;
  const tot = st.die != null ? st.die + b.total : null, ok = tot != null && dc != null && tot >= dc;
  const res = st.die != null ? `<div class="atk-roll"><div class="ar-top"><span class="die mini ${st.die === 20 ? 'n20' : st.die === 1 ? 'n1' : ''}">${D20_SVG}<span>${st.die}</span></span>
      <b class="ar-tot">${tot}</b><span class="muted">vs DC ${dc}</span></div>
      <div class="ar-res ${ok ? 'crit' : 'fail'}">${ok ? '✓ Made it · the spell goes off' : '✕ Failed · the spell is lost (and its slot)'}</div></div>` : '';
  return `<div class="grab"></div><h3>Concentration <small class="muted">d20 ${plusMinus(b.base)}${b.cc ? ` + 4 Combat Casting` : ''} · ${esc(b.name)}</small></h3>
    <p class="small-note" style="margin:0 0 4px">Spell level</p><div class="roll-chips">${levels}</div>
    <p class="small-note" style="margin:8px 0 4px">What’s distracting you?</p><div class="roll-chips">${chips}</div>
    ${needAmt ? `<label class="field gap-top"><span>${esc(needAmt[0].toUpperCase() + needAmt.slice(1))}</span><input type="number" inputmode="numeric" min="0" class="tiny-num" id="conc-amt" value="${esc(st.amt)}"></label>` : ''}
    ${why && dc != null && (!needAmt || st.amt !== '') ? `<p class="small-note" style="margin:8px 0 0">DC <b>${dc}</b>${b.cc ? ' · Combat Casting +4 counts' : ''}</p>` : ''}
    ${res}
    ${ready && st.how === 'yours' && st.die == null ? `<p class="hint" style="margin:8px 0 0">Which number did your d20 show?</p><div class="roll-pad">${Array.from({ length: 20 }, (_, k) => `<button data-conc-pad="${k + 1}">${k + 1}</button>`).join('')}</div>` : ''}
    <div class="btn-row gap-top">
      ${ready && (st.how === 'app' || st.die != null) ? `<button class="btn primary" data-conc-act="roll">${st.die == null ? `Roll d20 ${plusMinus(b.total)}` : 'Roll again'}</button>` : ''}
      ${ready && st.how === 'app' ? '<button class="btn" data-conc-act="mine">Enter my roll</button>' : ''}
      ${st.back ? '<button class="btn ghost" data-conc-act="back">Back to the spell</button>' : ''}
      <button class="btn ghost" data-act="close">Close</button>
    </div>`;
}
function logConc(st) {
  const b = concBonus(st), why = CONC.find((x) => x[0] === st.why), dc = why[2](st.L, Math.max(0, Math.floor(R.num(st.amt)))), tot = st.die + b.total;
  const e = { id: st.logId || R.uid(), t: Date.now(), name: `Concentration: ${why[1].toLowerCase()}`, die: st.die, bonus: b.total, total: tot, how: st.how, adds: b.cc ? ['Combat Casting'] : [], note: `DC ${dc}, ${tot >= dc ? 'made it' : 'failed'}` };
  const log = rollLog(), i = log.findIndex((x) => x.id === e.id);
  if (i >= 0) log[i] = e; else log.unshift(e);
  log.length = Math.min(log.length, 50); st.logId = e.id; save();
}
// ---------- Class abilities that roll (0.53): they borrow the spell roll drawer (st.abil says which) ----------
// Set up st.r (the dice), st.item (title, save) and st.notes from the ability and the chips picked in the drawer.
function abilSetup(st) {
  const A = st.abil, X = D.classRolls || {}, c = char(), cha = Math.max(0, D.abilities.cha.mod);
  st.notes = [];
  if (A.key === 'channel') {
    const ch = X.channel[A.i], neg = (A.energy || ch.energy) === 'negative', harm = A.mode === 'harm';
    st.dc = ch.dc;
    st.item = { label: `Channel ${neg ? 'Negative' : 'Positive'} Energy`, sub: `${ch.from} ${ch.L} · ${ch.dice}d6 · 30 ft burst`, d: { sv: harm ? 'Will half' : '', sr: 'no' } };
    st.r = { k: harm ? 'dmg' : 'heal', d: `${ch.dice}d6`, t: `${neg ? 'negative' : 'positive'} energy` };
    st.notes.push(harm ? `Every ${neg ? 'living creature' : 'undead'} in 30 ft takes it (Will DC ${ch.dc} half).` : `Every ${neg ? 'undead creature' : 'living creature'} in 30 ft heals it, foes too.`);
    if (R.hasFeat(c, 'Selective Channeling')) st.notes.push(`Selective Channeling: leave out up to ${cha}.`);
    if (!harm && neg) st.notes.push('Negative energy heals only undead.');
  } else if (A.key === 'touch') {
    const T = X.touch;
    st.item = { label: T.name, sub: `${T.from} ${T.L} · ${T.dice}d6${T.key === 'toc' ? '' : A.mode === 'other' ? ' · standard action' : ' · swift action on yourself'}`, d: { sv: '', sr: 'no' } };
    if (T.key === 'toc') {
      st.r = { k: 'dmg', d: `${T.dice}d6`, t: 'negative energy', atk: 'mt' };
      if (T.cruelties.length) st.notes.push(`${T.cruelties.join(', ')}: Fortitude DC ${T.dc} negates.`);
      st.notes.push('Heals undead instead.');
    } else {
      st.r = { k: 'heal', d: `${T.dice}d6`, t: 'healing' };
      st.notes.push(`Undead take it as damage instead (melee touch${T.key === 'loh' ? ', no save' : ''}).`);
    }
  } else if (A.key === 'bomb') {
    const B = X.bomb, m = B.mods.find((x) => x.n === A.mod), f = m?.f || 6, t = m?.t || 'fire';
    st.dc = B.dc;
    st.item = { label: m ? m.n : 'Bomb', sub: `${B.from} ${B.L} · ${B.dice}d${f} ${signed(B.flat)} ${t}`, d: { sv: '', sr: 'no' } };
    st.r = { k: 'dmg', d: `${B.dice}d${f}`, plus: B.flat, t, atk: 'rt' };
    st.splash = { n: B.dice + B.flat, t, ft: m?.splash || 5, dc: B.dc };
    if (m?.note) st.notes.push(m.note[0].toUpperCase() + m.note.slice(1) + '.');
    if (B.mods.length) st.notes.push('One discovery per bomb.');
  }
}
function openAbilRoll(key, i = 0) {
  const X = D.classRolls || {};
  if (diceMode() === 'off' || !(key === 'channel' ? X.channel?.[i] : X[key])) return;
  const c = char(), merc = {};
  for (const m of X.touch?.mercies || []) if (m.cond && c.conditions?.[m.cond]) merc[m.n] = true;
  const st = { type: 'spell', abil: { key, i, mode: key === 'channel' ? 'heal' : 'self', merc }, L: 0, cl: 1, chips: {}, rolls: null, mine: null, how: 'app', logId: null, applied: false, srRoll: null, hits: null, pets: {} };
  abilSetup(st); abilStart(st);
}
function abilStart(st) {
  st.rolls = null; st.mine = null; st.logId = null; st.applied = false; st.pets = {};
  st.hits = spellAtk(st) ? Array.from({ length: R.spellDice(st.r, st.cl).count }, () => ({ die: null, conf: null, res: null })) : null;
  if (diceMode() === 'auto') { rollSpell(st); st.hits?.forEach((h, i) => { spellDie(st, h, rollDie()); logSpellAtk(st, i); }); logSpell(st); }
  else st.how = 'yours';
  openDrawer(st); render();
}
function abilChips(st) {
  const A = st.abil, X = D.classRolls || {}, chip = (v, on, label, small = '') => `<button class="chip" data-bchip="${esc(v)}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(label)}${small ? `<small> ${esc(small)}</small>` : ''}</button>`;
  if (A.key === 'channel') {
    const ch = X.channel[A.i], neg = (A.energy || ch.energy) === 'negative';
    return [chip('mode:heal', A.mode === 'heal', neg ? 'Heal undead' : 'Heal the living'), chip('mode:harm', A.mode === 'harm', neg ? 'Harm the living' : 'Harm undead'),
      ...(ch.pick ? [chip('energy:positive', !neg, 'Positive'), chip('energy:negative', neg, 'Negative', 'your god’s choice')] : [])];
  }
  if (A.key === 'touch') {
    const T = X.touch;
    if (T.key === 'toc') return [];
    return [chip('mode:self', A.mode === 'self', 'On yourself', 'swift'), chip('mode:other', A.mode === 'other', 'On someone else', 'standard'),
      ...(T.mercies || []).map((m) => chip('merc:' + m.n, !!A.merc[m.n], m.n, m.cond ? (char().conditions?.[m.cond] ? 'ends it' : 'you’re not') : 'mercy'))];
  }
  if (A.key === 'bomb') return X.bomb.mods.map((m) => chip('mod:' + m.n, A.mod === m.n, m.n, m.t || (m.splash ? `${m.splash} ft splash` : '')));
  return [];
}
// The heal buttons: you, and your companions when the healing reaches them.
function healButtons(st, res) {
  const A = st.abil, c = char(), X = D.classRolls || {};
  const negCh = A?.key === 'channel' && (A.energy || X.channel[A.i].energy) === 'negative';
  if (negCh) return '';
  const me = !A || A.key === 'channel' || A.mode !== 'other', pets = A && (A.key === 'channel' || A.mode === 'other') ? (c.pets || []) : [];
  const ends = A?.key === 'touch' && me ? (X.touch.mercies || []).filter((m) => A.merc[m.n] && m.cond && c.conditions?.[m.cond]).map((m) => m.n) : [];
  return `<div class="btn-row gap-top">${me ? `<button class="btn small primary" data-sact="heal" ${st.applied ? 'disabled' : ''}>${st.applied ? 'Healed ✓' : `Heal me (+${res.sum} HP)${ends.length ? `, end ${ends.join(', ')}` : ''}`}</button>` : ''}
    ${pets.map((p) => `<button class="btn small" data-sact="heal-pet" data-pid="${p.id}" ${st.pets[p.id] ? 'disabled' : ''}>${st.pets[p.id] ? `${esc(p.name || 'Companion')} healed ✓` : `Heal ${esc(p.name || 'companion')} (+${res.sum})`}</button>`).join('')}</div>`;
}
// Paladins and antipaladins channel with two uses of their touch; warpriests with two fervor.
function channelInstead(st) {
  const X = D.classRolls || {}, T = X.touch, i = (X.channel || []).findIndex((ch) => ch.cost > 1 && T && String(ch.tracker) === String(T.tracker));
  return st.abil?.key === 'touch' && i >= 0 ? i : -1;
}
// ---------- Class choice powers that roll (0.54): domain, bloodline, school … powers, revelations, hexes, exploits ----------
// Each with the level of the class that has it; only powers the class has reached. Needs the choices list (loaded on first use).
function choicePowers(c) {
  if (!(c.classes || []).some((cl) => (cl.picks || []).length)) return [];
  if (!DB.choices) { if (!choicesLoading) { choicesLoading = true; loadDb('choices').then(() => { choicesLoading = false; render(); }).catch(() => { choicesLoading = false; }); } return []; }
  const out = [], seen = new Set();
  for (const cl of c.classes || []) {
    const L = R.num(cl.level), cname = R.classEntry(cl)?.n || cl.name || 'Class';
    for (const p of cl.picks || []) {
      const e = choiceEntry(p.k, p.n);
      if (!e) continue;
      const add = (n, r, from, lv) => {
        if (!r || R.num(lv || 1) > L || seen.has(n + '|' + cl.id)) return;
        seen.add(n + '|' + cl.id); out.push({ n, r, from, cls: cname, L, id: cl.id });
      };
      add(e.n, e.r, `${cname} ${e.k}`, e.lv);
      for (const pw of e.powers || []) add(pw.n, pw.r, `${e.n} ${e.k.replace(/^druid /, '')}`, pw.lv);
    }
  }
  return out;
}
// The roll data with the ability bonus folded into the flat part.
const powerR = (x) => ({ ...x.r, plus: R.num(x.r.plus) + (x.r.ab ? D.abilities[x.r.ab]?.mod || 0 : 0) });
function powerSub(x) {
  const sd = R.spellDice(powerR(x), x.L), main = sd.parts[0];
  const dice = main ? `${diceText(main.dice)}${main.flat ? ` ${plusMinus(main.flat)}` : ''}` : '';
  return [`${sd.count > 1 ? `${sd.count} × ` : ''}${dice}${x.r.t ? ' ' + x.r.t : ''}`, x.r.k === 'heal' ? 'healing' : x.r.k === 'temp' ? 'temporary HP' : '', x.r.u || ''].filter(Boolean).join(' · ');
}
function openPowerRoll(n, clsId) {
  const x = choicePowers(char()).find((p) => p.n === n && (!clsId || p.id === clsId));
  if (!x || diceMode() === 'off') return;
  const dc = x.r.dc ? 10 + Math.floor(x.L / 2) + (D.abilities[x.r.dc]?.mod || 0) : null;
  const st = { type: 'spell', item: { label: x.n, sub: `${x.from} · ${x.cls} ${x.L}`, d: { sv: x.r.sv || '', sr: 'no' }, set: true }, power: true, L: 0, r: powerR(x), cl: x.L, dc,
    chips: {}, notes: x.r.u ? [`${x.r.u[0].toUpperCase() + x.r.u.slice(1)}.`] : [], rolls: null, mine: null, how: 'app', logId: null, applied: false, srRoll: null, hits: null, pets: {} };
  abilStart(st);
}
function copyText(text, msg) {
  (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast(msg), () => toast(text));
}
function copyRoll(id) { const e = rollLog().find((x) => x.id === id); if (e) copyText(rollText(e), 'Copied: ' + rollText(e)); }
function addLevel(pick) {
  const c = char(), before = JSON.parse(JSON.stringify(c));
  const rolled = Math.max(1, Math.floor(R.num($('#lv-hp').value)));
  let cl;
  if (pick.startsWith('new:')) { cl = R.newClass(pick.slice(4)); c.classes.push(cl); }
  else { cl = c.classes.find((x) => x.id === pick); cl.level = R.num(cl.level) + 1; }
  c.hp.rolled = R.num(c.hp.rolled) + rolled;
  const fcb = $('#lv-fcb')?.value;
  if (fcb) { cl.fc = { ...R.newFc(), ...(cl.fc || {}) }; cl.fc[fcb] = R.num(cl.fc[fcb]) + 1; }
  closeDrawer(); touched(); render();
  toast(`${cl.name} ${cl.level}: now level ${D.level}, ${D.hp.max} max HP.`, 'Undo', () => {
    store.characters[store.characters.findIndex((x) => x.id === before.id)] = before; touched(); render();
  });
}
function openDrawer(state) {
  drawerState = state;
  $('#scrim').hidden = false; $('#drawer').hidden = false;
  renderDrawer();
  if (state.type === 'hp') setTimeout(() => $('#hp-amt')?.focus(), 50);
}
function closeDrawer() {
  drawerState = null;
  if (askResolve) { const r = askResolve; askResolve = null; r(null); }
  $('#scrim').hidden = true; $('#drawer').hidden = true;
}
$('#scrim').addEventListener('click', closeDrawer);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawerState) closeDrawer(); });

$('#drawer').addEventListener('input', (e) => {
  if (drawerState?.type === 'pick' && e.target.id === 'pick-q') { drawerState.q = e.target.value; drawerState.open = null; drawerState.limit = PAGE; $('#pick-list').innerHTML = pickList(); return; }
  if (drawerState?.type === 'dur' && e.target.id === 'dur-cl') {
    drawerState.cl = e.target.value;
    const b = char().buffs.find((x) => x.id === drawerState.buffId);
    $('#dur-total').textContent = roundsText(R.durationRounds(R.buffDuration(b), drawerState.cl));
    return;
  }
  if (drawerState?.type !== 'levelup') return;
  if (e.target.id === 'lv-hp') drawerState.hp = e.target.value;
});
$('#drawer').addEventListener('change', (e) => {
  if (drawerState?.type === 'books' && (e.target.dataset.book || (e.target.id === 'books-copy' && e.target.value))) { booksChange(e.target); return; }
  if (e.target.id === 'lv-fcb' && drawerState) drawerState.fcb = e.target.value;
  if (drawerState?.type === 'hb' && e.target.matches('[data-hb-re]')) { homebrewRead(); renderDrawer(); return; }
  if (drawerState?.type !== 'pick') return;
  if (e.target.id === 'pick-sort') { drawerState.sort = e.target.value; drawerState.desc = false; drawerState.open = null; drawerState.limit = PAGE; renderDrawer(); }
  if (e.target.id === 'pick-kind-sel') { drawerState.kind = e.target.value; drawerState.open = null; drawerState.limit = PAGE; renderDrawer(); }
  if (e.target.id === 'pick-cls-sel') { drawerState.cls = e.target.value; drawerState.filters = drawerState.filters.filter((x) => !/^L\d$/.test(x)); drawerState.open = null; drawerState.limit = PAGE; renderDrawer(); }
});
$('#drawer').addEventListener('click', (e) => {
  const a = e.target.closest('[data-ask]');
  if (a && askResolve) {
    const r = askResolve, v = drawerState.buttons[Number(a.dataset.ask)].value;
    askResolve = null; closeDrawer(); r(v); return;
  }
  const pk = e.target.closest('[data-lv-pick]');
  if (pk) { drawerState.pick = pk.dataset.lvPick; drawerState.hp = undefined; renderDrawer(); return; }
  const go = e.target.closest('[data-lv-go]');
  if (go) { addLevel(go.dataset.lvGo); return; }
  const sh = e.target.closest('[data-share]');
  if (sh) { shareAction(sh.dataset.share); return; }
  const po = e.target.closest('[data-act="pick-open"]');
  if (po) { openPicker(po.dataset.list, po.dataset.then, po.dataset.slot); return; }
  if (drawerState?.type === 'slot') { slotClick(e); return; }
  if (drawerState?.type === 'pick' && pickClick(e)) return;
  if (drawerState?.type === 'hb' && homebrewClick(e)) return;
  const dw = e.target.closest('[data-draw]');
  if (dw && drawerState?.type === 'draw') { drawWeapon(dw.dataset.draw); return; }
  const rk = e.target.closest('[data-roll-key]');
  if (rk) { openRoll(rk.dataset.rollKey); return; }
  const rl = e.target.closest('[data-rlog]');
  if (rl) {
    if (rl.dataset.rlog === 'copy') copyText(rollLog().map(rollText).join('\n'), `Copied ${rollLog().length} rolls.`);
    else { const keep = rollLog().slice(); store.rolls[char().id] = []; save(); renderDrawer(); render();
      toast('Roll log cleared.', 'Undo', () => { store.rolls[char().id] = keep; save(); render(); }); }
    return;
  }
  const cn = e.target.closest('[data-conc], [data-conc-l], [data-conc-pad], [data-conc-act]');
  if (cn && drawerState?.type === 'conc') {
    const st = drawerState, amt = $('#conc-amt'); if (amt) st.amt = amt.value;
    if (cn.dataset.conc) { st.why = cn.dataset.conc; st.die = null; st.logId = null; }
    else if (cn.dataset.concL) { st.L = +cn.dataset.concL; st.die = null; st.logId = null; }
    else if (cn.dataset.concAct === 'back') { openDrawer(st.back); return; }
    else if (CONC.find((x) => x[0] === st.why)?.[3] && st.amt === '' && cn.dataset.concAct !== 'mine') { $('#conc-amt')?.focus(); return; }
    else if (cn.dataset.concPad) { st.die = +cn.dataset.concPad; logConc(st); }
    else {
      const a = cn.dataset.concAct;
      if (a === 'roll') { st.how = 'app'; st.logId = null; st.die = rollDie(); logConc(st); }
      if (a === 'mine') { st.how = 'yours'; st.die = null; }
    }
    renderDrawer(); render(); return;
  }
  const bc = e.target.closest('[data-bchip]');
  if (bc && drawerState?.type === 'spell' && drawerState.abil) {
    const st = drawerState, A = st.abil, [k, v] = [bc.dataset.bchip.slice(0, bc.dataset.bchip.indexOf(':')), bc.dataset.bchip.slice(bc.dataset.bchip.indexOf(':') + 1)];
    if (k === 'merc') { A.merc[v] = !A.merc[v]; renderDrawer(); return; }
    if (k === 'mode') { A.mode = v; abilSetup(st); if (st.rolls) logSpell(st); st.applied = false; st.pets = {}; renderDrawer(); return; }
    if (k === 'energy') A.energy = v;
    if (k === 'mod') A.mod = A.mod === v ? '' : v;
    // New dice for the damage; the attack roll you already made stays.
    abilSetup(st); st.mine = null; st.hits?.forEach((h) => { h.mine = null; });
    if (st.rolls || diceMode() === 'auto') rollSpell(st);
    logSpell(st); renderDrawer(); return;
  }
  const sc = e.target.closest('[data-schip], [data-sact], [data-shit], [data-spad]');
  if (sc && drawerState?.type === 'spell') {
    const st = drawerState, c = char();
    if (sc.dataset.schip) {
      const k = sc.dataset.schip; st.chips[k] = !st.chips[k];
      if (k === 'all') {   // a spiritual weapon's attacks this round (0.82): new rows, rolled if the app rolls
        st.hits = bwHits(st); st.logId = null;
        if (st.how === 'app' && diceMode() === 'auto') st.hits.forEach((h, i) => { spellDie(st, h, rollDie()); logSpellAtk(st, i); });
      }
      if (st.rolls) { rollSpell(st, true); logSpell(st); }
    }
    else if (sc.dataset.shit != null) { const i = +sc.dataset.shit, h = st.hits[i]; h.res = sc.dataset.v || null; logSpellAtk(st, i); logSpell(st); }
    else if (sc.dataset.spad) { const b = spellBlank(st); if (b) { spellDie(st, st.hits[b.i], +sc.dataset.spad); logSpellAtk(st, b.i); } }
    else {
      const a = sc.dataset.sact;
      if (a === 'channel') {
        const ch = D.classRolls.channel[+sc.dataset.i], t = c.trackers.find((x) => ch.tracker.test(x.name || '') && !/wand/i.test(x.name)), more = ch.cost - 1;
        if (t && R.trackerLeft(t, c) < more) { toast(`Not enough ${t.name} left.`); return; }
        if (t) t.used = R.num(t.used) + more;
        touched(); openAbilRoll('channel', +sc.dataset.i); return;
      }
      if (a === 'heal-pet') {
        const res = spellResults(st), p = (c.pets || []).find((x) => x.id === sc.dataset.pid), before = JSON.parse(JSON.stringify(c));
        if (!res || !p || st.pets[p.id]) return;
        p.hp = p.hp || {}; p.hp.damage = Math.max(0, R.num(p.hp.damage) - res.sum); st.pets[p.id] = true;
        touched(); renderDrawer(); render();
        toast(`${p.name || 'Companion'} healed ${res.sum}.`, 'Undo', () => { st.pets[p.id] = false; restoreChar(before); });
        return;
      }
      if (a === 'conc') { openDrawer({ type: 'conc', kId: st.kId, L: st.L, why: '', amt: '', die: null, how: diceMode() === 'manual' ? 'yours' : 'app', back: st }); return; }
      if (a === 'roll') {
        rollSpell(st); st.logId = null;
        st.hits?.forEach((h, i) => { Object.assign(h, { die: null, conf: null, res: null, mine: null, logId: null }); spellDie(st, h, rollDie()); logSpellAtk(st, i); });
        logSpell(st);
      } else if (a === 'mine') { st.rolls = null; st.mine = null; st.how = 'yours'; st.applied = false; if (st.hits) st.logId = null; st.hits?.forEach((h) => Object.assign(h, { die: null, conf: null, res: null, mine: null, logId: null })); }
      else if (a === 'hit-mine') { const i = +sc.dataset.i, el = document.querySelector(`[data-shit-in="${i}"]`); if (!el || el.value === '') { el?.focus(); return; } st.hits[i].mine = Math.max(0, Math.floor(R.num(el.value))); logSpell(st); }
      else if (a === 'hit-roll') { const i = +sc.dataset.i; if (!st.rolls) { rollSpell(st); st.how = 'yours'; } st.hits[i].mine = null; logSpell(st); }
      else if (a === 'mine-add') { const v = Math.floor(R.num($('#spell-mine')?.value)); if (!(v >= 0) || $('#spell-mine').value === '') { $('#spell-mine')?.focus(); return; } st.mine = v; st.how = 'yours'; logSpell(st); }
      else if (a === 'sr') {
        st.srRoll = { die: rollDie() };
        const sp = c.casters.find((x) => x.id === st.kId)?.spells.find((x) => x.id === st.spId), log = rollLog();
        log.unshift({ id: R.uid(), t: Date.now(), name: `${sp?.name || 'Spell'}: spell resistance`, die: st.srRoll.die, bonus: st.cl, total: st.srRoll.die + st.cl, how: 'app', adds: [] });
        log.length = Math.min(log.length, 50); save();
      } else if (a === 'heal' || a === 'temp') {
        const res = spellResults(st), before = JSON.parse(JSON.stringify(c)), hp = c.hp;
        if (!res || st.applied) return;
        if (a === 'heal') { hp.damage = Math.max(0, R.num(hp.damage) - res.sum); hp.nonlethal = Math.max(0, R.num(hp.nonlethal) - res.sum); }
        // Mercies ticked in Lay on Hands end those conditions on you.
        if (a === 'heal' && st.abil?.key === 'touch') for (const m of D.classRolls.touch?.mercies || []) if (st.abil.merc[m.n] && m.cond) { delete c.conditions[m.cond]; delete (c.condRounds || {})[m.cond]; }
        else hp.temp = Math.max(R.num(hp.temp), res.sum);
        st.applied = true; touched(); renderDrawer(); render();
        toast(a === 'heal' ? `Healed ${res.sum}: ${D.hp.current} of ${D.hp.max} HP.` : `${res.sum} temporary HP.`, 'Undo', () => { st.applied = false; restoreChar(before); });
        return;
      }
    }
    save(); renderDrawer(); render(); return;
  }
  const pzb = e.target.closest('[data-pzw], [data-pzg], [data-pzgo], [data-pzwipe]');
  if (pzb && drawerState?.type === 'poison') {
    const s = drawerState;
    if (pzb.dataset.pzw) s.wid = pzb.dataset.pzw;
    else if (pzb.dataset.pzg) s.gid = pzb.dataset.pzg;
    else if (pzb.dataset.pzgo !== undefined) { applyPoison(); return; }
    else { const w = char().attacks.find((x) => x.id === s.wid); if (w) { delete w.coated; touched(); render(); } }
    renderDrawer(); return;
  }
  const rd = e.target.closest('[data-rider]');
  if (rd && drawerState?.type === 'atk') {
    const st = drawerState, i = +rd.closest('[data-i]').dataset.i, r = st.rows[i], k = rd.dataset.rider, [name, , plus] = RIDER_MOVES[k];
    const cmb = D.cmb.total + plus, die = rollDie(), log = rollLog(), old = r.rid?.[k];
    r.rid = { ...(r.rid || {}), [k]: { die, cmb, logId: old?.logId || R.uid() } };
    const e2 = { id: r.rid[k].logId, t: Date.now(), name: `${r.label || atkOf(st, r).name} ${name.toLowerCase()}`, die, bonus: cmb, total: die + cmb, how: 'app', adds: [], note: 'vs its CMD' };
    const j = log.findIndex((x) => x.id === e2.id); if (j >= 0) log[j] = e2; else log.unshift(e2);
    save(); renderDrawer(); render(); return;
  }
  if (e.target.closest('[data-aki]') && drawerState?.type === 'atk') { flurryKi(drawerState); save(); renderDrawer(); render(); return; }
  const ac = e.target.closest('[data-achip]');
  if (ac && drawerState?.type === 'atk') { const st = drawerState, k = ac.dataset.achip; st.chips[k] = !st.chips[k]; rechip(st); save(); renderDrawer(); render(); return; }
  const ao = e.target.closest('[data-ares], [data-apad], [data-aact], [data-rdmg], [data-rdmg-roll]');
  if (ao && drawerState?.type === 'atk') {
    const st = drawerState, at = atkNow(st), { mult } = critOf(at?.crit);
    const rowOf = (el) => st.rows[+(el.closest('[data-i]')?.dataset.i ?? el.dataset.rdmg ?? el.dataset.rdmgRoll)];
    if (ao.dataset.ares !== undefined) {
      const r = rowOf(ao), ra = atkOf(st, r); r.res = ao.dataset.ares || null; r.dmg = null; usePoison(st, r);
      if (r.res === 'hit' || r.res === 'crit') { if (r.how === 'app' && diceMode() === 'auto') r.dmg = rollDamage(ra, r.res === 'crit', critOf(ra.crit).mult, null, st.chips, st.full); }
      else if (r.dlogId) { store.rolls[char().id] = rollLog().filter((x) => x.id !== r.dlogId); r.dlogId = null; }
      logAttack(st, r, st.rows.indexOf(r));
    } else if (ao.dataset.apad) {
      const b = nextBlank(st), r = st.rows[b.i];
      if (b.f === 'die') { r.die = +ao.dataset.apad; r.how = 'yours'; if (r.die === 1) r.res = 'miss'; } else r.conf = +ao.dataset.apad;
      logAttack(st, r, b.i);
    } else if (ao.dataset.rdmg !== undefined) {
      const r = rowOf(ao), ra = atkOf(st, r), v = R.num($(`[data-rdmg-in="${ao.dataset.rdmg}"]`)?.value);
      r.dmg = rollDamage(ra, r.res === 'crit', critOf(ra.crit).mult, v, st.chips, st.full); logAttack(st, r, st.rows.indexOf(r));
    } else if (ao.dataset.rdmgRoll !== undefined) {
      const r = rowOf(ao), ra = atkOf(st, r); r.dmg = rollDamage(ra, r.res === 'crit', critOf(ra.crit).mult, null, st.chips, st.full); logAttack(st, r, st.rows.indexOf(r));
    } else if (ao.dataset.aact === 'again') {
      st.rows.forEach((r, i) => { if (r.dlogId) store.rolls[char().id] = rollLog().filter((x) => x.id !== r.dlogId);
        r.res = null; usePoison(st, r);
        Object.assign(r, { die: rollDie(), conf: null, res: null, dmg: null, how: 'app', logId: null, dlogId: null, rid: null }); afterDie(st, r, i); });
      st.spin = 1;
    } else if (ao.dataset.aact === 'mine') {
      // Your own dice replace the app's: same log entries, filled in as you tap.
      st.rows.forEach((r) => { if (r.dlogId) store.rolls[char().id] = rollLog().filter((x) => x.id !== r.dlogId); Object.assign(r, { die: null, conf: null, res: null, dmg: null, how: 'yours', dlogId: null, rid: null }); });
      store.rolls[char().id] = rollLog().filter((x) => !st.rows.some((r) => r.logId === x.id)); st.rows.forEach((r) => { r.logId = null; });
    }
    save(); renderDrawer(); render(); return;
  }
  const ro = e.target.closest('[data-radd], [data-rpad], [data-ract], [data-rtake]');
  if (ro && drawerState?.type === 'roll') {
    const st = drawerState; st.spin = 0;
    if (ro.dataset.radd) { const id = ro.dataset.radd; st.add = st.add.includes(id) ? st.add.filter((x) => x !== id) : [...st.add, id]; if (st.die != null) logRoll(st); }
    else if (ro.dataset.rpad) { st.die = +ro.dataset.rpad; st.how = 'yours'; st.pad = false; logRoll(st); }
    else if (ro.dataset.rtake) { st.die = +ro.dataset.rtake; st.how = 'take' + ro.dataset.rtake; st.pad = false; logRoll(st); }
    else if (ro.dataset.ract === 'again') { st.die = rollDie(); st.how = 'app'; st.pad = false; st.logId = null; st.spin = 1; logRoll(st); }
    else if (ro.dataset.ract === 'mine') st.pad = true;   // the number typed in replaces the app's roll in the log
    else if (ro.dataset.ract === 'how') { openDrawer({ type: 'stat', key: st.key }); return; }
    renderDrawer(); render(); return;
  }
  const tg = e.target.closest('[data-tans], [data-tq], [data-tgo]');
  if (tg && drawerState?.type === 'target') {
    const s = drawerState;
    if (tg.dataset.tq) { s.yes = s.yes.includes(tg.dataset.tq) ? s.yes.filter((x) => x !== tg.dataset.tq) : [...s.yes, tg.dataset.tq]; renderDrawer(); return; }
    const yes = tg.dataset.tans ? (tg.dataset.tans === 'yes' ? s.qs : []) : s.yes;
    closeDrawer(); if (s.roll) openAttackRoll(s.atk, s.full, yes); else doAction(s.key, yes); return;
  }
  const cp = e.target.closest('[data-cpick]');
  if (cp && drawerState?.type === 'conds') {
    const c = char(), k = cp.dataset.cpick;
    if (c.conditions[k]) { delete c.conditions[k]; delete c.condRounds[k]; closeDrawer(); touched(); render(); toast(`${R.CONDITIONS[k].name} removed.`); return; }
    if (c.combat.on) { drawerState = { type: 'cdur', k }; renderDrawer(); return; }
    c.conditions[k] = true; closeDrawer(); touched(); render(); toast(`You’re ${R.CONDITIONS[k].name.toLowerCase()}.`); return;
  }
  const cs = e.target.closest('[data-cast]');
  if (cs && drawerState?.type === 'cast') {
    const k = char().casters.find((x) => x.id === cs.dataset.k);
    // A spontaneous caster with metamagic feats gets a step to add them (0.81).
    if (!cs.dataset.go && k?.style !== 'prepared' && Number(cs.dataset.l) > 0 && R.metamagicFeats(char()).length) {
      drawerState.pick = { k: cs.dataset.k, id: cs.dataset.id, mm: [], hi: '' }; renderDrawer(); return;
    }
    castFromDrawer(cs.dataset); return;
  }
  const cmm = e.target.closest('[data-cmm]');
  if (cmm && drawerState?.pick) { const pk = drawerState.pick, f = cmm.dataset.cmm; pk.mm = pk.mm.includes(f) ? pk.mm.filter((x) => x !== f) : [...pk.mm, f]; renderDrawer(); return; }
  const chi = e.target.closest('[data-chi]');
  if (chi && drawerState?.pick) { drawerState.pick.hi = Number(chi.dataset.chi); renderDrawer(); return; }
  if (e.target.closest('[data-cback]') && drawerState?.pick) { delete drawerState.pick; renderDrawer(); return; }
  const co = e.target.closest('[data-conc-open]');
  if (co && drawerState?.type === 'cast') { openConc(co.dataset.concOpen, 1); return; }
  const du = e.target.closest('[data-dur]');
  if (du && drawerState?.type === 'dur') {
    const c = char(), b = c.buffs.find((x) => x.id === drawerState.buffId), dur = R.buffDuration(b);
    const cl = drawerState.cl ?? (b.cl || defaultCl(c));
    if (dur.perLevel) b.cl = R.num(cl);
    const tk = drawerState.took;
    closeDrawer();
    Promise.resolve(activateBuff(c, b, du.dataset.dur === 'start' ? R.durationRounds(dur, cl) : '')).then(() => {   // the buff is part of the action taken
      const e = tk && c.combat.took?.find((x) => x.id === tk.id);
      if (e) { e.undo = R.actionChanges(tk.st, c); save(); }
    });
    return;
  }
  const cd = e.target.closest('[data-cdur]');
  if (cd && drawerState?.type === 'cdur') {
    const c = char(), k = drawerState.k, n = cd.dataset.cdur === 'custom' ? R.num($('#cdur-n').value) : R.num(cd.dataset.cdur);
    c.conditions[k] = true;
    if (n > 0) c.condRounds[k] = n; else delete c.condRounds[k];
    closeDrawer(); touched(); render(); return;
  }
  const b = e.target.closest('[data-hp]');
  if (!b) return;
  const hp = char().hp;
  const amt = Math.max(0, Math.floor(R.num($('#hp-amt')?.value)));
  const act = b.dataset.hp;
  if (act !== 'full' && !amt) { $('#hp-amt')?.focus(); return; }
  if (act === 'damage') {
    const fromTemp = Math.min(R.num(hp.temp), amt);
    hp.temp = R.num(hp.temp) - fromTemp;
    hp.damage = R.num(hp.damage) + amt - fromTemp;
  } else if (act === 'heal') {
    hp.damage = Math.max(0, R.num(hp.damage) - amt);
    hp.nonlethal = Math.max(0, R.num(hp.nonlethal) - amt);
  } else if (act === 'nonlethal') hp.nonlethal = R.num(hp.nonlethal) + amt;
  else if (act === 'temp') hp.temp = amt;
  else if (act === 'full') { hp.damage = 0; hp.nonlethal = 0; }
  touched(); render();
  const input = $('#hp-amt'); if (input) input.value = '';
});

// ---------- Events ----------
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) goTab(b.dataset.tab);
});
$('#top').addEventListener('click', (e) => {
  if (e.target.closest('[data-act="undo"]')) runUndo();
  else if (e.target.closest('[data-act="hp"]')) openDrawer({ type: 'hp' });
  else if (e.target.closest('[data-act="menu"]')) goTab(store.settings.tab === 'menu' ? 'sheet' : 'menu');
  else if (e.target.closest('[data-act="settings"]')) {
    if (ui.upd !== 'ready') ui.upd = '';   // Check for updates starts fresh each time the settings open
    goTab(store.settings.tab === 'settings' ? 'sheet' : 'settings');
  }
  else if (e.target.closest('[data-act="pet-flip"]')) flipPet();
});

function readInput(el) {
  const k = el.dataset.kind;
  if (k === 'bool') return el.checked;
  if (k === 'text') return el.value;
  if (k === 'optnum') return el.value === '' ? '' : Number(el.value);
  return el.value === '' ? '' : Number(el.value);
}
// Hide the tab bar while the on-screen keyboard is up (see body.typing in style.css).
const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea';
document.addEventListener('focusin', (e) => { if (e.target.matches?.(TYPING)) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => setTimeout(() => {
  if (!document.activeElement?.matches?.(TYPING)) document.body.classList.remove('typing');
}, 0));
// Android's back button closes the keyboard without leaving the box: treat a big viewport growth as "done typing".
if (window.visualViewport) {
  let vh = visualViewport.height;
  visualViewport.addEventListener('resize', () => {
    if (visualViewport.height > vh + 120 && document.body.classList.contains('typing')) document.activeElement?.blur();
    vh = visualViewport.height;
  });
}
const view = $('#view');
view.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'bug-text') { ui.bugText = el.value; const pre = $('.report-preview'); if (pre) pre.textContent = bugReport(); return; }
  if (el.id === 'prof-names') {
    const c = char(), P = R.weaponProfs(c);
    c.weaponProf = { auto: false, groups: P.groups, names: el.value }; touched(); return;
  }
  if (!el.dataset.path || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  setPath(char(), el.dataset.path, readInput(el));
  if (el.dataset.path === 'crest' || el.dataset.path === 'name') {   // keep the crest preview in step while typing
    const box = $('.crest-edit .crest-letters'); if (box) box.textContent = crestLetters(char());
  }
  const gn = el.dataset.path.match(/^gear\.#(\w+)\.name$/);
  if (gn) {
    const g = char().gear.find((x) => x.id === gn[1]);
    if (g?.fitsAuto) {
      g.fits = R.guessFits(g);
      document.querySelectorAll(`[data-act="gear-fit"][data-id="${g.id}"]`).forEach((ch) => { ch.setAttribute('aria-pressed', g.fits.includes(ch.dataset.tag)); });
    }
  }
  touched(); refreshOutputs();
});
// A picture for the crest: cropped to a square and shrunk to 192 px so it stays small in storage.
function readPortrait(file) {
  const c = char(), url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const n = 192, side = Math.min(img.width, img.height), cv = document.createElement('canvas');
    cv.width = cv.height = n;
    cv.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, n, n);
    URL.revokeObjectURL(url);
    c.portrait = cv.toDataURL('image/jpeg', 0.82); touched(); render();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('That file couldn’t be read as a picture.'); };
  img.src = url;
}
view.addEventListener('change', (e) => {
  if (partyChange(e.target)) return;
  if (e.target.id === 'portrait-in') { if (e.target.files?.[0]) readPortrait(e.target.files[0]); return; }
  const el = e.target;
  if (el.id === 'import-file') { importFile(el.files[0]); el.value = ''; return; }
  if (el.id === 'bug-char') { ui.bugChar = el.checked; const pre = $('.report-preview'); if (pre) pre.textContent = bugReport(); return; }
  if (el.dataset.adv) {   // which class a prestige class's spellcasting advances
    const cl = char().classes.find((x) => x.id === el.dataset.adv);
    if (cl) { cl.adv = Array.isArray(cl.adv) ? cl.adv : []; cl.adv[+el.dataset.i] = el.value; touched(); render(); }
    return;
  }
  if (el.dataset.featSlot) {
    const f = char().feats.find((x) => x.id === el.dataset.featSlot);
    if (f) { f.slot = el.value; touched(); render(); toast(`${f.name || 'Feat'} moved to ${slotName(el.value)}.`); }
    return;
  }
  if (el.dataset.path?.startsWith('pet.')) { setPath(char(), el.dataset.path, readInput(el)); touched(); render(); return; }   // level, increases: redraw
  // A deity typed in or an alignment picked: redraw its card (domains, weapon, the one-step check).
  if (el.dataset.path === 'deity' || el.dataset.path === 'alignment') { setPath(char(), el.dataset.path, readInput(el)); touched(); render(); return; }
  if (!el.dataset.path || !(el.tagName === 'SELECT' || el.type === 'checkbox')) return;
  const path = el.dataset.path;
  setPath(char(), path, readInput(el));
  if (/^traits\.#\w+\.pick$/.test(path)) R.syncTraits(char());   // a trait's chosen option may bring a switch
  const m = path.match(/^classes\.#(\w+)\.preset$/);
  if (m) { // a new preset replaces the class's numbers but keeps its level
    const cl = char().classes.find((x) => x.id === m[1]);
    Object.assign(cl, { ...R.newClass(cl.preset), id: cl.id, level: cl.level });
  }
  const k = path.match(/^casters\.#(\w+)\.classId$/);
  if (k) { // a newly picked class brings its casting ability and style
    const cst = char().casters.find((x) => x.id === k[1]);
    const fresh = R.newCaster(char(), cst.classId);
    Object.assign(cst, { name: fresh.name, ability: fresh.ability, style: fresh.style });
  }
  const gk = path.match(/^gear\.#(\w+)\.kind$/);
  if (gk) { const g = char().gear.find((x) => x.id === gk[1]); if (g.fitsAuto) g.fits = R.guessFits(g); }
  const w = path.match(/^attacks\.#(\w+)\.kind$/);
  if (w) { // sensible defaults when switching melee/ranged
    const a = char().attacks.find((x) => x.id === w[1]);
    a.ability = a.kind === 'ranged' ? 'dex' : 'str';
    a.dmgAbility = a.kind === 'ranged' ? 'none' : 'str';
  }
  touched(); render();
});
view.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d.dataset && d.dataset.sec) { store.settings.open[d.dataset.sec] = d.open; save(); }
  if (d.dataset && d.dataset.fcOpen) ui.fcOpen = d.open ? d.dataset.fcOpen : ui.fcOpen === d.dataset.fcOpen ? null : ui.fcOpen;
  if (d.dataset && d.dataset.reqOpen) ui.reqOpen = d.open ? d.dataset.reqOpen : ui.reqOpen === d.dataset.reqOpen ? null : ui.reqOpen;
  if (d.dataset && d.dataset.classFeats) ui.classOpen = d.open ? d.dataset.classFeats : ui.classOpen === d.dataset.classFeats ? null : ui.classOpen;
}, true);

view.addEventListener('click', (e) => {
  const show = e.target.closest('[data-show]');
  if (show) {
    const k = show.dataset.show, atk = diceMode() !== 'off' && k.match(/^attacks\.#([\w-]+)\.hit$/);
    if (atk) { rollAttackFromSheet(atk[1]); return; }
    if (rollable(k)) openRoll(k); else openDrawer({ type: 'stat', key: k });
    return;
  }
  const go = e.target.closest('[data-tab-go]');
  if (go) { if (drawerState) closeDrawer(); goTab(go.dataset.tabGo, go.dataset.open); return; }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const c = char();
  const act = b.dataset.act;
  if (act.startsWith('party-') || act.startsWith('gm-')) { partyAct(act, b); return; }
  switch (act) {
    case 'hp': openDrawer({ type: 'hp' }); return;
    case 'skill-filter': ui.skillFilter = b.dataset.f; render(); return;
    case 'skill-group': store.settings.skillGroup = !store.settings.skillGroup; save(); render(); return;
    case 'dice-mode': store.settings.dice = b.dataset.v; save(); render(); return;
    case 'next-roll': { const ids = b.dataset.id.split(','), all = ids.every((id) => ui.nextRoll.has(id)); for (const id of ids) if (all) ui.nextRoll.delete(id); else ui.nextRoll.add(id); render(); return; }
    case 'rolls-open': openDrawer({ type: 'rolls' }); return;
    case 'roll-copy': copyRoll(b.dataset.id); return;
    case 'skill-layout': store.settings.skillLayout = b.dataset.v; save(); render(); return;
    case 'skill-edit': ui.skillEdit = !ui.skillEdit; render(); return;
    case 'rank': {
      const s = c.skills.find((x) => x.id === b.dataset.id);
      s.ranks = Math.max(0, R.num(s.ranks) + Number(b.dataset.d));
      touched(); refreshOutputs(); return;
    }
    case 'skill-add': {
      const idx = c.skills.map((x) => x.key).lastIndexOf(b.dataset.key);
      c.skills.splice(idx + 1, 0, { id: R.uid(), key: b.dataset.key, sub: '', ranks: 0, cs: false, misc: 0 });
      break;
    }
    case 'skill-remove': c.skills = c.skills.filter((x) => x.id !== b.dataset.id); break;
    case 'class-add': c.classes.push(R.newClass('fighter')); break;
    case 'class-use-list': {
      const cl = c.classes.find((x) => x.id === b.dataset.id), k = listClassFor(cl);
      if (!k) return;
      Object.assign(cl, { ...R.newClass(k), id: cl.id, level: cl.level });
      for (const cst of c.casters) if (cst.classId === cl.id) cst.name = cst.name || cl.name;
      toast(`${cl.name} now comes from the class list.`);
      break;
    }
    case 'class-remove': c.classes = c.classes.filter((x) => x.id !== b.dataset.id); break;
    case 'attack-add':
      c.attacks.push(R.newAttack());
      break;
    case 'attack-remove': { const w = c.attacks.find((x) => x.id === b.dataset.id); removeWithUndo(c.attacks, w, w.name || 'the weapon'); return; }
    case 'switch': store.activeId = b.dataset.id; store.settings.pet = ''; recalc(); save(); goTab('sheet'); return;
    case 'char-new': { const n = freshHero(); store.characters.push(n); startWizard(n); return; }
    case 'char-edit': {   // the box's character (0.89): open it on its Build page
      store.activeId = b.dataset.id; store.settings.pet = ''; recalc(); goTab('build'); return;
    }
    case 'build-done': goTab('sheet'); return;
    case 'wiz-next': wizardTo(store.settings.wizard.step + 1); return;
    case 'wiz-back': wizardTo(store.settings.wizard.step - 1); return;
    case 'wiz-go': wizardTo(Number(b.dataset.i)); return;
    case 'wiz-later': goTab('sheet'); toast('Saved. Continue from the Sheet or the menu whenever you like.'); return;
    case 'wiz-resume': { const w = wizChar(); if (w) { store.activeId = w.id; store.settings.pet = ''; recalc(); goTab('create'); } return; }
    case 'wiz-stop': delete store.settings.wizard; save(); render(); return;
    case 'wiz-finish': { const n = char().name || 'Your hero'; delete store.settings.wizard; goTab('sheet'); toast(`${n} is ready. Edit them any time from the menu.`); return; }
    case 'sample-add': addSample(b.dataset.key); return;
    case 'comp-open': openPicker(b.dataset.list, 'comp'); return;
    case 'hb-new': homebrewEdit(b.dataset.list, null); return;
    case 'hb-export': sendFile(HB.fileData(store.homebrew), 'homebrew', false); return;
    case 'pet-flip': flipPet(b.dataset.id); return;
    case 'evo-remove': {
      const m = master(), b4 = JSON.parse(JSON.stringify(m)), x = (c.pet?.evo || []).find((y) => y.id === b.dataset.id);
      if (!x) return;
      c.pet.evo = c.pet.evo.filter((y) => y !== x); touched(); render();
      toast(`${x.n} removed.`, 'Undo', () => restoreMaster(b4)); return;
    }
    case 'pet-remove': {
      const m = master(), b4 = JSON.parse(JSON.stringify(m)), p = (m.pets || []).find((x) => x.id === b.dataset.id);
      R.removePet(m, b.dataset.id); touched(); render();
      toast(`${p?.name || 'Companion'} removed.`, 'Undo', () => restoreMaster(b4)); return;
    }
    case 'bug-send': sendBugReport('send'); return;
    case 'bug-copy': sendBugReport('copy'); return;
    case 'bug-clear': Report.clearErrors(localStorage); render(); toast('Error log cleared.'); return;
    case 'books-open': openDrawer({ type: 'books', id: b.dataset.id }); return;
    case 'char-dup': {   // the row's character (0.88.4); the copy joins the list, and the open character stays open
      const t = rowChar(b), copy = R.normalize(JSON.parse(JSON.stringify(t)));
      copy.id = R.uid(); copy.name = (t.name || 'Hero') + ' (copy)'; copy.updated = Date.now();
      store.characters.push(copy); save(); render(); toast(`Made ${copy.name}.`); return;
    }
    case 'char-del': {
      const c = rowChar(b);
      ask({ title: `Delete ${c.name || 'this character'}?`, body: 'This removes the character from this phone. It can\u2019t be undone unless you have a backup file.',
        buttons: [{ label: 'Delete', value: true, cls: 'alt' }, { label: 'Keep', value: false, cls: 'primary' }] })
        .then((yes) => { if (yes) deleteCharacter(c); });
      return;
    }
    case 'export-one': { const t = rowChar(b); exportJson([t], (t.name || 'character').replace(/[^\w-]+/g, '_')); return; }
    case 'news-seen': store.settings.seenVersion = APP_VERSION; save(); render(); return;
    case 'export-all': exportJson(store.characters, 'all-characters', HB.countOf(store.homebrew) ? { homebrew: store.homebrew } : {}); return;
    case 'import': $('#import-file').click(); return;
    case 'share': openShare(b.dataset.id ? rowChar(b) : char()); return;
    case 'theme': store.settings.theme = b.dataset.theme; applyTheme(); save(); render(); return;
    case 'check-update': checkUpdate(); return;
    case 'apply-update': applyUpdate(); return;
    case 'motion': store.settings.motion = b.dataset.on === 'true'; save(); render(); return;
    case 'welcome-new': store.settings.welcomed = true; startWizard(char()); return;
    case 'welcome-restore': store.settings.welcomed = true; save(); goTab('menu'); return;
    case 'welcome-show': store.settings.welcomed = false; save(); render(); $('#view').scrollTop = 0; return;
    case 'welcome-sample': {
      const bl = store.settings.blank, only = store.characters.length === 1 && store.characters[0];
      if (bl && only && only.id === bl.id && only.updated === bl.at) store.characters = [];   // the untouched blank hero
      store.settings.welcomed = true; delete store.settings.blank; save();
      addSample(b.dataset.key); return;
    }
    case 'font': store.settings.font = b.dataset.v; applyFont(); save(); render(); return;
    case 'headings': store.settings.headings = b.dataset.v; save(); render(); return;
    case 'top-mark': store.settings.topMark = b.dataset.v; save(); render(); return;
    case 'banner': store.settings.banner = b.dataset.v; save(); render(); return;
    case 'class-colours': store.settings.classColours = b.dataset.on === 'true'; save(); render(); return;
    case 'portrait-off': { const c = char(); delete c.portrait; touched(); render(); return; }
    case 'haptics': store.settings.haptics = b.dataset.on === 'true'; save(); render(); return;
    case 'text-size': store.settings.textSize = b.dataset.size; applyTextSize(); save(); render(); return;
    case 'wake': store.settings.wake = !store.settings.wake; save(); render(); applyWake();
      toast(store.settings.wake ? 'The screen stays on while Hero Ledger is open.' : 'Your phone locks as usual.'); return;
    case 'dim-after': store.settings.dimAfter = Number(b.dataset.min); save(); render(); nudge(); return;
    case 'level-up': openDrawer({ type: 'levelup' }); return;
    case 'rest': {
      const before = JSON.parse(JSON.stringify(c));
      const said = R.rest(c);
      touched(); render();
      toast(said.length ? `Rested: ${said.join(', ')}.` : 'Rested. Nothing needed refilling.', 'Undo', () => {
        store.characters[store.characters.findIndex((x) => x.id === before.id)] = before; touched(); render();
      });
      return;
    }
    case 'xp-add': {
      const amt = Math.round(Number($('#xp-amt').value));
      if (!amt) { $('#xp-amt').focus(); return; }
      const was = R.num(c.xp), lvlBefore = R.xpInfo(was, c.xpTrack, D.level).earned;
      c.xp = Math.max(0, was + amt); touched(); render();
      const now = R.xpInfo(c.xp, c.xpTrack, D.level).earned;
      toast(now > lvlBefore && now > D.level ? `+${amt} XP. That's enough for level ${now}!` : `+${amt} XP.`, 'Undo', () => { c.xp = was; touched(); render(); });
      return;
    }
    case 'trk-lib': ui.trkLib = !ui.trkLib; render(); return;
    case 'trk-edit': ui.trkEdit = ui.trkEdit === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'trk-add': { c.trackers.push(R.newTracker(c, b.dataset.key)); ui.trkLib = false; break; }
    case 'trk-custom': { const t = R.newTracker(c); c.trackers.push(t); ui.trkEdit = t.id; ui.trkLib = false; break; }
    case 'trk-del': {
      const t = c.trackers.find((x) => x.id === b.dataset.id); ui.trkEdit = null;
      // A counter made from the rules text stays gone once deleted (Undo brings it back).
      if (t?.fromRule) c.usesOff = [...new Set([...(c.usesOff || []), t.fromRule])];
      removeWithUndo(c.trackers, t, t.name || 'the counter', t?.fromRule ? () => { c.usesOff = (c.usesOff || []).filter((k) => k !== t.fromRule); } : undefined); return;
    }
    case 'uses-back': { c.usesOff = []; break; }
    case 'trk': {
      const t = c.trackers.find((x) => x.id === b.dataset.id);
      const was = R.num(t.used);
      t.used = Math.max(0, Math.min(R.trackerMax(t, c), R.num(t.used) + Number(b.dataset.d)));
      if (t.used > was) { touched(); render(); trackerRoll(t); return; }
      break;
    }
    case 'cst-add': { const k = R.newCaster(c, b.dataset.cls); c.casters.push(k); ui.cstEdit = k.id; break; }
    case 'cst-edit': ui.cstEdit = ui.cstEdit === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'cst-del': { const k = c.casters.find((x) => x.id === b.dataset.id); ui.cstEdit = null; removeWithUndo(c.casters, k, `the ${k.name || 'spell'} list`); return; }
    case 'spell-add': {
      const k = c.casters.find((x) => x.id === b.dataset.k);
      k.spells.push(R.newSpell(Number($(`#spell-lvl-${k.id}`).value)));
      touched(); render();
      [...document.querySelectorAll(`input[data-path^="casters.#${k.id}.spells."][data-path$=".name"]`)].find((el) => el.value === '')?.focus();
      return;
    }
    case 'spell-mm': {
      const sp = c.casters.find((x) => x.id === b.dataset.k)?.spells.find((x) => x.id === b.dataset.id), f = b.dataset.f;
      if (!sp) return;
      sp.mm = (sp.mm || []).includes(f) ? sp.mm.filter((x) => x !== f) : [...(sp.mm || []), f]; break;
    }
    case 'spell-del': { const k = c.casters.find((x) => x.id === b.dataset.k); k.spells = k.spells.filter((x) => x.id !== b.dataset.id); break; }
    case 'spell-cast': {
      const sp = c.casters.find((x) => x.id === b.dataset.k).spells.find((x) => x.id === b.dataset.id);
      sp.cast = R.num(sp.cast) + 1; touched(); render();
      toast(`Cast ${sp.name || 'spell'}.`, 'Undo', () => { sp.cast = Math.max(0, R.num(sp.cast) - 1); touched(); render(); });
      if (diceMode() !== 'off' && spellR(sp)) openSpellRoll(b.dataset.k, sp.id, { cast: true });
      return;
    }
    case 'spell-roll': openSpellRoll(b.dataset.k, b.dataset.id); return;
    case 'conc': openConc(b.dataset.k, Number(b.dataset.l) || 0); return;
    case 'slot': {
      const k = c.casters.find((x) => x.id === b.dataset.k), L = Number(b.dataset.l);
      const max = R.casterStats(k, c, D).levels[L].perDay;
      k.used[L] = Math.max(0, Math.min(max, R.num(k.used[L]) + Number(b.dataset.d))); break;
    }
    case 'slot-open': openDrawer({ type: 'slot', slot: b.dataset.slot }); return;
    case 'gear-sort': store.settings.gearSort = b.dataset.sort; save(); render(); return;
    case 'gear-fit': {
      const g = c.gear.find((x) => x.id === b.dataset.id), k = b.dataset.tag;
      g.fits = g.fits.includes(k) ? g.fits.filter((x) => x !== k) : R.TAGS.map(([t]) => t).filter((t) => t === k || g.fits.includes(t));
      g.fitsAuto = false; break;
    }
    case 'gear-edit': ui.gearEdit = ui.gearEdit === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'gear-custom': { const g = R.newGear(); c.gear.push(g); ui.gearEdit = g.id; break; }
    case 'gear-del': {
      const g = c.gear.find((x) => x.id === b.dataset.id);
      const linked = c.attacks.filter((w) => w.ammoId === g.id);
      linked.forEach((w) => { w.ammoId = ''; }); ui.gearEdit = null;
      removeWithUndo(c.gear, g, g.name || 'the item', () => linked.forEach((w) => { w.ammoId = g.id; }));
      return;
    }
    case 'gear-wear': {
      const g = c.gear.find((x) => x.id === b.dataset.id);
      putInSlot(g, R.defaultSlot(g)); return;
    }
    case 'gear-qty': { const g = c.gear.find((x) => x.id === b.dataset.id); g.qty = Math.max(0, R.num(g.qty) + Number(b.dataset.d)); break; }
    case 'item-use': {
      const g = c.gear.find((x) => x.id === b.dataset.id);
      g.qty = Math.max(0, R.num(g.qty) - 1); touched(); render(); openItemRoll(g.name);
      toast(`${g.name}: ${g.qty} left.`, 'Undo', () => { g.qty = R.num(g.qty) + 1; touched(); render(); });
      return;
    }
    case 'ammo-use': {
      const g = c.gear.find((x) => x.id === b.dataset.id);
      g.qty = Math.max(0, R.num(g.qty) - 1); touched(); render();
      toast(`${g.name}: ${g.qty} left.`, 'Undo', () => { g.qty = R.num(g.qty) + 1; touched(); render(); });
      return;
    }
    case 'coin-gain': case 'coin-spend': {
      const amt = Number($('#coin-amt').value), coin = $('#coin-type').value;
      if (!(amt > 0)) { $('#coin-amt').focus(); return; }
      const before = { ...c.money };
      if (act === 'coin-gain') c.money = R.gainCoins(c.money, coin, amt);
      else {
        const m = R.spendCoins(c.money, coin, amt);
        if (!m) { toast(`Not enough: you have ${D.worth} gp in all.`); return; }
        c.money = m;
      }
      touched(); render();
      toast(`${act === 'coin-gain' ? 'Gained' : 'Spent'} ${amt} ${coin}.`, 'Undo', () => { c.money = before; touched(); render(); });
      return;
    }
    case 'fx-toggle': {
      const bs = b.dataset.id.split(',').map((id) => c.buffs.find((y) => y.id === id)).filter(Boolean);
      if (bs.length === 1) { toggleBuff(c, bs[0]); return; }
      const on = !bs.every((y) => y.active);   // a shared line: all on, or all off
      for (const y of bs) { y.active = on; y.rounds = ''; }
      touched(); render(); return;
    }
    case 'combat-start': combatAct('combat-start'); return;
    case 'act-do': doAction(b.dataset.key); return;
    case 'act-undo': { const e = R.undoTaken(c, b.dataset.id); if (e) { touched(); render(); toast(`${e.name}: undone. The action is yours again.`); } return; }
    case 'pick-open': openPicker(b.dataset.list, b.dataset.then, b.dataset.slot); return;
    case 'feat-note': ui.featNote = b.dataset.id; render(); $(`[data-path="feats.#${b.dataset.id}.notes"]`)?.focus(); return;
    case 'feat-add': { const f = R.addFeat(c, { name: '' }); touched(); ui.featOpen = f.id; render(); $(`[data-path="feats.#${f.id}.name"]`)?.focus(); return; }
    case 'feat-layout': store.settings.featLayout = b.dataset.v; save(); render(); return;
    case 'choice-tap': {
      if (b.dataset.id) { ui.choiceOpen = ui.choiceOpen === b.dataset.id ? null : b.dataset.id; render(); return; }
      openPicker('choices', 'choice', '', { choiceSlot: b.dataset.slot }); return;
    }
    case 'choice-change': { const x = pickAt(c, b.dataset.id); if (x) openPicker('choices', 'choice', '', { choiceSlot: x.p.slot, replace: b.dataset.id }); return; }
    case 'choice-del': {
      const x = pickAt(c, b.dataset.id); if (!x) return;
      const before = JSON.parse(JSON.stringify(c));
      x.cl.picks.splice(x.i, 1); ui.choiceOpen = null; touched(); render();
      toast(`Removed ${x.p.n}.`, 'Undo', () => restoreChar(before)); return;
    }
    case 'slot-tap':
      if (b.dataset.id) { ui.featOpen = ui.featOpen === b.dataset.id ? null : b.dataset.id; render(); return; }
      openPicker('feats', 'build', '', { featSlot: b.dataset.slot }); return;
    case 'slot-change': { const f = c.feats.find((x) => x.id === b.dataset.id); if (f) openPicker('feats', 'build', '', { featSlot: f.slot, replace: f.id }); return; }
    case 'feat-extra': openPicker('feats', 'build', '', { featSlot: 'extra' }); return;
    case 'trait-note': ui.traitNote = b.dataset.id; render(); $(`[data-path="traits.#${b.dataset.id}.notes"]`)?.focus(); return;
    case 'trait-add': { const t = R.addTrait(c, { n: '' }); touched(); render(); $(`[data-path="traits.#${t.id}.n"]`)?.focus(); return; }
    case 'trait-remove': {
      const before = JSON.parse(JSON.stringify(c)), t = c.traits.find((x) => x.id === b.dataset.id);
      R.removeTrait(c, b.dataset.id); touched(); render(); toast(`Removed ${t?.n || 'the trait'}.`, 'Undo', () => restoreChar(before)); return;
    }
    case 'feat-remove': {
      const before = JSON.parse(JSON.stringify(c)), f = R.removeFeat(c, b.dataset.id);
      touched(); render(); toast(`Removed ${f.name || 'the feat'}.`, 'Undo', () => restoreChar(before)); return;
    }
    case 'prof-group': {
      const P = R.weaponProfs(c), g = b.dataset.g;
      c.weaponProf = { auto: false, groups: P.groups.includes(g) ? P.groups.filter((x) => x !== g) : [...P.groups, g], names: P.names }; break;
    }
    case 'prof-reset': c.weaponProf = { auto: true, groups: [], names: '' }; break;
    case 'act-edit': ui.actEdit = ui.actEdit === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'act-edit-list': ui.actList = !ui.actList; render(); return;
    case 'act-hide': hideAction(b.dataset.key); return;
    case 'act-unhide': c.hiddenActions = c.hiddenActions.filter((k) => k !== b.dataset.key); break;
    case 'act-add': { const a = R.newAction(); c.actions.push(a); ui.actEdit = a.id; break; }
    case 'act-del': { const a = c.actions.find((x) => x.id === b.dataset.id); ui.actEdit = null; removeWithUndo(c.actions, a, a.name || 'the action'); return; }
    case 'fx-edit': ui.fxEdit = ui.fxEdit === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'fx-del': { const x = c.buffs.find((y) => y.id === b.dataset.id); ui.fxEdit = null; removeWithUndo(c.buffs, x, x.name || 'the effect'); return; }
    case 'gear-fx-list': { const g = c.gear.find((y) => y.id === b.dataset.id); g.effects = listMatch(g).fx.map((x) => ({ ...x })); break; }
    case 'gear-fx-add': c.gear.find((y) => y.id === b.dataset.id).effects.push({ target: 'ac', type: 'deflection', value: 1 }); break;
    case 'gear-curse-on': c.gear.find((y) => y.id === b.dataset.id).curse = { looks: '', s: '' }; break;
    case 'gear-curse-off': {   // the curse ends: its penalties go, and it becomes ordinary gear you can take off
      const g = c.gear.find((y) => y.id === b.dataset.id), before = JSON.parse(JSON.stringify(c));
      g.notes = [g.notes, 'curse lifted'].filter(Boolean).join('; ');
      g.effects = (g.effects || []).filter((x) => R.num(x.value) > 0); delete g.curse;
      touched(); render(); toast(`The curse on ${g.name} is lifted.`, 'Undo', () => restoreChar(before)); return;
    }
    case 'prop-add': openPicker('arms', 'prop', '', { kind: b.dataset.kind, id: b.dataset.id }); return;
    case 'prop-del': {
      const x = (b.dataset.kind === 'attack' ? c.attacks : c.gear).find((y) => y.id === b.dataset.id);
      x.props.splice(Number(b.dataset.i), 1); break;
    }
    case 'race-pick': openPicker('races', 'race'); return;
    case 'arch-pick': openPicker('archetypes', 'arch', '', { cls: b.dataset.id }); return;
    case 'arch-out': {
      const cl = c.classes.find((x) => x.id === b.dataset.id), a = cl?.arch.find((x) => x.k === b.dataset.k);
      if (!a) return;
      const before = JSON.parse(JSON.stringify(c));
      cl.arch = cl.arch.filter((x) => x !== a); touched(); render();
      toast(`${a.n} taken off ${cl.name}.`, 'Undo', () => restoreChar(before));
      return;
    }
    case 'alt-pick': openPicker('racealt', 'alt', '', b.dataset.trait ? { trait: b.dataset.trait, name: b.dataset.name } : null); return;
    case 'alt-out': {
      const before = JSON.parse(JSON.stringify(c)), t = c.raceInfo.traits.find((x) => R.traitKey(x.n) === b.dataset.id);
      R.swapTrait(c, t, false); touched(); render(); toast(`${t.n} swapped back out.`, 'Undo', () => restoreChar(before)); return;
    }
    case 'race-clear': {
      const before = JSON.parse(JSON.stringify(c));
      R.setRace(c, null); touched(); render();
      toast('Race taken off the list. Its adjustments and traits no longer count; the name stays.', 'Undo', () => restoreChar(before)); return;
    }
    case 'spell-pick': openPicker('spells', 'spell', '', { kind: 'caster', id: b.dataset.k }); return;
    case 'spell-open': ui.spellOpen = ui.spellOpen === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'gear-fx-del': c.gear.find((y) => y.id === b.dataset.id).effects.splice(Number(b.dataset.i), 1); break;
    case 'fx-line-add': c.buffs.find((y) => y.id === b.dataset.id).effects.push({ target: 'attack', type: 'untyped', value: 1 }); break;
    case 'fx-line-del': c.buffs.find((y) => y.id === b.dataset.id).effects.splice(Number(b.dataset.i), 1); break;
    case 'fx-library': ui.library = !ui.library; render(); return;
    case 'fx-more': ui.fxMore = !ui.fxMore; render(); return;
    case 'ally-all': ui.allyAll = !ui.allyAll; render(); return;
    case 'conds-open': openDrawer({ type: 'conds' }); return;
    case 'fx-add': {
      const x = R.buffFromPreset(b.dataset.key);
      x.active = false; x.trackerId = R.presetTracker(c, b.dataset.key)?.id || '';
      c.buffs.push(x); ui.library = false; touched(); render(); toggleBuff(c, x); return;
    }
    case 'fx-custom': { const x = R.buffFromPreset('custom'); c.buffs.push(x); ui.fxEdit = x.id; ui.library = false; break; }
    case 'cond': {
      c.conditions = c.conditions || {};
      const k = b.dataset.k;
      if (c.conditions[k]) { delete c.conditions[k]; delete c.condRounds[k]; break; }
      if (c.combat.on) { openDrawer({ type: 'cdur', k }); return; }
      c.conditions[k] = true; break;
    }
    case 'fx-clear': {
      const before = JSON.parse(JSON.stringify(c));
      c.conditions = {}; c.condRounds = {}; c.buffs.forEach((y) => { y.active = false; y.rounds = ''; });
      touched(); render();
      toast('Everything switched off.', 'Undo', () => restoreChar(before));
      return;
    }
    default: return;
  }
  touched(); render();
});
$('#drawer').addEventListener('click', (e) => { if (e.target.closest('[data-act="close"]')) closeDrawer(); });

// ---------- Backup ----------
async function exportJson(chars, base, extra = {}) {
  await sendFile({ app: 'hero-ledger', schema: 1, exported: new Date().toISOString(), characters: chars, ...extra }, base, true);
}
// Share a JSON file (or download it where sharing files isn't offered). A backup also notes the date.
async function sendFile(data, base, backup) {
  const date = new Date().toISOString().slice(0, 10);
  const file = new File([JSON.stringify(data, null, 2)], `${base}-${date}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], title: file.name }); if (backup) backedUp(); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  if (backup) backedUp();
  toast(`Saved ${file.name}`);
}
function backedUp() { store.settings.lastBackup = Date.now(); saveNow(); render(); }
async function importFile(f) {
  if (!f) return;
  let data;
  try { data = JSON.parse(await f.text()); } catch { toast('That file isn’t a readable backup.'); return; }
  const list = Array.isArray(data?.characters) ? data.characters : data?.abilities ? [data] : null;
  const hbIn = data && typeof data.homebrew === 'object' ? HB.cleanAll(data.homebrew) : null;
  if ((!list || !list.length) && !HB.countOf(hbIn)) { toast('No characters or homebrew found in that file.'); return; }
  let note = '';
  if (HB.countOf(hbIn)) {
    const r = HB.merge(store.homebrew, hbIn);
    store.homebrew = r.hb;
    for (const k of Object.keys(HB.HB_LISTS)) homebrewRefresh(k);
    saveNow();
    note = `Homebrew: ${r.added} added${r.replaced ? `, ${r.replaced} updated` : ''}.`;
  }
  if (list && list.length) importCharacters(list, note); else { render(); toast(note); }
}
async function importCharacters(list, note = '') {
  let added = 0, replaced = 0, firstId = null;
  for (const raw of list) {
    const c = R.normalize(raw);
    const i = store.characters.findIndex((x) => x.id === c.id);
    if (i >= 0) {
      const replace = await ask({ title: `${c.name || 'This character'} is already here`, body: 'Replace the copy on this phone with the new one, or keep both?',
        buttons: [{ label: 'Replace', value: true, cls: 'primary' }, { label: 'Keep both', value: false }] });
      if (replace) {
        store.characters[i] = c; replaced++; firstId ??= c.id; continue;
      }
      c.id = R.uid(); c.name += ' (imported)';
    }
    store.characters.push(c); added++; firstId ??= c.id;
  }
  store.activeId = firstId;
  recalc(); saveNow(); render();
  toast((added + replaced === 1 ? `${store.characters.find((x) => x.id === firstId).name || 'The character'} is ${replaced ? 'updated' : 'added'}.` : `Imported: ${added} added, ${replaced} replaced.`) + (note ? ' ' + note : ''));
}

function slotClick(e) {
  const c = char(), k = drawerState.slot, el = (a) => e.target.closest(`[${a}]`);
  let b;
  if ((b = el('data-slot-put'))) {
    const t = findThing(c, b.dataset.slotPut);
    const slot = (k === 'right' || k === 'left') && b.dataset.slotPut.startsWith('weapon:') && R.defaultSlot(t) === 'both' ? 'both' : k;
    putInSlot(t, slot);
  } else if ((b = el('data-slot-off'))) {
    const t = findThing(c, b.dataset.slotOff), snap = slotSnapshot(c);
    R.unequip(t); touched(); render(); renderDrawer();
    toast(`${thingName(t)} back in your pack.`, 'Undo', () => { slotRestore(snap); touched(); render(); if (drawerState?.type === 'slot') renderDrawer(); });
  } else if ((b = el('data-slot-hands'))) {
    const t = findThing(c, b.dataset.slotHands);
    if (t.slot === 'both') { t.slot = k; touched(); render(); renderDrawer(); } else putInSlot(t, 'both');
  } else if ((b = el('data-slot-edit'))) {
    ui.gearEdit = b.dataset.slotEdit; closeDrawer(); render();
    setTimeout(() => $('.gear-editor')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  } else if (el('data-slot-new')) {
    const g = R.newGear({ name: '', fits: [R.slotTag(k)] });
    c.gear.push(g); ui.gearEdit = g.id;
    putInSlot(g, k, { onCancel: () => { c.gear.splice(c.gear.indexOf(g), 1); ui.gearEdit = null; } });
  }
}

// ---------- Combat rounds ----------
const roundsText = (n) => `${n} round${n === 1 ? '' : 's'}${n >= 10 ? ` (${n % 600 === 0 ? `${n / 600} hour${n === 600 ? '' : 's'}` : `${+(n / 10).toFixed(1)} min`})` : ''}`;
function defaultCl(c) {
  const k = c.casters[0];
  return k ? R.casterStats(k, c, D).cl : Math.max(1, D.level);
}
function buffTimer(b) {
  const c = char(), t = b.trackerId && c.trackers.find((x) => x.id === b.trackerId);
  if (t) return `${t.name}: ${R.trackerLeft(t, c)} left`;
  if (b.rounds !== '' && b.rounds != null) return `⏱ ${b.rounds} round${R.num(b.rounds) === 1 ? '' : 's'} left`;
  if (R.isOneRound(b)) return 'until your next turn';
  return '';
}
function restoreChar(before) {
  if (before.pet) { const m = master(), i = (m.pets || []).findIndex((x) => x.id === before.id); if (i >= 0) m.pets[i] = before; }
  else store.characters[store.characters.findIndex((x) => x.id === before.id)] = before;
  touched(); render();
}
// Undo for adding, changing or removing a companion: put the master back as it was.
function restoreMaster(before) {
  store.characters[store.characters.findIndex((x) => x.id === before.id)] = before;
  if (!(before.pets || []).some((p) => p.id === store.settings.pet)) store.settings.pet = '';
  touched(); render();
}
// Flip between the character and its companions (the paw button at the top), or open one by id.
function flipPet(id) {
  const m = master(), order = [m, ...(m.pets || [])], c = char();
  const next = id ? order.find((x) => x.id === id) || m : order[(order.indexOf(c) + 1) % order.length];
  store.settings.pet = next === m ? '' : next.id;
  if (next.pet && ['gear', 'daily'].includes(store.settings.tab)) store.settings.tab = 'sheet';
  recalc(); save(); render(); $('#view').scrollTo(0, 0);
  toast(next === m ? `Back to ${m.name || 'your character'}.` : `${next.name}: ${R.PET_KINDS[next.pet.kind].toLowerCase()}.`);
}
function toggleBuff(c, b) {
  if (b.active) { b.active = false; b.rounds = ''; touched(); render(); return; }
  if (R.buffDuration(b)) { openDrawer({ type: 'dur', buffId: b.id }); return; }
  activateBuff(c, b, '');
}
async function activateBuff(c, b, rounds) {
  const t = b.trackerId && c.trackers.find((x) => x.id === b.trackerId);
  if (t && R.trackerLeft(t, c) <= 0) {
    const go = await ask({ title: `No ${t.name} left today`, body: `${esc(b.name)} uses 1 every round. Switch it on anyway?`,
      buttons: [{ label: 'Switch on', value: true }, { label: 'Cancel', value: false, cls: 'primary' }] });
    if (!go) return;
  }
  const before = JSON.parse(JSON.stringify(c));
  b.active = true; b.rounds = rounds;
  if (t && R.trackerLeft(t, c) > 0) t.used = R.num(t.used) + 1;
  touched(); render();
  const what = t ? `${t.name}: ${R.trackerLeft(t, c)} left` : rounds !== '' ? roundsText(rounds) : '';
  const nm = switchInfo(c, b).label;
  toast(`${nm}${nm !== b.name && b.name ? ` (${lowerFirst(b.name)})` : ''} on${what ? '. ' + what : ''}.`, 'Undo', () => restoreChar(before));
  if (inParty() && partyRole() !== 'gm' && c === master() && R.shareable(c, b) && partyPlayers().length) { party.share = b.id; party.shareTo = null; render(); }
}
function durDrawer() {
  const c = char(), b = c.buffs.find((x) => x.id === drawerState.buffId), dur = R.buffDuration(b);
  const cl = drawerState.cl ?? (b.cl || defaultCl(c));
  return `<div class="grab"></div><h3>${esc(b.name || 'Effect')}</h3>
    <p class="hint">Lasts ${R.durationText(dur)}.${dur.perLevel ? ' Use the caster\u2019s level: yours if you cast it, theirs if someone cast it on you.' : ''}</p>
    ${dur.perLevel ? `<label class="field gap-top"><span>Caster level</span><input id="dur-cl" type="number" inputmode="numeric" min="1" value="${esc(cl)}"></label>` : ''}
    <div class="total" id="dur-total">${roundsText(R.durationRounds(dur, cl))}</div>
    <div class="btn-row gap-top"><button class="btn primary" data-dur="start">Start the countdown</button><button class="btn" data-dur="none">No timer</button>
      <button class="btn ghost" data-act="close">Cancel</button></div>
    <p class="hint">It counts down each time you tap Next round, and switches off at 0.</p>`;
}
function condDrawer() {
  const k = drawerState.k, name = R.CONDITIONS[k].name;
  return `<div class="grab"></div><h3>${esc(name)}: how long?</h3>
    <div class="btn-row gap-top">${[1, 2, 3, 4, 5].map((n) => `<button class="btn" data-cdur="${n}">${n} round${n > 1 ? 's' : ''}</button>`).join('')}</div>
    <div class="cdur-row gap-top"><input id="cdur-n" type="number" inputmode="numeric" min="1" placeholder="Rounds" aria-label="Rounds">
      <button class="btn" data-cdur="custom">Set</button></div>
    <div class="btn-row gap-top"><button class="btn primary" data-cdur="0">Until I switch it off</button><button class="btn ghost" data-act="close">Cancel</button></div>`;
}
function renderCombat() {
  const c = char(), el = $('#combat');
  if (!c.combat.on) { el.hidden = true; el.innerHTML = ''; return; }
  const timers = [...c.buffs.filter((b) => b.active && buffTimer(b)).map((b) => {
      const t = b.trackerId && c.trackers.find((x) => x.id === b.trackerId);
      return `${b.name} · ${t ? R.trackerLeft(t, c) + ' left' : R.isOneRound(b) ? 'this round' : b.rounds + (R.num(b.rounds) === 1 ? ' rd' : ' rds')}`; }),
    ...Object.entries(c.condRounds).filter(([k]) => c.conditions[k]).map(([k, n]) => `${R.CONDITIONS[k].name} · ${n} ${n === 1 ? 'rd' : 'rds'}`)];
  el.hidden = false;
  el.innerHTML = `<div class="row"><span class="round">${icon('combat')}Round <b>${c.combat.round}</b></span>
      <button class="btn small primary" data-act="next-round">Next round ▶</button>
      <button class="btn small ghost" data-act="combat-end">End</button></div>
    ${timers.length ? `<div class="timers">${timers.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}`;
}
async function combatAct(act) {
  const c = char();
  if (act === 'combat-start') {
    R.startCombat(c); touched(); render();
    toast('Round 1. Tap Next round at the start of each of your turns.'); return;
  }
  if (act === 'next-round') {
    const before = JSON.parse(JSON.stringify(c)), said = R.nextRound(c);
    touched(); render();
    toast(`Round ${c.combat.round}${said.length ? ': ' + said.join(', ') : ''}.`, 'Undo', () => restoreChar(before)); return;
  }
  if (act === 'combat-end') {
    let keep = false;
    if (R.timedEffects(c).length) {
      keep = await ask({ title: 'End the fight?', body: 'Some effects are still counting down. Time between fights isn\u2019t tracked, so you choose.',
        buttons: [{ label: 'Switch them off', value: 'off', cls: 'primary' }, { label: 'Keep them, paused', value: 'keep' }, { label: 'Cancel', value: null, cls: 'ghost' }] });
      if (!keep) return;
      keep = keep === 'keep';
    }
    const before = JSON.parse(JSON.stringify(c)), off = R.endCombat(c, keep);
    ui.smiteOn = false;
    touched(); render();
    toast(`Fight over${off.length ? `. Switched off: ${off.join(', ')}` : ''}.`, 'Undo', () => restoreChar(before));
  }
}
$('#combat').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) combatAct(b.dataset.act); });

// ---------- Actions tab ----------
const ATTACK_SWITCHES = ['powerAttack', 'deadlyAim', 'combatExpertise', 'piranhaStrike', 'arcaneStrike', 'pointBlankShot', 'rapidShot', 'fightingDefensively', 'flanking', 'higherGround'];
function ownSub(c, a) {
  const bits = [];
  if (a.shows === 'cmb') bits.push(`CMB ${signed(D.cmb.total)}`);
  else if (a.shows?.startsWith('skill:')) { const sk = D.skills.find((x) => x.key === a.shows.slice(6)); if (sk) bits.push(`${sk.name} ${signed(sk.total)}`); }
  else if (a.shows?.startsWith('attack:')) { const at = D.attacks.find((x) => x.id === a.shows.slice(7)); if (at) bits.push(`${at.name} ${signed(at.attacks[0])}, ${at.damageText}`); }
  const t = a.trackerId && c.trackers.find((x) => x.id === a.trackerId);
  if (t) bits.push(`${R.trackerLeft(t, c)} ${t.name} left`);
  if (a.note) bits.push(a.note);
  return bits.join(' · ');
}
// Actions from the rules text (0.58): what the character has that its text says takes an action, in that section of
// Combat, spending its counter. Left out when a built-in action already spends that counter (channel, smite, rage…) or
// has its name, and powers that roll keep their roll (their action type comes from the text too).
const ACT_PLAIN = (n) => String(n || '').toLowerCase().replace(/\s*\((ex|su|sp|rounds?|minutes?)\)/g, '').trim();
function ruleTracker(c, w) {
  return (c.trackers || []).find((t) => t.fromRule === w.key) || (c.trackers || []).find((t) => ACT_PLAIN(t.name) === ACT_PLAIN(w.n));
}
function ruleSub(c, w, t) {
  const dc = w.s ? R.ruleDc(c, w) : null;
  return [t ? `${R.trackerLeft(t, c)} of ${R.trackerMax(t, c)} left` : '', w.s ? `${{ fort: 'Fort', ref: 'Reflex', will: 'Will' }[w.s]}${dc ? ` DC ${dc}` : ''}` : '', w.kind].filter(Boolean).join(' · ');
}
function allActions(c) {
  const own = c.actions.map((a) => ({ key: 'own:' + a.id, type: a.type, name: a.name || 'New action', sub: ownSub(c, a), do: { kind: 'own', id: a.id }, own: a }));
  // An immediate action uses up the swift one (they share the "Swift or immediate" section).
  const things = R.ruleThingsFor(c, USES).filter((w) => w.a).map((w) => (w.a === 'immediate' ? { ...w, a: 'swift' } : w));
  const typeOf = (n) => things.find((w) => ACT_PLAIN(w.n) === ACT_PLAIN(n))?.a;
  const powers = choicePowers(c).map((x) => ({ key: 'power:' + x.n, type: typeOf(x.n) || 'standard', name: x.n, sub: powerSub(x), do: { kind: 'power', n: x.n, id: x.id }, builtin: true }));
  const builtin = R.builtinActions(c, D), before = [...own, ...builtin, ...powers];
  const spent = new Set(before.map((a) => a.do?.id).filter(Boolean)), named = before.map((a) => ACT_PLAIN(a.name));
  const rules = things.filter((w) => !(D.vital && /^feat:(improved |greater )?vital strike$/.test(w.key)) && !named.some((n) => n === ACT_PLAIN(w.n) || n.endsWith(' ' + ACT_PLAIN(w.n))) && !(ruleTracker(c, w) && spent.has(ruleTracker(c, w).id)))
    .map((w) => { const t = ruleTracker(c, w); return { key: 'rule:' + w.key, type: w.a, name: w.n, sub: ruleSub(c, w, t), do: { kind: 'rule', trackerId: t?.id || '' }, builtin: true }; });
  return [...before, ...rules];
}
function secStatus(c, type) {
  if (type === 'free') return 'any number';
  if (!c.combat.on) return type === 'full' ? 'uses standard and move' : '1 a round';
  const u = c.combat.used, took = (c.combat.took || []).map((x) => x.type);
  if (!R.canAct(c, type)) {
    if (took.includes(type)) return 'used';
    if ((type === 'standard' || type === 'move') && took.includes('full')) return 'used by your full-round action';
    if (type === 'standard') return 'traded for a second move';
    if (type === 'full') return `not this round: ${[u.standard ? 'standard' : '', u.move ? 'move' : ''].filter(Boolean).join(' and ') || 'standard'} used`;
    return 'used';
  }
  if (type === 'move' && u.move) return 'used · another costs your standard';
  if (type === 'standard' && u.move) return '1 left, or a 2nd move';
  return type === 'full' ? 'uses standard and move' : '1 left';
}
// A switch is named for where it comes from (Hatred, Pride, Power Attack); its tip says when it applies and what it gives.
const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
function switchInfo(c, b) {
  const from = b.fromRace || b.fromClass || b.fromTrait || b.fromPet || b.fromFeatSw;
  const src = from && /: /.test(b.notes || '') ? b.notes.slice(b.notes.indexOf(': ') + 2).replace(/\s*\((ex|su|sp)\)/i, '').trim() : '';
  const kind = b.fromRace ? `${c.race || 'Racial'} racial trait` : b.fromClass ? `${b.notes.split(': ')[0]} class feature` : b.fromTrait ? 'Trait' : b.fromPet ? 'Companion' : b.fromFeatSw ? 'Feat'
    : (c.feats || []).some((f) => f.name === b.name) ? 'Feat' : '';
  const label = src || b.name || 'Effect';
  const gives = R.describeEffects(b.effects || []) || R.PRESETS[b.preset]?.note || '';
  const tip = [label + (kind ? ` · ${kind}` : ''), src && b.name ? `When: ${lowerFirst(b.name)}` : '', gives].filter(Boolean).join('\n');
  return { label, tip };
}
// Switches you flip by hand: combat options (Power Attack) and bonuses that only count sometimes (vs giants, vs poison).
const switchList = (c) => c.buffs.filter((b) => ATTACK_SWITCHES.includes(b.preset) || (b.preset === 'custom' && !b.trackerId && !R.buffDuration(b)));
function switchChips(c, list) {
  const named = list.map((b) => ({ b, ...switchInfo(c, b) }));
  return `<div class="toolbar">${named.map(({ b, label, tip }) => {
      const twice = named.filter((x) => x.label === label).length > 1;
      return `<button class="chip" data-act="fx-toggle" data-id="${b.id}" aria-pressed="${!!b.active}" title="${esc(tip)}" data-tip="${esc(tip)}">${esc(twice ? `${label}: ${lowerFirst(b.name)}` : label)}</button>`; }).join('')}</div>`;
}
const tipHow = () => (matchMedia('(hover: hover)').matches ? 'Hover' : 'Press and hold');
// One action as a button: taken (tap to undo), closed by the 5-foot step rule, or ready.
function actButton(c, a, inSection = true) {
  const took = c.combat.on ? (c.combat.took || []).filter((x) => x.key === a.key) : [];
  const last = took.at(-1);
  if (last && (a.key === 'step' || (c.combat.on && !R.canAct(c, a.type)))) return `<button class="act-btn took" data-act="act-undo" data-id="${last.id}" aria-pressed="true"><b>${esc(a.name)}</b><small>Taken this round · tap to undo</small></button>`;
  const st = !inSection && c.combat.on && !R.canAct(c, a.type) ? secStatus(c, a.type) : '';
  const closed = st === 'used' ? `your ${R.ACTION_TYPES[a.type].toLowerCase()} action is used` : st;
  const why = closed || R.actionBlock(c, a.key);
  return `<button class="act-btn ${a.own ? 'own' : ''} ${took.length ? 'took' : ''} ${why ? 'blocked' : ''}" data-act="act-do" data-key="${esc(a.key)}"><b>${esc(a.name)}</b>${why ? `<small>${esc(why[0].toUpperCase() + why.slice(1))}</small>` : a.sub ? `<small>${esc(a.sub)}</small>` : ''}</button>`;
}
function actionSections(c) {
  const all = allActions(c), edit = ui.actList;
  const hidden = c.hiddenActions.filter((k) => all.some((a) => a.key === k));
  const secs = R.ACTION_ORDER.map((type) => {
    const title = R.ACTION_TYPES[type];
    const list = R.bySimplicity(all.filter((a) => a.type === type && !c.hiddenActions.includes(a.key)));
    const used = c.combat.on && !R.canAct(c, type), took = c.combat.on ? (c.combat.took || []).filter((x) => x.type === type) : [];
    // Used up for the round: the section folds to what you took, and tapping one takes it back.
    if (used && !edit) return `<section class="card act-sec used">
      <div class="card-head">${head(title, ACTION_ICON[type] || 'combat')}<span class="act-st">${secStatus(c, type)}</span></div>
      ${took.length ? `<div class="act-list">${took.map((x) => `<button class="act-btn took" data-act="act-undo" data-id="${x.id}" aria-pressed="true">
        <b>${esc(x.name)}</b><small>Taken this round · tap to undo</small></button>`).join('')}</div>` : ''}
    </section>`;
    return `<section class="card act-sec ${used ? 'used' : ''}">
      <div class="card-head">${head(title, ACTION_ICON[type] || 'combat')}<span class="act-st">${secStatus(c, type)}</span></div>
      <div class="act-list">${list.map((a) => `<span class="act-item">
          ${actButton(c, a)}
          ${edit ? (a.own ? `<button class="x" data-act="act-edit" data-id="${a.own.id}" aria-label="Edit ${esc(a.name)}">✎</button>`
            : `<button class="x" data-act="act-hide" data-key="${esc(a.key)}" aria-label="Hide ${esc(a.name)}">×</button>`) : ''}</span>
          ${a.own && ui.actEdit === a.own.id ? actionEditor(a.own) : ''}`).join('')
        || `<p class="hint" style="margin:0">No ${title.toLowerCase()} actions available.</p>`}</div>
    </section>`;
  }).join('');
  const orphan = c.actions.find((a) => a.id === ui.actEdit && !all.some((x) => x.own === a)) ;
  return `${secs}
    ${orphan ? actionEditor(orphan) : ''}
    <section class="card">
      <div class="btn-row"><button class="btn" data-act="act-add">+ Add your own action</button>
        <button class="btn ${edit ? 'primary' : ''}" data-act="act-edit-list" aria-pressed="${!!edit}">${edit ? 'Done editing' : 'Edit the list'}</button></div>
      <p class="hint">Tap an action to take it. During a fight, a section folds up once it’s used for the round, showing what you took: tap that to undo it. Edit the list to hide built-in actions or change your own; long-press does the same.</p>
      ${hidden.length ? `<div class="toolbar gap-top"><span class="small-note">Hidden:</span>${hidden.map((k) => `<button class="chip" data-act="act-unhide" data-key="${esc(k)}">${esc(all.find((a) => a.key === k).name)} ↺</button>`).join('')}</div>` : ''}
    </section>`;
}
function actionEditor(a) {
  const c = char(), p = (f) => `actions.#${a.id}.${f}`;
  const shows = [['', 'Nothing'], ['cmb', 'CMB'], ...D.attacks.map((x) => ['attack:' + x.id, 'Attack: ' + x.name]),
    ...D.skills.filter((x) => !x.unusable).map((x) => ['skill:' + x.key, 'Skill: ' + x.name])];
  return `<div class="sub-card act-editor">
    <div class="grid">${textIn(p('name'), 'Name', 'Demoralize')}</div>
    <div class="grid g2 gap-top">${selectIn(p('type'), 'Action', { list: Object.entries(R.ACTION_TYPES) })}${selectIn(p('shows'), 'Shows', { list: shows })}</div>
    <div class="grid g2 gap-top">${selectIn(p('buffId'), 'Switches on', { list: [['', 'Nothing'], ...c.buffs.map((b) => [b.id, b.name || 'Effect'])] })}
      ${selectIn(p('trackerId'), 'Uses 1 from', { list: [['', 'Nothing'], ...c.trackers.map((t) => [t.id, t.name])] })}</div>
    <div class="grid gap-top">${textIn(p('note'), 'Note', 'reminders, range, saves')}</div>
    <div class="btn-row gap-top"><button class="btn small primary" data-act="act-edit" data-id="${a.id}">Done</button>
      <button class="btn small alt" data-act="act-del" data-id="${a.id}">Delete</button></div>
  </div>`;
}
async function hideAction(key) {
  const c = char();
  if (!c.hiddenActions.includes(key)) c.hiddenActions.push(key);
  touched(); render();
  toast('Hidden. Bring it back from the list at the bottom.', 'Undo', () => { c.hiddenActions = c.hiddenActions.filter((k) => k !== key); touched(); render(); });
}
function switchBuffOn(c, b) {
  if (b.active) return '';
  const t = b.trackerId && c.trackers.find((x) => x.id === b.trackerId);
  b.active = true; b.rounds = '';
  if (t && R.trackerLeft(t, c) > 0) { t.used = R.num(t.used) + 1; return `${t.name}: ${R.trackerLeft(t, c)} left`; }
  if (t) return `no ${t.name} left`;
  return '';
}
async function doAction(key, asked = null) {
  const c = char(), a = allActions(c).find((x) => x.key === key);
  if (!a) return;
  if (!R.canAct(c, a.type)) {
    toast(a.type === 'full' ? 'A full-round action needs both your standard and move actions, and one is used this round.'
      : `Your ${R.ACTION_TYPES[a.type].toLowerCase()} action is used this round. Next round brings it back.`);
    return;
  }
  const why = R.actionBlock(c, a.key);
  if (why) { toast(`${a.name}: ${why}. A 5-foot step only works in a round when you don’t otherwise move.`); return; }
  const d = a.do;
  if (d.kind === 'draw') { openDrawer({ type: 'draw' }); return; }
  if (d.kind === 'cast') { openDrawer({ type: 'cast' }); return; }
  if (d.kind === 'poison') {
    const w = c.attacks.find((x) => R.HAND_SLOTS.includes(x.slot) && !x.natural), g = R.weaponPoisons(c)[0];
    openDrawer({ type: 'poison', wid: w?.id, gid: g?.id, act: a.type }); return;
  }
  // A bonus that depends on the target (Hatred vs orcs): ask before every attack.
  if (d.kind === 'attack' && !asked) {
    const qs = askSwitches(c);
    if (qs.length) { openDrawer({ type: 'target', key, qs: qs.map((b) => b.id), yes: [] }); return; }
  }
  const before = JSON.parse(JSON.stringify(c)), st = R.actionState(c);
  let msg = a.name, timed = null;
  if (d.kind === 'attack') {
    const yes = (asked || []).map((id) => c.buffs.find((b) => b.id === id)).filter(Boolean);
    const at = attackWith(c, yes).attacks.find((x) => x.id === d.id) || D.attacks.find((x) => x.id === d.id);
    const plus = yes.length ? ` (with ${yes.map((b) => switchInfo(c, b).label).join(', ')})` : '';
    const vd = d.vital ? ` + ${diceText(parseDice(at.dice).dice.map(([k, f]) => [k * D.vital, f]))} vital strike` : '';
    msg = d.two || d.flurry ? `${a.name}${plus}: ${a.sub}` : d.full ? `Full attack with ${at.name}${plus}: ${iters(at.attacks)}, ${at.damageText}` : d.vital ? `${R.VITAL_NAMES[D.vital]} with ${at.name}${plus}: ${signed(at.attacks[0])} to hit, ${at.damageText}${vd} damage (the extra dice aren’t multiplied on a crit)` : `${at.name}${plus}: ${signed(at.attacks[0])} to hit, ${at.damageText} damage (crit ${at.crit})`;
  } else if (d.kind === 'buff') {
    let b = d.id ? c.buffs.find((x) => x.id === d.id) : c.buffs.find((x) => x.preset === d.preset);
    if (!b) { b = R.buffFromPreset(d.preset); b.active = false; c.buffs.push(b); }
    if (d.off) { b.active = false; b.rounds = ''; msg = `${b.name} ended`; }
    else if (R.buffDuration(b) && !b.active) timed = b;
    else { const extra = switchBuffOn(c, b); msg = `${b.name} on${extra ? '. ' + extra : ''}`; }
  } else if (d.kind === 'tracker') {
    const t = c.trackers.find((x) => x.id === d.id);
    const cost = d.cost || 1;
    if (R.trackerLeft(t, c) < cost) { toast(`No ${t.name} left${cost > 1 ? ` (it takes ${cost})` : ''}.`); return; }
    t.used = R.num(t.used) + cost; msg = `${a.name}: ${R.trackerLeft(t, c)} left`;
  } else if (d.kind === 'power') {
    // A counter you made for the power (named after it) counts down too.
    const t = (c.trackers || []).find((x) => String(x.name || '').toLowerCase().includes(d.n.toLowerCase()));
    if (t) { if (R.trackerLeft(t, c) <= 0) { toast(`No ${t.name} left.`); return; } t.used = R.num(t.used) + 1; msg = `${a.name}: ${R.trackerLeft(t, c)} left`; }
  } else if (d.kind === 'rule') {
    const t = d.trackerId && c.trackers.find((x) => x.id === d.trackerId);
    if (t) { if (R.trackerLeft(t, c) <= 0) { toast(`No ${t.name} left.`); return; } t.used = R.num(t.used) + 1; msg = `${a.name}: ${R.trackerLeft(t, c)} left`; }
  } else if (d.kind === 'cond') {
    if (d.on) c.conditions[d.k] = true; else { delete c.conditions[d.k]; delete c.condRounds[d.k]; }
    msg = d.on ? `You’re ${R.CONDITIONS[d.k].name.toLowerCase()}` : `No longer ${R.CONDITIONS[d.k].name.toLowerCase()}`;
  } else if (d.kind === 'own') {
    const o = a.own, bits = [];
    const t = o.trackerId && c.trackers.find((x) => x.id === o.trackerId);
    if (t) { if (R.trackerLeft(t, c) <= 0) { toast(`No ${t.name} left.`); return; } t.used = R.num(t.used) + 1; bits.push(`${R.trackerLeft(t, c)} ${t.name} left`); }
    const b = o.buffId && c.buffs.find((x) => x.id === o.buffId);
    if (b && !b.active) { if (R.buffDuration(b)) timed = b; else { const extra = switchBuffOn(c, b); bits.push(`${b.name} on${extra ? ' (' + extra + ')' : ''}`); } }
    const sub = ownSub(char(), { ...o, note: '', trackerId: '' });
    msg = [o.name || 'Action', sub].filter(Boolean).join(': ') + (bits.length ? '. ' + bits.join('. ') : '');
  }
  const traded = R.spendAction(c, a.type, { key: a.key, name: a.name, undo: R.actionChanges(st, c) });
  touched(); render();
  if (d.kind === 'attack' && diceMode() !== 'off') openAttackRoll(d.id, !!d.full, asked || [], { vital: !!d.vital, natural: !!d.natural, mixed: !!d.mixed, two: !!d.two, flurry: !!d.flurry });
  if (key === 'maneuver' && diceMode() !== 'off') openRoll('cmb');
  if (d.kind === 'power') openPowerRoll(d.n, d.id);
  if (d.abil === 'smite' || d.kind === 'smite') msg = `${msg}. ${startSmite(true)}`;
  else if (d.kind === 'tracker') trackerRoll(c.trackers.find((x) => x.id === d.id), d);
  if (timed) { openDrawer({ type: 'dur', buffId: timed.id, took: { id: c.combat.took?.at(-1)?.id, st } }); return; }
  toast(`${msg}${traded ? ` (${traded})` : ''}.`, 'Undo', () => restoreChar(before));
}
function drawDrawer() {
  const c = char(), held = R.heldWeapons(c), stored = c.attacks.filter((w) => !R.HAND_SLOTS.includes(w.slot) && w.fromClass !== R.MONK_UNARMED);
  const name = (w) => D.attacks.find((x) => x.id === w.id)?.name || w.name || 'Weapon';
  return `<div class="grab"></div><h3>Draw or swap a weapon</h3>
    <p class="hint">${held.length ? `In hand: <b>${held.map((w) => esc(name(w))).join(', ')}</b>. What you draw replaces what’s in that hand.` : 'Your hands are empty.'}
      ${D.bab.total >= 1 ? ' With a base attack bonus of +1 or more, drawing is free as part of a move.' : ''}</p>
    <div class="slot-list gap-top">${stored.map((w) => { const at = D.attacks.find((x) => x.id === w.id);
      return `<button class="slot-item" data-draw="${w.id}"><span class="grow"><b>${esc(name(w))}</b><small>${at ? `${signed(at.attacks[0])}, ${esc(at.damageText)}` : ''} · ${R.SLOT_NAMES[R.defaultSlot(w)]}</small></span></button>`; }).join('')
      || '<p class="hint">No other weapons in your gear.</p>'}
      <button class="slot-item" data-draw="list"><span class="grow"><b>Pick up a weapon</b><small>From the weapon list: a fallen foe’s, one from a rack…</small></span></button>
      <button class="slot-item" data-draw="improv"><span class="grow"><b>Improvise a weapon</b><small>A chair leg, a bottle: −4 to hit, 1d4 (change it on the Build page)</small></span></button>
    </div>
    <div class="btn-row gap-top"><button class="btn ghost" data-act="close">Cancel</button></div>`;
}
function drawWeapon(id) {
  if (id === 'list') { openPicker('weapons', 'draw'); return; }
  const c = char(), before = JSON.parse(JSON.stringify(c)), st = R.actionState(c);
  let w = id === 'improv' ? c.attacks.find((x) => x.name === 'Improvised weapon' && !R.HAND_SLOTS.includes(x.slot)) : c.attacks.find((x) => x.id === id);
  if (!w) { w = R.improvisedWeapon(); c.attacks.push(w); }
  R.equip(c, w, R.defaultSlot(w), 'swap');
  const traded = R.spendAction(c, 'move', { key: 'draw', name: `Draw ${w.name}`, undo: R.actionChanges(st, c) });
  closeDrawer(); touched(); render();
  toast(`${w.name} in hand (${R.SLOT_NAMES[w.slot].toLowerCase()})${traded ? ` (${traded})` : ''}.`, 'Undo', () => restoreChar(before));
}
// Apply poison (0.69): pick the weapon in hand and a poison you carry; one dose goes on, and stays until the weapon hits.
function poisonDrawer() {
  const c = char(), s = drawerState, ws = c.attacks.filter((x) => R.HAND_SLOTS.includes(x.slot) && !x.natural), ps = R.weaponPoisons(c);
  const w = ws.find((x) => x.id === s.wid) || ws[0], use = R.poisonUse(c);
  return `<div class="grab"></div><h3>Apply poison <small class="muted">${s.act === 'move' ? 'move action (Swift Poison)' : 'standard action'}</small></h3>
    ${ws.length > 1 ? `<div class="roll-chips">${ws.map((x) => `<button class="chip" data-pzw="${x.id}" aria-pressed="${x.id === w?.id}">${x.id === w?.id ? '✓ ' : ''}${esc(x.name)}</button>`).join('')}</div>` : ''}
    <p class="hint">To your ${esc(w?.name || 'weapon')}. It stays on until you hit.</p>
    ${w?.coated ? `<p class="hint">It already has ${esc(w.coated.n)} on it; a new dose replaces it. <button class="link" data-pzwipe>Wipe it off</button></p>` : ''}
    <div class="slot-list">${ps.map((g) => `<button class="slot-item" data-pzg="${g.id}" aria-pressed="${g.id === s.gid}"><span class="grow"><b>${g.id === s.gid ? '✓ ' : ''}${esc(g.name)}</b> · ${R.num(g.qty)} dose${R.num(g.qty) === 1 ? '' : 's'}
      <small>${esc(R.poisonLine(g.poison))}</small></span></button>`).join('')}</div>
    <p class="hint">${use ? 'Poison Use: no chance of poisoning yourself.' : 'There’s a 5% chance you poison yourself; the app rolls it.'}</p>
    <div class="btn-row gap-top"><button class="btn primary" data-pzgo>Apply</button><button class="btn ghost" data-act="close">Cancel</button></div>`;
}
const pzTell = (pz, who = 'the target makes') => `${who} a ${pz.sv || 'Fort'} save${pz.dc ? ` (DC ${pz.dc})` : ''} or is poisoned by ${String(pz.n || 'the poison').toLowerCase()}: ${R.poisonSay(pz)}`;
function applyPoison() {
  const c = char(), s = drawerState, w = c.attacks.find((x) => x.id === s.wid), g = c.gear.find((x) => x.id === s.gid);
  if (!w || !g?.poison || R.num(g.qty) < 1) { toast('Pick a weapon and a poison first.'); return; }
  const before = JSON.parse(JSON.stringify(c)), st = R.actionState(c);
  g.qty = R.num(g.qty) - 1; w.coated = { ...g.poison, n: g.name };
  let self = '';
  if (!R.poisonUse(c)) { const d = rollDie(100); self = d <= 5 ? ` You rolled ${d} on d100 and poisoned yourself: ${pzTell(w.coated, 'you make')}.` : ` Safe (${d} on d100).`; }
  const traded = R.spendAction(c, s.act || 'standard', { key: 'poison', name: `Poison ${w.name}`, undo: R.actionChanges(st, c) });
  closeDrawer(); touched(); render();
  toast(`${g.name} on your ${w.name} (${R.num(g.qty)} left)${traded ? ` (${traded})` : ''}.${self}`, 'Undo', () => restoreChar(before));
}
// A hit uses the poison up; marking the row a miss again (or rolling again) puts it back.
function usePoison(st, r) {
  const c = char(), w = c.attacks.find((x) => x.id === String(r.atk || st.atk).split('|')[0]);
  if ((r.res === 'hit' || r.res === 'crit') && w?.coated && !r.pz) { r.pz = w.coated; delete w.coated; touched(); }
  else if (!(r.res === 'hit' || r.res === 'crit') && r.pz) { if (w) w.coated = r.pz; r.pz = null; touched(); }
}
// A spontaneous caster with metamagic feats picks them as they cast (0.81): the slot moves up and it takes a full-round
// action (Quicken: swift). The spell's own level is the drawer's pick.l; pick.mm the feats, pick.hi a Heighten level.
function castPickDrawer() {
  const c = char(), pk = drawerState.pick, k = c.casters.find((x) => x.id === pk.k), sp = k?.spells.find((x) => x.id === pk.id);
  if (!sp) return '<p class="hint">That spell is gone.</p>';
  const s = R.spellSlot(c, { ...sp, mm: pk.mm, heighten: pk.hi }), K = R.casterStats(k, c, D), lv = K.levels[s.slot];
  const chips = R.metamagicFeats(c).map((n) => { const on = pk.mm.includes(n);
    return `<button class="chip" data-cmm="${esc(n)}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(n.replace(/ spell$/i, ''))}${/^heighten/i.test(n) ? '' : ` +${R.mmAdj(n)}`}</button>`; }).join('');
  const hi = s.mm.some((n) => /^heighten/i.test(n)) ? `<div class="small-note gap-top">Heighten to</div><div class="toolbar">${R.SPELL_LEVELS.filter((L) => L > s.own).map((L) =>
    `<button class="chip" data-chi="${L}" aria-pressed="${s.real === L}">${s.real === L ? '✓ ' : ''}${lvlName(L)}</button>`).join('')}</div>` : '';
  const act = s.quick ? 'swift action' : s.mm.length ? 'full-round action' : 'standard action';
  const left = lv?.has ? lv.left : 0;
  const note = s.slot > 9 ? `<span class="tag warn">▲ That needs a ${ordN(s.slot)}-level slot; the highest is 9th</span>`
    : !lv?.has ? `<span class="tag warn">▲ You can’t cast ${ordN(s.slot)}-level spells yet</span>`
    : !left ? `<span class="tag warn">▲ No ${ordN(s.slot)}-level slots left</span>`
    : `Uses a <b>${ordN(s.slot)}-level slot</b> (${left} left) · ${act} · DC ${K.levels[s.real]?.dc ?? '–'}`;
  const name = [s.mm.map(R.mmWord).join(' '), sp.name || 'the spell'].filter(Boolean).join(' ');
  return `<div class="grab"></div><h3>Cast ${esc(name)}</h3>
    <div class="small-note">Add metamagic?</div><div class="toolbar">${chips}</div>${hi}
    <p class="small-note gap-top">${note}</p>
    <div class="btn-row gap-top"><button class="btn primary" data-cast data-go="1" data-k="${k.id}" data-id="${sp.id}" data-l="${s.slot}" ${s.slot <= 9 && left ? '' : 'disabled'}>Cast</button>
      <button class="btn ghost" data-cback>Back</button></div>`;
}
function castDrawer() {
  const c = char();
  if (drawerState.pick) return castPickDrawer();
  const body = c.casters.map((k) => {
    const K = R.casterStats(k, c, D);
    const rows = K.levels.filter((l) => l.spells.length).map((l) => {
      const L = l.level;
      const btns = l.spells.map((sp) => {
        const left = L === 0 ? 1 : k.style === 'prepared' ? R.num(sp.prepared) - Math.min(R.num(sp.prepared), R.num(sp.cast)) : l.left;
        return `<button class="chip" data-cast data-k="${k.id}" data-l="${L}" data-id="${sp.id}" ${left > 0 ? '' : 'disabled'}>${esc([mmWords(k, sp), sp.name || 'Unnamed spell'].filter(Boolean).join(' '))}</button>`;
      }).join('');
      return `<div class="cast-lvl"><div class="small-note">${lvlName(L)} · DC ${l.dc}${L ? ` · ${l.left} left` : ''}</div><div class="toolbar">${btns}</div></div>`;
    }).join('');
    return `<h4>${esc(k.name || 'Spells')}</h4>${rows || '<p class="hint">No spells listed. Add them on the Daily tab.</p>'}
      ${diceMode() !== 'off' ? `<button class="btn small ghost" data-conc-open="${k.id}">Concentration check (d20 ${plusMinus(K.concentration)})</button>` : ''}`;
  }).join('');
  return `<div class="grab"></div><h3>Cast a spell</h3>${body}
    <p class="hint">Uses your standard action and a slot. Spells that take longer than a standard action: use the Full-round list instead.</p>
    <div class="btn-row gap-top"><button class="btn ghost" data-act="close">Cancel</button></div>`;
}
function castFromDrawer(ds) {
  const c = char(), before = JSON.parse(JSON.stringify(c)), st = R.actionState(c);
  const k = c.casters.find((x) => x.id === ds.k), sp = k.spells.find((x) => x.id === ds.id), L = Number(ds.l);
  const pk = ds.go ? drawerState.pick : null, s = R.spellSlot(c, pk ? { ...sp, mm: pk.mm, heighten: pk.hi } : sp);
  if (L > 0) { if (k.style === 'prepared') sp.cast = R.num(sp.cast) + 1; else k.used[L] = R.num(k.used[L]) + 1; }
  // Metamagic (0.81): Quicken makes it swift; a spontaneous caster's other metamagic makes it full-round.
  const type = s.quick ? 'swift' : pk && s.mm.length ? 'full' : 'standard', mmName = [s.mm.map(R.mmWord).join(' '), sp.name || 'a spell'].filter(Boolean).join(' ');
  const traded = R.spendAction(c, type, { key: 'cast', name: `Cast ${mmName}`, undo: R.actionChanges(st, c) });
  const buff = c.buffs.find((b) => !b.active && b.name && sp.name && b.name.toLowerCase() === sp.name.toLowerCase());
  closeDrawer(); touched(); render();
  toast(`Cast ${mmName}${L ? '' : ' (at will)'}${traded ? ` (${traded})` : ''}.${buff ? ' Switch its buff on from the Combat tab (Add effect).' : ''}`, 'Undo', () => restoreChar(before));
  if (diceMode() !== 'off' && spellR(sp)) openSpellRoll(k.id, sp.id, { cast: true, ...(pk ? { mm: pk.mm, hi: pk.hi } : {}) });
}

// ---------- Rules lists (weapons and feats now; gear and magic items later) ----------
const DB = {};
const BOOK_NAMES = { Core: 'Core Rulebook', APG: 'Advanced Player’s Guide', ACG: 'Advanced Class Guide', UC: 'Ultimate Combat', UM: 'Ultimate Magic',
  UE: 'Ultimate Equipment', UCa: 'Ultimate Campaign', UI: 'Ultimate Intrigue', UW: 'Ultimate Wilderness', ARG: 'Advanced Race Guide', PU: 'Pathfinder Unchained', HH: 'Healer’s Handbook', DTT: 'Dirty Tactics Toolbox' };
const featType = (t) => (e) => e.t.includes(t);
const traitCat = (k) => (e) => e.c === k;
const traitCounted = (e) => !!(e.fx?.length || e.sw?.length || e.uses || e.cs?.length || e.prof?.length || (e.ch && e.ch.k !== 'text'));
const skillLabel = (k) => R.skillDef(k)?.name || k;
// What a trait's choice gives, in words (list entries: what you'd pick from).
function traitChoiceText(t, c) {
  const ch = t.ch;
  if (!ch) return '';
  if (ch.k === 'skill') {
    const gives = [ch.v ? `+${ch.v} ${ch.y}` : '', ch.cs ? 'class skill' : '', ch.ab ? `uses ${ch.ab.toUpperCase()}` : ''].filter(Boolean).join(', ');
    const sk = c && R.traitPickedSkill(c, t), d = sk && D.skills.find((x) => x.id === sk.id);
    return sk ? `${d?.name || skillLabel(sk.key)}: ${gives}` : `pick ${ch.opts.length > 1 ? 'one of ' + ch.opts.map(skillLabel).join(', ') : 'a ' + skillLabel(ch.opts[0]) + ' skill'} (${gives})`;
  }
  if (ch.k === 'opt') return t.pick && c ? (isLinguist(t) ? `you speak ${t.pick}` : '') : `pick one: ${ch.opts.map((o) => o.n).join(' / ')}`;
  if (ch.k === 'class') return t.pick && c ? `+${ch.cl} caster level for ${c.classes.find((x) => x.id === t.pick)?.name || 'that class'} (up to your Hit Dice)` : `+${ch.cl} caster level for a class you pick (up to your Hit Dice)`;
  return '';
}
const isLinguist = (t) => R.traitKey(t.n) === 'unintentional linguist';
function traitChoiceField(c, t) {
  const ch = t.ch, path = `traits.#${t.id}.pick`;
  if (!ch) return '';
  if (ch.k === 'text') return `<div class="grid gap-top">${textIn(path, esc(ch.n), 'type it here')}</div>`;
  if (ch.k === 'race') {
    // Picked from the race list (0.89.4); a race typed in before stays as an extra choice. Falls back to typing while the list loads.
    const names = raceNameList(), pick = String(t.pick || '');
    const field = names ? selectIn(path, 'Adoptive parents’ race', { list: [['', pick ? 'None' : 'Pick one'], ...names.map((n) => [n, n]),
      ...(pick && !names.includes(pick) ? [[pick, `${pick} (as typed)`]] : [])] }) : textIn(path, 'Adoptive parents’ race', 'e.g. Elf');
    return `<div class="grid gap-top">${field}</div>
    <p class="hint">Take a race trait of that race from the list (Race filter). It comes free, on top of your usual traits, and won’t be flagged.</p>`;
  }
  const list = ch.k === 'skill' ? R.traitSkillOpts(c, t).map((x) => [R.skillChoice(x), D.skills.find((d) => d.id === x.id)?.name || skillLabel(x.key)])
    : ch.k === 'opt' ? ch.opts.map((o) => [o.n, o.n]) : c.classes.map((x) => [x.id, x.name || 'Class']);
  const label = isLinguist(t) ? 'Which language?' : { skill: 'Which skill?', opt: 'Which one?', class: 'Which class?' }[ch.k];
  const missing = ch.k === 'skill' ? ch.opts.filter((k) => !c.skills.some((x) => x.key === k)) : [];
  return `<div class="grid gap-top">${selectIn(path, label, { list: [['', t.pick ? 'None' : 'Pick one'], ...list] })}</div>
    ${missing.length ? `<p class="hint">No ${missing.map(skillLabel).join(' or ')} skill on your sheet yet: add one on the Skills tab to pick it.</p>` : ''}
    ${!t.pick ? '<p class="hint">Counted once you pick.</p>' : ''}`;
}
// What ▲ a list trait would get if it were added now.
const traitWouldFlag = (e) => R.traitFlags({ ...char(), traits: [...char().traits, R.charTrait({ ...e, id: '__new' })] }).__new || [];
const traitSrc = (e) => (e.src || []).map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ` p. ${pg}` : ''}`; }).join(' · ');
// What the app does for a trait, in words.
function traitCountsText(t, c = null) {
  const bits = [];
  const opt = c ? R.traitPickedOpt(t) : null;
  const fx = R.describeEffects([...(t.fx || []), ...(opt?.fx || [])].map(([target, value, type]) => ({ target, value, type })));
  if (fx) bits.push(fx);
  if (t.cs?.length) bits.push(`${t.cs.map((k) => R.skillDef(k)?.name || k).join(', ')} ${t.cs.length === 1 ? 'is a class skill' : 'are class skills'}`);
  const sw = [...(t.sw || []), ...(opt?.sw || [])];
  if (sw.length) bits.push(`${sw.length === 1 ? 'a switch' : 'switches'} on the Combat tab (${sw.map((w) => w.n).join(', ')})`);
  if (t.ch) bits.push(traitChoiceText(t, c));
  if (R.traitKey(t.n) === 'knowing the enemy') {
    const fe = c && R.firstFavoredEnemy(c), k = fe && R.enemyKnowledge(fe);
    bits.push(k ? `+1 trait on ${R.skillDef(k)?.name || k}, a class skill (first favored enemy: ${fe})` : '+1 trait on the Knowledge skill for your first favored enemy, once you pick one');
  }
  if (t.uses) bits.push(`a daily counter (${t.uses}/day)`);
  if (t.prof?.length) bits.push(`proficient with ${t.prof.join(', ')}`);
  return bits.filter(Boolean).join(' · ');
}
// Deities (0.70): what the chosen god gives the sheet, and its row in the deity list.
const godTitle = (g) => `${g.n}, ${/^The /.test(g.title) ? 'the' + g.title.slice(3) : g.title}`;
function deityCard(c) {
  const g = R.deityOf(c), cls = R.deityClasses(c).map((x) => (R.CLASSES[x.preset]?.name || x.preset).toLowerCase());
  return `<div class="deity-card gap-top">${g ? `<p><b>${esc(godTitle(g))}</b> · ${esc(g.al)} · <span class="muted">${esc(g.areas)}</span></p>
      <p class="small-note">Domains: ${esc(g.dom.join(', '))}</p>
      <p class="small-note">Favored weapon: ${esc(g.fw)}${cls.length ? ` <span class="muted">· proficient (${esc([...new Set(cls)].join(', '))})</span>` : ''}</p>
      ${R.deityFlags(c).map((f) => `<p class="hint warn-note">▲ ${esc(f)}.</p>`).join('')}`
    : c.deity ? '<p class="hint">Not one of the core deities, so the app takes your word for its domains and weapon.</p>' : ''}
    <button class="link" data-act="comp-open" data-list="deities">${g ? 'See the deity list' : 'Choose from the deity list'}</button></div>`;
}
function deityPickRow(e, i, open) {
  const mine = R.deityOf(char())?.n === e.n;
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(e.al)} · ${esc(e.areas)} · ${esc(e.fw)}</small></span>${mine ? '<span class="tag">✓ yours</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${esc(godTitle(e))} · ${esc(e.al)}</p><p>${esc(e.areas)}</p>
      <p>Domains: <b>${esc(e.dom.join(', '))}</b></p>${e.sub.length ? `<p class="muted">Subdomains: ${esc(e.sub.join(', '))}</p>` : ''}
      <p>Favored weapon: <b>${esc(e.fw)}</b></p>
      <div class="btn-row">${mine ? '' : `<button class="btn small primary" data-pick-add="${i}">Make ${esc(e.n)} your deity</button>`}
        <a class="btn small" href="https://aonprd.com/DeityDisplay.aspx?ItemName=${encodeURIComponent(e.n)}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
function traitPickRow(e, i, open) {
  const c = char(), have = c.traits.some((t) => R.traitKey(t.n) === R.traitKey(e.n)), flags = have ? [] : traitWouldFlag(e), counts = traitCountsText(e);
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(R.TRAIT_CATS[e.c])}${e.req ? ` (${esc(e.req)})` : ''} · ${esc(e.s || '')}</small></span>${have ? '<span class="tag">✓ taken</span>' : flags.length ? '<span class="tag warn">▲</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${esc(R.TRAIT_CATS[e.c])} ${e.c === 'drawback' ? '' : 'trait '}· ${esc(traitSrc(e))}</p>
      ${e.req ? `<p>Requirement: ${esc(e.req)}${e.c === 'region' ? ' (not checked)' : ''}</p>` : ''}
      ${counts ? `<p class="auto-note">✓ ${esc(counts)}</p>` : ''}
      ${flags.map((f) => `<p class="warn-note">▲ ${esc(f)}</p>`).join('')}
      ${e.c === 'drawback' ? '<p class="hint">A drawback lets you take one more trait.</p>' : ''}
      <div class="btn-row"><button class="btn small primary" data-pick-add="${i}">${have ? 'Remove it' : e.c === 'drawback' ? 'Take this drawback' : 'Add to my traits'}</button>
        <a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
function traitsSection(c) {
  const list = R.charTraits(c), dbs = R.drawbacks(c), slots = R.traitSlots(c), flags = R.traitFlags(c), free = R.adoptedFree(c);
  const card = (t) => {
    const p = (k) => `traits.#${t.id}.${k}`, counts = traitCountsText(t, c), mine = !t.c;
    return `<div class="sub-card feat-card${t.c === 'drawback' ? ' drawback' : ''}">
      <div class="head feat-head${mine ? '' : ' named'}">${mine ? textIn(p('n'), 'Trait', 'e.g. a trait from another book') : `<b class="grow">${esc(t.n)}</b><span class="tag">${esc(R.TRAIT_CATS[t.c])}</span>`}
        <button class="x" data-act="trait-remove" data-id="${t.id}" aria-label="Remove ${esc(t.n || 'trait')}">×</button></div>
      ${t.s ? `<p class="feat-sum">${esc(t.s)}</p>` : ''}
      ${mine ? '' : offNote(listEntry('traits', t.n))}
      ${counts ? `<p class="auto-note">✓ ${esc(counts)}</p>` : ''}
      ${t === free ? '<p class="auto-note">✓ Free with Adopted: not one of your usual traits</p>' : ''}
      ${traitChoiceField(c, t)}
      ${(flags[t.id] || []).map((f) => `<p class="hint warn-note">▲ ${esc(f)}</p>`).join('')}
      ${t.req ? `<p class="hint">Requirement: ${esc(t.req)}${t.c === 'region' ? ' (not checked)' : ''}</p>` : ''}
      ${mine || t.notes || ui.traitNote === t.id ? `<div class="grid gap-top">${textIn(p('notes'), 'Notes', mine ? 'what it does' : 'e.g. the skill you picked')}</div>` : ''}
      ${mine ? '' : `<p class="feat-links">${t.u ? `<a class="link" href="https://aonprd.com/${encodeURI(t.u)}" target="_blank" rel="noopener">Full rules ↗</a>` : ''}${t.notes || ui.traitNote === t.id ? '' : `${t.u ? ' · ' : ''}<button class="link" data-act="trait-note" data-id="${t.id}">Add a note</button>`}</p>`}
    </div>`;
  };
  return `<p class="calc">${list.length} trait${list.length === 1 ? '' : 's'} · you get ${slots}${dbs.length ? ` (2, +${dbs.length} for drawback${dbs.length === 1 ? '' : 's'})` : ''}${free ? ', plus a race trait with Adopted' : ''}</p>
    ${list.map(card).join('')}
    ${dbs.length ? `<h3 class="lib-h">Drawbacks</h3>${dbs.map(card).join('')}` : ''}
    <div class="btn-row"><button class="btn small primary" data-act="pick-open" data-list="traits" data-then="build">+ Add from the trait list</button>
    <button class="btn small" data-act="trait-add">+ Make your own</button></div>
    <p class="hint">Most characters start with two traits from different categories; taking a drawback earns one more. ✓ means the app counts it for you. ▲ flags what doesn’t fit the usual rules; it doesn’t stop you.</p>`;
}
const itemKind = (...ks) => (e) => ks.includes(e.k);
const godAxes = (e) => R.alignAxes(e.al);
const PICK_FILTERS = {
  deities: [['fits', 'Fits your alignment', (e) => { const a = R.alignAxes(char().alignment), b = godAxes(e); return !a || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 1; }],
    ['good', 'Good', (e) => godAxes(e)[1] === 1], ['neutral', 'Neutral', (e) => godAxes(e)[1] === 0], ['evil', 'Evil', (e) => godAxes(e)[1] === -1]],
  choices: [['mine', 'I qualify', (e) => !drawerState?.cslot || !R.choiceUnmet(char(), drawerState.cslot, e).length]],
  races: [['core', 'Core Rulebook', (e) => e.src.some((x) => x.startsWith('Core'))], ['any', '+2 to any ability', (e) => e.ab === 'any'],
    ['small', 'Small', (e) => e.size === 'S'], ['medium', 'Medium', (e) => e.size === 'M'], ['fast', '30 ft or faster', (e) => e.speed >= 30]],
  archetypes: [['fits', 'No clash with yours', (e) => !R.archClashWith(archClass(e), e).length],
    ['counted', 'Counted for you', (e) => (e.features || []).some((f) => f.fx || f.sw || f.uses || f.feat) || !!(e.csAdd || e.wp || e.prof || e.spd)]],
  traits: [['combat', 'Combat', traitCat('combat')], ['faith', 'Faith', traitCat('faith')], ['magic', 'Magic', traitCat('magic')],
    ['social', 'Social', traitCat('social')], ['race', 'Race', traitCat('race')], ['region', 'Regional', traitCat('region')],
    ['religion', 'Religion', traitCat('religion')], ['campaign', 'Campaign', traitCat('campaign')], ['drawback', 'Drawbacks', traitCat('drawback')],
    ['fits', 'Fits the usual rules', (e) => !traitWouldFlag(e).length], ['counted', 'Counted for you', traitCounted]],
  racealt: [['counted', 'Counted for you', (e) => !!(e.fx || e.sw || e.uses || e.prof || e.ranks || e.feat)]],
  items: [['armor', 'Armor', itemKind('armor')], ['shield', 'Shields', itemKind('shield')], ['gear', 'Gear', itemKind('gear', 'consumable')],
    ['ammo', 'Ammunition', itemKind('ammo')], ['poison', 'Poisons', itemKind('poison')], ['cursed', 'Cursed', itemKind('cursed')], ['artifact', 'Artifacts', (e) => !!e.art], ['wondrous', 'Wondrous', itemKind('wondrous')], ['ring', 'Rings', itemKind('ring')],
    ['rod', 'Rods & staves', itemKind('rod', 'staff')], ['magicarms', 'Magic armor', (e) => !!e.magic],
    ['bonus', 'Counted for you', (e) => !!(e.fx && e.fx.length)]],
  feats: [['Combat', 'Combat', featType('Combat')], ['General', 'General', featType('General')], ['Metamagic', 'Metamagic', featType('Metamagic')],
    ['Teamwork', 'Teamwork', featType('Teamwork')], ['Style', 'Style', featType('Style')], ['auto', 'Counted for you', (e) => !!(R.featRule(e.n) || e.fx || e.sw || e.ch)],
    ['race', 'My race', (e) => !!e.q?.race && R.raceCountsAs(char()).some((r) => e.q.race.includes(r))],
    ['mine', 'I qualify', (e) => waived(drawerState?.fslot, e) || !R.featUnmet(char(), D, e).length]],
  weapons: [['simple', 'Simple', (e) => e.p === 'simple'], ['martial', 'Martial', (e) => e.p === 'martial'], ['exotic', 'Exotic', (e) => e.p === 'exotic'],
    ['firearm', 'Firearms', (e) => e.p === 'firearm'], ['melee', 'Melee', (e) => e.c !== 'ranged' && e.p !== 'firearm'],
    ['ranged', 'Ranged', (e) => e.c === 'ranged' || e.p === 'firearm' || !!e.range], ['magic', 'Magic', (e) => e.k === 'magic'], ['artifact', 'Artifacts', (e) => !!e.art],
    ['mine', 'I’m proficient', (e) => R.isProficient(char(), e)]],
  spells: [...R.SPELL_LEVELS.map((L) => [`L${L}`, `Level ${L}`, (e) => spellLevelFor(e) === L]),
    ['save', 'No save', (e) => !R.spellHasSave(e.sv)], ['quick', 'Swift or immediate', (e) => /swift|immediate/i.test(e.ct || '')]],
  animals: [['core', 'Core Rulebook', (e) => e.src.some((x) => x.startsWith('Core'))], ['animal', 'Animals', (e) => e.type === 'animal'],
    ['vermin', 'Vermin', (e) => e.type === 'vermin'], ['plant', 'Plants', (e) => e.type === 'plant'],
    ['mount', 'Large (carries a Medium rider)', (e) => ['L', 'H'].includes(e.size) || ['L', 'H'].includes(e.adv?.size)],
    ['fly', 'Flies', (e) => /\bfly\b/.test(e.speed || '')], ['swim', 'Swims', (e) => /\bswim\b/.test(e.speed || '')]],
  familiars: [['core', 'Core Rulebook', (e) => e.src.some((x) => x.startsWith('Core'))], ['counted', 'Counted for you', (e) => !!e.fx],
    ['fly', 'Flies', (e) => /\bfly\b/.test(e.speed || '')], ['swim', 'Swims', (e) => /\bswim\b/.test(e.speed || '')]],
  eidolons: [],
  evolutions: [...[1, 2, 3, 4].map((n) => [`c${n}`, `${n} point${n > 1 ? 's' : ''}`, (e) => e.cost === n]),
    ['fits', 'Fits my eidolon now', (e) => evoFits(e)], ['counted', 'Counted for you', (e) => R.EVO_COUNTED.has(e.n)]],
  ucforms: [['biped', 'Biped', (e) => e.form === 'Biped'], ['quadruped', 'Quadruped', (e) => e.form === 'Quadruped'], ['serpentine', 'Serpentine', (e) => e.form === 'Serpentine'],
    ['good', 'Good', (e) => /good/i.test(e.align)], ['evil', 'Evil', (e) => /evil/i.test(e.align)]],
  ucevolutions: [...[1, 2, 3, 4].map((n) => [`c${n}`, `${n} point${n > 1 ? 's' : ''}`, (e) => e.cost === n]),
    ['fits', 'Fits my eidolon now', (e) => evoFits(e)], ['counted', 'Counted for you', (e) => R.EVO_COUNTED.has(e.n)]],
  arms: [['b1', '+1', (e) => e.b === 1], ['b2', '+2', (e) => e.b === 2], ['b3', '+3', (e) => e.b === 3], ['b4', '+4 or more', (e) => e.b >= 4],
    ['gp', 'Priced in gold', (e) => !e.b], ['auto', 'Counted for you', (e) => !!(e.dmg || e.keen || e.fx)]],
};
// ---------- Homebrew ----------
function homebrewRefresh(list) {
  if (DB_BASE[list]) DB[list] = withHomebrew(list);
  if (list === 'feats') featIndex = null;
  if (list === 'spells') SPELL_CLASSES = null;
}
// Open the editor for a new entry (e null) or one of the player's own. From a list, Cancel and Save go back to it.
function homebrewEdit(list, e) {
  const back = drawerState?.type === 'pick' ? { ...drawerState } : null;
  openDrawer({ type: 'hb', list, form: HB.formOf(list, e), editing: !!e, back });
  setTimeout(() => $('#hb-name')?.focus(), 50);
}
function homebrewDrawer() {
  const st = drawerState, f = st.form, what = HB.HB_LISTS[st.list];
  const opts = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}" ${String(v ?? '') === k ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const label = (t, inner) => `<label class="field"><span>${esc(t)}</span>${inner}</label>`;
  const field = ([k, t, kind, o]) => {
    const v = f[k] ?? '';
    if (kind === 'select') return label(t, `<select data-hb="${k}" data-hb-re>${opts(o, v)}</select>`);
    if (kind === 'chips') return `<div class="field"><span>${esc(t)}</span><div class="toolbar">${o.map((x) => `<button class="chip" data-hb-chip="${k}" data-v="${esc(x)}" aria-pressed="${(f[k] || []).includes(x)}">${esc(x)}</button>`).join('')}</div></div>`;
    if (kind === 'area') return label(t, `<textarea data-hb="${k}" rows="2" placeholder="${esc(o || '')}">${esc(v)}</textarea>`);
    if (kind === 'num') return label(t, `<input type="number" inputmode="decimal" data-hb="${k}" value="${esc(v)}">`);
    if (kind === 'ab') return `<div class="field"><span>${esc(t)}</span><div class="grid g3">${ABILITIES.map((a) => label(ABILITY_NAMES[a].slice(0, 3),
      `<input type="number" inputmode="numeric" min="0" data-hb="ab.${a}" value="${esc(f.ab?.[a] ?? 10)}">`)).join('')}</div></div>`;
    if (kind === 'fx') return `<div class="field"><span>${esc(t)}</span>${(f.fx || []).map((x, i) => `<div class="fx-line">
        ${label('Changes', `<select data-hb="fx.${i}.target">${opts(TARGET_LIST, x.target)}</select>`)}
        ${label('Bonus type', `<select data-hb="fx.${i}.type">${opts(TYPE_LIST, x.type)}</select>`)}
        <div class="field amt">${label('Amount', `<input type="number" inputmode="numeric" data-hb="fx.${i}.value" value="${esc(x.value)}">`)}</div>
        <button class="x" data-hb-fxdel="${i}" aria-label="Remove this bonus">×</button></div>`).join('')}
      <button class="link" data-hb-fxadd>+ Add a bonus</button></div>`;
    return label(t, `<input type="text" data-hb="${k}" value="${esc(v)}" placeholder="${esc(o || '')}" autocomplete="off">`);
  };
  const fields = HB.FIELDS[st.list].filter(([, , , , when]) => !when || when(f));
  return `<div class="grab"></div><h3>${st.editing ? `Edit ${esc(f.n || what.toLowerCase())}` : `Your own ${esc(what.toLowerCase())}`}</h3>
    <div class="hb-form">
      ${label('Name', `<input type="text" id="hb-name" data-hb="n" value="${esc(f.n || '')}" autocomplete="off">`)}
      ${fields.map(field).join('')}
    </div>
    <p class="hint">Bonuses here are counted for you, like a book entry’s. ${st.editing ? 'Characters that already have it keep the copy they took; take it again to get the changes.' : 'It joins the lists on this phone, with a Homebrew tag.'}</p>
    <div class="btn-row gap-top"><button class="btn primary" data-hb-save>Save</button><button class="btn ghost" data-hb-cancel>Cancel</button>
      ${st.editing ? `<button class="btn alt" data-hb-delete>Delete</button>` : ''}</div>`;
}
// Copy what's typed in the editor into its form (before any redraw).
function homebrewRead() {
  const f = drawerState.form;
  for (const el of $('#drawer').querySelectorAll('[data-hb]')) {
    const [k, a, b] = el.dataset.hb.split('.');
    if (k === 'ab') (f.ab = f.ab || {})[a] = el.value;
    else if (k === 'fx') f.fx[Number(a)][b] = el.value;
    else f[k] = el.value;
  }
}
function homebrewClick(e) {
  const st = drawerState, el = (a) => e.target.closest(`[${a}]`);
  let b;
  if ((b = el('data-hb-chip'))) {
    homebrewRead();
    const k = b.dataset.hbChip, v = b.dataset.v, l = st.form[k] || [];
    st.form[k] = l.includes(v) ? l.filter((x) => x !== v) : [...l, v]; renderDrawer(); return true;
  }
  if (el('data-hb-fxadd')) { homebrewRead(); st.form.fx = [...(st.form.fx || []), { target: 'ac', type: 'untyped', value: 1 }]; renderDrawer(); return true; }
  if ((b = el('data-hb-fxdel'))) { homebrewRead(); st.form.fx.splice(Number(b.dataset.hbFxdel), 1); renderDrawer(); return true; }
  if (el('data-hb-cancel')) { if (st.back) openDrawer(st.back); else closeDrawer(); return true; }
  if (el('data-hb-delete')) { homebrewDelete(st.list, st.form.hb, st.back); return true; }
  if (el('data-hb-save')) { homebrewSave(); return true; }
  return false;
}
async function homebrewSave() {
  homebrewRead();
  const st = drawerState, e = HB.cleanEntry(st.list, st.form);
  if (!e) { toast('Give it a name first.'); $('#hb-name')?.focus(); return; }
  const L = store.homebrew[st.list], i = L.findIndex((x) => x.hb === e.hb);
  if (i >= 0) L[i] = e; else L.push(e);
  homebrewRefresh(st.list); saveNow();
  const same = (DB_BASE[st.list] || []).some((x) => x.n.toLowerCase() === e.n.toLowerCase());
  await homebrewShow(st.list, e, st.back);
  render();
  toast(`${e.n} ${i >= 0 ? 'saved' : 'added to the list'}.${same ? ' ▲ The book list has one with this name too.' : ''}`);
}
// Back to the list, showing this entry open.
async function homebrewShow(list, e, back) {
  if (back) openDrawer({ ...back, loading: false }); else await openPicker(list, 'comp');
  await loadDb(list);
  if (drawerState?.type !== 'pick') return;
  Object.assign(drawerState, { q: e ? e.n : '', filters: [], sort: '', open: e ? DB[list].indexOf(e) : null, limit: PAGE });
  renderDrawer();
}
async function homebrewDelete(list, id, back) {
  const e = store.homebrew[list].find((x) => x.hb === id);
  if (!e) return;
  const yes = await ask({ title: `Delete ${e.n}?`, body: 'It leaves your homebrew on this phone. Characters that already took it keep their copy.',
    buttons: [{ label: 'Delete', value: true, cls: 'alt' }, { label: 'Keep it', value: false }] });
  if (yes) { store.homebrew[list] = store.homebrew[list].filter((x) => x.hb !== id); homebrewRefresh(list); saveNow(); render(); }
  if (back) openDrawer({ ...back, open: null, loading: false });
  if (yes) toast(`${e.n} deleted.`, 'Undo', () => {
    store.homebrew[list].push(e); homebrewRefresh(list); saveNow(); render();
    if (drawerState?.type === 'pick') renderDrawer();
  });
}
// The compendium (menu): the rules lists to browse, opened in the picker with then = 'comp'.
const COMP_LISTS = [['feats', 'Feats', 'What they do and need; ✓ the ones the app counts'], ['spells', 'Spells', 'Every class list, by level and school'],
  ['items', 'Gear & magic items', 'Armor, shields, gear, wondrous items, rings, rods and staves'], ['weapons', 'Weapons', 'Mundane and specific magic weapons'],
  ['arms', 'Weapon & armor special abilities', 'Flaming, keen, fortification…'], ['traits', 'Traits & drawbacks', 'By category'],
  ['races', 'Races', 'Ability scores, size, speed and racial traits'], ['archetypes', 'Archetypes', 'For every class, with what they replace'],
  ['choices', 'Class choices', 'Rage powers, talents, hexes, bloodlines, domains, mysteries…'],
  ['animals', 'Animal companions & mounts', 'Stats and their 4th- or 7th-level growth'], ['familiars', 'Familiars', 'What each one gives its master'],
  ['deities', 'Deities', 'Alignment, domains and favored weapon'], ['eidolons', 'Eidolon base forms', 'Biped, quadruped, serpentine and aquatic'], ['evolutions', 'Eidolon evolutions', 'What each costs and needs; ✓ the ones the app counts'],
  ['ucforms', 'Eidolon subtypes (Unchained)', 'Angel, demon, protean… with the forms each allows'], ['ucevolutions', 'Eidolon evolutions (Unchained)', 'The unchained list, with the subtypes each needs']];
// Sorting a list: [key, label, value (null = unknown, sorted last), what to show on each row].
const PAGE = 60;
const SIZE_ORDER = ['F', 'D', 'T', 'S', 'M', 'L', 'H', 'G', 'C'];
const at = (list, v) => { const i = list.indexOf(v); return i < 0 ? null : i; };
const priceGp = (t) => { const m = String(t || '').replace(/,/g, '').match(/([\d.]+)\s*(pp|gp|sp|cp)\b/i); return m ? Number(m[1]) * { pp: 10, gp: 1, sp: 0.1, cp: 0.01 }[m[2].toLowerCase()] : null; };
const diceAvg = (d) => { const m = String(d || '').match(/(\d+)d(\d+)/); return m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 : null; };
const lbs = (w) => (R.num(w) ? R.num(w) : null);
const bookOf = (e) => { const b = (e.src?.[0] || '').split(' ')[0]; return BOOK_NAMES[b] || b || null; };
const sizeSort = ['size', 'Size', (e) => at(SIZE_ORDER, e.size)];
const PICK_SORTS = {
  feats: [['type', 'Type', (e) => e.t[0] || null], ['book', 'Book', bookOf, bookOf]],
  spells: [['level', 'Level', (e) => spellLevelFor(e)], ['school', 'School', (e) => e.sch || null, (e) => e.sch]],
  items: [['price', 'Price', (e) => priceGp(e.cost), (e) => e.cost], ['weight', 'Weight', (e) => lbs(e.wt), (e) => (lbs(e.wt) ? `${e.wt} lb` : '')],
    ['cl', 'Caster level', (e) => (e.cl === undefined || e.cl === '' ? null : R.num(e.cl)), (e) => (e.cl ? `CL ${e.cl}` : '')], ['slot', 'Slot', (e) => itemSlot(e) || null], ['book', 'Book', bookOf, bookOf]],
  weapons: [['price', 'Price', (e) => priceGp(e.cost)], ['damage', 'Damage', (e) => diceAvg(e.dM)], ['weight', 'Weight', (e) => lbs(e.wt)],
    ['prof', 'Simple, martial, exotic', (e) => at(['simple', 'martial', 'exotic', 'firearm', 'special'], e.p)]],
  arms: [['price', 'Bonus, then price', (e) => (e.b ? e.b : e.gp ? 100 + e.gp / 1e6 : null)]],
  traits: [['cat', 'Category', (e) => R.TRAIT_CATS[e.c] || null]],
  races: [sizeSort, ['speed', 'Speed', (e) => e.speed ?? null], ['book', 'Book', bookOf, bookOf]],
  archetypes: [['class', 'Class', (e) => e.c || null], ['book', 'Book', bookOf, bookOf]],
  animals: [sizeSort, ['speed', 'Speed', (e) => R.num(e.spd) || null]],
  familiars: [sizeSort],
  evolutions: [['cost', 'Points', (e) => e.cost], ['lv', 'Summoner level', (e) => e.lv || 1, (e) => (e.lv ? `level ${e.lv}` : '')], ['book', 'Book', bookOf, bookOf]],
  ucevolutions: [['cost', 'Points', (e) => e.cost], ['lv', 'Summoner level', (e) => e.lv || 1, (e) => (e.lv ? `level ${e.lv}` : '')]],
};
for (const k of Object.keys(HB.HB_LISTS)) PICK_FILTERS[k].push(['hb', 'Homebrew', (e) => !!e.hb]);
const sortsFor = (list) => (PICK_SORTS[list] ? [['name', 'Name', (e) => e.n], ...PICK_SORTS[list]] : []);
function sortHits(hits, st) {
  const s = sortsFor(st.list).find((x) => x[0] === st.sort);
  if (!s) return hits;
  const dir = st.desc ? -1 : 1, gone = (v) => v === null || v === undefined || v === '' || Number.isNaN(v);
  return hits.map((e, i) => [s[2](e), i, e]).sort((a, b) => {
    if (gone(a[0]) || gone(b[0])) return gone(a[0]) - gone(b[0]) || a[1] - b[1];
    const d = typeof a[0] === 'number' && typeof b[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]));
    return d * dir || a[1] - b[1];
  }).map((x) => x[2]);
}
// The lists as loaded (DB_BASE) and with the player's homebrew after them (DB).
const DB_BASE = {};
const withHomebrew = (name) => [...DB_BASE[name], ...(store.homebrew?.[name] || [])];
async function loadDb(name) {
  if (DB[name]) return DB[name];
  if (name === 'eidolons' || name === 'evolutions') { DB_BASE[name] = name === 'eidolons' ? R.EIDOLON_FORMS : R.EVOLUTIONS; DB[name] = withHomebrew(name); return DB[name]; }
  if (name === 'ucforms' || name === 'ucevolutions') { DB_BASE[name] = name === 'ucforms' ? R.UC_EIDOLON_FORMS : R.UC_EVOLUTIONS; DB[name] = DB_BASE[name]; return DB[name]; }
  if (name === 'animals' || name === 'familiars') {
    DB_BASE[name] = (await import('./data/companions.js')).default[name];
    DB[name] = withHomebrew(name); return DB[name];
  }
  let list = (await import(`./data/${name}.js`)).default;
  if (name === 'racealt') return DB.racealt || [];
  if (name === 'weapons') list = list.filter((e) => ['light', 'one', 'two', 'ranged'].includes(e.c) || e.p === 'firearm');
  // Specific magic weapons join the weapon list; magic armor, shields and ammunition join the gear list.
  if (name === 'weapons' || name === 'items') {
    const arms = await loadDb('arms');
    list = [...list, ...arms.filter((e) => (name === 'weapons' ? e.k === 'magic' : e.magic))];
  }
  if (!DB[name]) { DB_BASE[name] = list; DB[name] = withHomebrew(name); }
  if (name === 'feats' && !featsReady) { featsReady = true; featIndex = null; recalc(); }
  return DB[name];
}
// The rules text and standard attributes (tools/attributes.md) of each list, from data/text/*.js (tools/ship_rules.py):
// loaded the first time a list is opened, as {key: [text, attributes or 0, {part name: [text, attributes or 0]}]}.
const RULES = {}, RULES_WAIT = {};
const RULES_FILE = { feats: 'feats', spells: 'spells', traits: 'traits', weapons: 'weapons', items: 'items', arms: 'arms', choices: 'choices',
  archetypes: 'archetypes', races: 'races', racealt: 'races', animals: 'animals', evolutions: 'evolutions', ucevolutions: 'evolutions' };
function loadRulesFile(f) {
  if (!RULES_WAIT[f]) {
    RULES_WAIT[f] = import('./data/text/index.js').then((m) => import(`./data/text/${f}.js?h=${m.default[f] || ''}`))
      .then((m) => { RULES[f] = m.default; }, () => { RULES[f] = {}; delete RULES_WAIT[f]; });
  }
  return RULES_WAIT[f];
}
// Weapons and gear also hold the specific magic arms, whose text is in the arms file.
const loadRules = (list) => (RULES_FILE[list] ? Promise.all([loadRulesFile(RULES_FILE[list]), ...(['weapons', 'items'].includes(list) ? [loadRulesFile('arms')] : [])]) : Promise.resolve());
const rulesReady = (list) => !RULES_FILE[list] || (!!RULES[RULES_FILE[list]] && (!['weapons', 'items'].includes(list) || !!RULES.arms));
const stripVariant = (n) => n.replace(/\s*(\+\d+|\([^)]*\))\s*$/, '');
// An entry's rules: {t: text, a: attributes or null, parts: {name: [text, attributes]} or null}, or null when there is none.
function rulesFor(list, e) {
  if (!e || e.hb || !RULES_FILE[list]) return null;
  const f = list !== 'arms' && DB_BASE.arms?.includes(e) ? 'arms' : RULES_FILE[list], T = RULES[f];
  if (!T) return null;
  let r;
  if (list === 'racealt') { const p = T[char().raceInfo?.n]?.[2] || {}; r = p[e.n] || p[Object.keys(p).find((k) => R.traitKey(k) === R.traitKey(e.n))]; return r ? { t: r[0], a: r[1] || null, parts: null } : null; }
  const key = f === 'choices' || f === 'arms' ? `${e.k}|${e.n}` : f === 'archetypes' ? `${e.c}|${e.n}` : list === 'ucevolutions' ? `${e.n} (Unchained)` : e.n;
  r = T[key] || (f === 'items' ? T[stripVariant(key)] || T[stripVariant(stripVariant(key))] : null);
  return r ? { t: r[0], a: r[1] || null, parts: r[2] || null } : null;
}
// Its attributes, with those of its parts (an archetype's features, a domain's powers, a race's traits); spells take
// their action and save from the spell line.
function rulesAttrs(list, e) {
  const r = rulesFor(list, e), out = [];
  if (r?.a) out.push(r.a);
  for (const p of Object.values(r?.parts || {})) if (p[1]) out.push(p[1]);
  if (list === 'spells') {
    const ct = String(e.ct || '').toLowerCase();
    out.push({ act: /full.round/.test(ct) ? 'full' : /standard/.test(ct) ? 'standard' : /swift/.test(ct) ? 'swift' : /immediate/.test(ct) ? 'immediate' : /move/.test(ct) ? 'move' : '',
      sv: R.spellHasSave(e.sv) ? { s: '' } : null });
  }
  return out;
}
const RULE_FILTERS = [['r-std', 'Standard action', (a) => a.act === 'standard'], ['r-quick', 'Swift or immediate', (a) => a.act === 'swift' || a.act === 'immediate'],
  ['r-use', 'Uses per day', (a) => !!a.use], ['r-save', 'Foe saves', (a) => !!a.sv], ['r-cond', 'Causes a condition', (a) => !!a.cond?.length]];
const ruleHas = (list, e, f) => rulesAttrs(list, e).some(f);
const rulesPlain = (list, e) => { const r = rulesFor(list, e); return r ? `${r.t} ${Object.entries(r.parts || {}).map(([n, p]) => `${n} ${p[0]}`).join(' ')}` : ''; };
function rulesChips() {
  const st = drawerState;
  if (!RULES_FILE[st.list]) return '';
  if (!rulesReady(st.list)) return '<p class="hint" style="margin:8px 0 0">Loading the rules text…</p>';
  const all = DB[st.list] || [];
  // Only the filters that find something in this list (spells don't count uses, for one).
  const chips = RULE_FILTERS.filter(([k, , f]) => st.filters.includes(k) || all.some((e) => ruleHas(st.list, e, f)));
  return `<p class="hint" style="margin:10px 0 4px">From the rules text</p><div class="toolbar">${[...chips, ['r-text', 'Search the full text']]
    .map(([k, t]) => `<button class="chip" data-pick-filter="${k}" aria-pressed="${st.filters.includes(k)}">${t}</button>`).join('')}</div>`;
}
const SAVE_NAMES = { fort: 'Fort', ref: 'Reflex', will: 'Will' };
function attrTags(a) {
  if (!a) return '';
  const tag = (t, cls = '') => `<span class="rtag ${cls}">${esc(t)}</span>`, out = [];
  if (a.act) out.push(tag(a.act === 'full' ? 'Full-round action' : a.act === 'none' ? 'Always on' : `${cap1(a.act)} action`, 'b'));
  if (a.use?.t) out.push(tag(cap1(a.use.t), 'b'));
  if (a.sv?.s) out.push(tag(`${SAVE_NAMES[a.sv.s]}${a.sv.e ? ' ' + a.sv.e : ' save'}${a.dc ? ` · DC ${typeof a.dc === 'number' ? a.dc : cap1(a.dc)}` : ''}`, 'b'));
  else if (a.dc) out.push(tag(`DC ${typeof a.dc === 'number' ? a.dc : cap1(a.dc)}`, 'b'));
  if (a.atk) out.push(tag({ mt: 'Melee touch', rt: 'Ranged touch', m: 'Melee attack', r: 'Ranged attack' }[a.atk] || a.atk, 'b'));
  for (const c of a.cond || []) out.push(tag(cap1(c), 'o'));
  if (a.rng) out.push(tag(typeof a.rng === 'number' ? `${a.rng} ft` : cap1(a.rng)));
  if (a.area) out.push(tag(a.area));
  if (a.dur) out.push(tag(a.dur));
  if (a.ends?.length) out.push(tag(`Ends ${a.ends.join(', ')}`));
  return out.length ? `<div class="rtags">${out.join('')}</div>` : '';
}
// Rules text as paragraphs, labels ("Benefit:") in bold and the searched words marked.
function rulesHtml(t, words) {
  const mark = (h) => (words.length ? h.replace(new RegExp(`(${words.map((w) => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi'), '<mark>$1</mark>') : h);
  return t.split(/\n+/).filter((x) => x.trim()).map((x) => {
    const m = x.match(/^((?:Prerequisites?|Benefits?|Normal|Special|Note|Requirements?|Construction|Description|Completion Benefit|Goal|Combat Trick[^:]{0,60}?)\s*):\s*/);
    return `<p>${m ? `<b>${esc(m[1].trim())}:</b> ${mark(esc(x.slice(m[0].length)))}` : mark(esc(x))}</p>`;
  }).join('');
}
function rulesBlock(list, e) {
  if (!RULES_FILE[list] || e.hb) return '';
  if (!rulesReady(list)) return '<p class="hint">Loading the rules text…</p>';
  const r = rulesFor(list, e);
  if (!r) return '';
  const st = drawerState, words = st.filters.includes('r-text') ? st.q.toLowerCase().split(/\s+/).filter(Boolean) : [];
  const parts = Object.entries(r.parts || {});
  const hit = (t) => words.length && words.some((w) => t.toLowerCase().includes(w));
  return `${attrTags(r.a)}${r.t ? `<details class="rules"${hit(r.t) ? ' open' : ''}><summary>Rules text</summary><div class="rules-text">${rulesHtml(r.t, words)}</div></details>` : ''}
    ${parts.length ? `<details class="rules"${parts.some(([n, p]) => hit(n + ' ' + p[0])) ? ' open' : ''}><summary>${list === 'archetypes' ? 'Each feature' : list === 'races' ? 'Racial traits' : 'Its powers'}, in full (${parts.length})</summary>
      <div class="rules-text">${parts.map(([n, p]) => `<h4>${esc(n)}</h4>${attrTags(p[1])}${rulesHtml(p[0], words)}`).join('')}</div></details>` : ''}`;
}
async function openPicker(list, then, slot = '', target = null) {
  openDrawer({ type: 'pick', list, then, q: '', filters: [], open: null, loading: true, slot, target });
  // A race's alternate traits: a small list made from the race list.
  if (list === 'racealt') DB.racealt = ((await loadDb('races')).find((e) => e.n === char().raceInfo?.n)?.alt || []);
  await loadDb(list);
  loadRules(list).then(() => {
    const st = drawerState;
    if (st?.type !== 'pick' || st.list !== list || st.loading) return;
    if ($('#pick-rules')) $('#pick-rules').innerHTML = rulesChips();
    if ($('#pick-list')) $('#pick-list').innerHTML = pickList();
  });
  if (drawerState?.type === 'pick' && list === 'feats' && target?.featSlot) {
    drawerState.fslot = target.featSlot === 'extra' ? null : featSlotsNow(char()).find((s) => s.key === target.featSlot) || null;
    drawerState.featOnly = R.slotLimited(drawerState.fslot);
  }
  if (drawerState?.type === 'pick' && list === 'choices') {
    drawerState.cslot = choiceSlotFor(target); drawerState.parentOnly = true;
    // A cleric's or inquisitor's domain, or a warpriest's blessing: the deity's own first (the chip turns it off).
    const cl = char().classes.find((x) => x.id === drawerState.cslot?.cls);
    if (R.deityOf(char()) && R.DEITY_CLASSES.includes(cl?.preset) && drawerState.cslot.kinds.some((k) => ['domain', 'subdomain', 'blessing'].includes(k))) drawerState.filters = ['mine'];
  }
  if (drawerState?.type === 'pick' && list === 'spells') drawerState.cls = R.spellClass(targetCaster(target) || {}, char(), spellClasses());
  if (drawerState?.type === 'pick') { drawerState.loading = false; renderDrawer(); setTimeout(() => $('#pick-q')?.focus(), 50); }
}
const CAT_NAMES = { light: 'Light', one: 'One-handed', two: 'Two-handed', ranged: 'Ranged' };
function weaponLine(e) {
  const dice = D.size.key === 'S' ? e.dS : e.dM;
  return [dice, e.crit, e.type, e.range ? e.range + ' ft' : '', e.wt ? e.wt + ' lb' : '', e.cost, e.src[0].split(' ')[0]].filter(Boolean).join(' · ');
}
// Races
const SIZE_NAME = (k) => R.SIZES.find((x) => x.key === k)?.name || k;
const abText = (ab) => Object.entries(ab).map(([a, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${ABILITY_NAMES[a].slice(0, 3)}`).join(', ');
const raceAbText = (c) => abText(R.raceAb(c));
const entryAbText = (e) => (e.ab === 'any' ? '+2 to one ability of your choice' : abText(e.ab || {}));
function traitTags(t) {
  return [t.fx?.length ? '✓ counted' : '', ...(t.sw || []).map((w) => `switch: ${w.n}`), t.uses ? `${t.uses}/day counter` : '',
    t.prof?.length ? '✓ proficiency' : '', t.ranks ? `+${t.ranks} skill rank per level` : '', t.feat ? `+${t.feat} feat` : ''].filter(Boolean);
}
const tagsHtml = (t) => traitTags(t).map((x) => `<span class="tag">${esc(x)}</span>`).join(' ');
// Does an alternate trait replace this trait? 'ability' and 'languages' stand for the traits the card shows on its own lines.
const replacesTrait = (a, key) => (a.rep || []).some((x) => R.traitKey(x) === key || (key === 'ability' && /ability score/i.test(x)));
// Sheets keep their own copy of each archetype; on start, bring those copies up to date with the list, so fixes to the
// archetype data reach characters made before them.
async function refreshArchetypes() {
  if (!store.characters.some((c) => (c.classes || []).some((cl) => cl.arch?.length))) return;
  const by = new Map((await loadDb('archetypes')).map((e) => [e.k, e]));
  let changed = false;
  for (const c of store.characters) {
    let mine = false;
    for (const cl of c.classes || []) cl.arch = (cl.arch || []).map((a) => {
      const e = by.get(a.k), b = e && R.archFromEntry(e);
      if (!b || JSON.stringify(b) === JSON.stringify(a)) return a;
      mine = true; return b;
    });
    if (mine) { R.syncClasses(c); changed = true; }
  }
  if (changed) { save(); recalc(); render(); }
}
// A sheet keeps its own copy of its race's traits. When the list gains a switch (0.45: Stonecunning, Greed…) or a switch
// changes, bring the copies, and the switches made from them, up to date.
async function refreshRaces() {
  if (!store.characters.some((c) => c.raceInfo?.n)) return;
  const by = new Map((await loadDb('races')).map((e) => [e.n, e]));
  let changed = false;
  for (const c of store.characters) {
    const e = c.raceInfo?.n && by.get(c.raceInfo.n);
    if (!e) continue;
    let mine = false;
    for (const t of c.raceInfo.traits || []) {
      const src = (t.alt ? e.alt : e.traits)?.find((x) => x.n === t.n);
      if (!src) continue;
      const fresh = R.newTrait(src);
      for (const f of ['fx', 'sw']) if (JSON.stringify(fresh[f]) !== JSON.stringify(t[f])) { t[f] = fresh[f]; mine = true; }
      for (const w of t.sw) {
        const b = c.buffs.find((x) => x.fromRace === `${R.traitKey(t.n)}|${w.n}`), fx = w.fx.map(([target, value, type]) => ({ target, value, type }));
        if (b && JSON.stringify(b.effects) !== JSON.stringify(fx)) { b.effects = fx; mine = true; }
      }
    }
    if (mine) { R.syncRace(c); changed = true; }
  }
  if (changed) { save(); recalc(); render(); }
}
let racesLoading = false;
const raceNameList = () => {
  if (DB.races) return DB.races.map((e) => e.n).sort();
  if (!racesLoading) { racesLoading = true; loadDb('races').then(() => { racesLoading = false; render(); }); }
  return null;
};
function raceAlts(r) {
  if (DB.races) return DB.races.find((e) => e.n === r.n)?.alt || [];
  if (!racesLoading) { racesLoading = true; loadDb('races').then(() => { racesLoading = false; render(); }); }
  return [];
}
const swapBtn = (alts, key, name) => (alts.some((a) => replacesTrait(a, key))
  ? `<button class="btn small" data-act="alt-pick" data-trait="${esc(key)}" data-name="${esc(name)}" aria-label="Swap ${esc(name)} for an alternate trait">Swap</button>` : '');
function raceBlock(c) {
  const r = c.raceInfo;
  if (!r) return `<div class="grid g2 gap-top">${textIn('race', 'Race', 'e.g. Half-elf')}
      <div class="field" style="justify-content:end"><button class="btn small primary" data-act="race-pick">Choose from the race list</button></div></div>`;
  const dual = r.ab === 'any' && r.traits.some((t) => !t.off && R.traitKey(t.n) === 'dual talent');
  const anyGone = r.ab === 'any' && !dual && r.traits.some((t) => t.alt && !t.off && t.rep.some((x) => /one ability score/i.test(x)));
  const pickList = [['', 'Choose…'], ...AB_LIST];
  const alts = raceAlts(r), gone = (key) => r.traits.some((x) => x.alt && !x.off && replacesTrait(x, key));
  const traits = r.traits.map((t) => `<div class="trait-line ${t.off ? 'off' : ''}">
      <div class="grow"><b>${t.off ? `<s>${esc(t.n)}</s>` : esc(t.n)}</b>${t.alt ? ' <span class="muted">(alternate)</span>' : ''}
        <div class="muted">${t.off ? `Swapped out for ${esc(r.traits.filter((x) => x.alt && x.rep.some((y) => R.traitKey(y) === R.traitKey(t.n))).map((x) => x.n).join(', '))}` : esc(t.s || '')}</div>
        ${t.off ? '' : `<div>${tagsHtml(t)}</div>`}</div>
      ${t.alt ? `<button class="x" data-act="alt-out" data-id="${esc(R.traitKey(t.n))}" aria-label="Swap ${esc(t.n)} back out">×</button>`
        : t.off ? '' : swapBtn(alts, R.traitKey(t.n), t.n)}</div>`).join('');
  const abLine = r.ab === 'any' ? '+2 to one ability' : abText(r.ab);
  const lineSwap = (key, label, text) => (alts.some((a) => replacesTrait(a, key)) && !gone(key) ? `<div class="trait-line"><div class="grow"><b>${esc(label)}</b>
      <div class="muted">${esc(text)}</div></div>${swapBtn(alts, key, label)}</div>` : '');
  return `<div class="sub-card race-card gap-top">
    <div class="head" style="align-items:center"><div class="grow"><b>${esc(r.n)}</b>
      <div class="muted">${esc([r.ab === 'any' ? '' : abText(r.ab), SIZE_NAME(r.size), `${r.speed} ft${r.steady ? ', armor and load never slow it' : ''}`].filter(Boolean).join(' · '))}</div></div>
      <button class="btn small" data-act="race-pick">Change</button>
      <button class="x" data-act="race-clear" aria-label="Take the race off the list">×</button></div>
    ${offNote(listEntry('races', r.n))}
    ${r.ab === 'any' && !anyGone ? `<div class="grid g2 gap-top">${selectIn('raceInfo.pick', dual ? '+2 to (first)' : '+2 to one ability', { list: pickList })}
      ${dual ? selectIn('raceInfo.pick2', '+2 to (second)', { list: pickList }) : '<div></div>'}</div>
      <p class="hint" style="margin:4px 0 0">If the scores you typed already include this +2, lower that score by 2.</p>` : ''}
    ${r.lang && !lineSwap('languages', 'Languages', r.lang) ? `<p class="muted" style="margin:8px 0 0">Languages: ${esc(r.lang)}${r.langMore ? `. With high Intelligence: ${esc(r.langMore)}` : ''}</p>` : ''}
    <div class="trait-list gap-top">${lineSwap('ability', 'Ability scores', abLine)}${traits}${lineSwap('languages', 'Languages', `${r.lang}${r.langMore ? `. With high Intelligence: ${r.langMore}` : ''}`)}</div>
    <div class="btn-row gap-top"><button class="btn small" data-act="alt-pick">All alternate traits</button>
      ${r.u ? `<a class="btn small" href="https://aonprd.com/${encodeURI(r.u)}" target="_blank" rel="noopener">Full rules ↗</a>` : ''}</div>
  </div>`;
}
function racePickRow(e, i, open) {
  const cur = char().raceInfo?.n === e.n;
  const books = e.src.map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ' p. ' + pg : ''}`; }).join(' · ');
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc([entryAbText(e), SIZE_NAME(e.size), e.speed + ' ft'].join(' · '))}</small></span>${cur ? '<span class="tag">✓ yours</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      ${e.traits.map((t) => `<div><b>${esc(t.n)}</b> <span class="muted">${esc(t.s || '')}</span></div>`).join('')}
      ${e.lang ? `<p class="muted" style="margin:6px 0 0">Languages: ${esc(e.lang)}</p>` : ''}
      <p class="muted">${esc(books)}${e.alt?.length ? ` · ${e.alt.length} alternate traits` : ''}</p>
      <div class="btn-row"><button class="btn small primary" data-pick-add="${i}">${cur ? 'Start over with this race' : 'Choose this race'}</button>
        <a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
const targetClass = (t) => char().classes.find((x) => x.id === t?.cls) || null;
// The class an archetype goes on: the picker's class, or in the compendium the character's class of that kind.
const archClass = (e) => (drawerState?.then === 'comp' ? char().classes.find((x) => x.preset === e.c) || char().classes.find((x) => R.archFits(e, x.preset, DB.archetypes)) || null : targetClass(drawerState?.target));
const archClassName = (k) => R.CLASSES[k]?.name || cap(k);
function archPickRow(e, i, open) {
  const comp = drawerState.then === 'comp', cl = archClass(e), have = (cl?.arch || []).some((a) => a.k === e.k), clash = have ? [] : R.archClashWith(cl, e), miss = R.archMissing(cl, e), raceOff = R.archOtherRace(char(), e);
  const books = e.src.map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ' p. ' + pg : ''}`; }).join(' · ');
  const reps = (e.rep || []).map((r) => `${r.n.replace(/\s*\((ex|su|sp)\)/i, '')}${r.at ? ` (${r.at.map(ordinal).join(', ')})` : ''}${r.alt ? ' (changed)' : ''}`);
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc((comp ? archClassName(e.c) + ' · ' : '') + (e.s || (reps.length ? 'Replaces ' + reps.join(', ') : '')))}</small></span>${have ? '<span class="tag">✓ yours</span>' : clash.length ? '<span class="tag warn">▲ clash</span>' : raceOff ? '<span class="tag warn">▲ other race</span>' : miss.length ? '<span class="tag warn">▲ unchained</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${reps.length || e.repText?.length ? `Replaces or changes <b>${esc([...reps, ...(e.repText || [])].join(', '))}</b>` : 'Replaces nothing'}</p>
      ${raceOff ? `<p class="clash">▲ A racial archetype for ${esc(R.titleCase(e.race))} characters. Allowed here, but check with your GM.</p>` : ''}
      ${miss.length ? `<p class="clash">▲ Written for the original ${esc(archClassName(e.c))}: the unchained class has no ${esc(miss.map((n) => n.replace(/\s*\((ex|su|sp)\)/i, '')).join(', '))}. Allowed here, but check with your GM.</p>` : ''}
      ${clash.map((x) => `<p class="clash">▲ Clashes with your ${esc(x.a)} over ${esc(x.n.map((n) => n.replace(/\s*\((ex|su|sp)\)/i, '')).join(', '))}. Allowed here, but check with your GM.</p>`).join('')}
      ${(e.features || []).map((f) => `<div><b>${esc(f.n)}</b> <span class="muted">${ordinal(f.lv?.[0] || 1)}${f.s ? ' · ' + esc(f.s) : ''}</span></div>`).join('')}
      <p class="muted">${esc(books)}</p>
      <div class="btn-row">${cl ? `<button class="btn small primary" data-pick-add="${i}">${have ? 'Take it off' : `Add to ${esc(cl.name || 'the class')}`}</button>`
        : `<span class="hint">For ${esc(archClassName(e.c))}: ${esc(char().name || 'this character')} has no levels in it.</span>`}
        <a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
function altPickRow(e, i, open) {
  const r = char().raceInfo, have = r?.traits.some((t) => R.traitKey(t.n) === R.traitKey(e.n));
  const books = e.src.map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ' p. ' + pg : ''}`; }).join(' · ');
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(e.s || '')}</small></span>${have ? '<span class="tag">✓ yours</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${e.rep.length ? `Replaces <b>${esc(e.rep.join(', '))}</b>` : 'Replaces nothing'}${e.mod ? ' (changes it)' : ''}</p>
      <div>${tagsHtml(e)}</div>
      <p class="muted">${esc(books)}</p>
      <div class="btn-row"><button class="btn small primary" data-pick-add="${i}">${have ? 'Swap it back out' : 'Swap it in'}</button>
        <a class="btn small" href="https://aonprd.com/${encodeURI(r?.u || '')}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
async function chooseRace(e, before) {
  const c = char(), info = R.raceFromEntry(e);
  closeDrawer();
  let included = false;
  const typed = ABILITIES.some((a) => R.num(c.abilities[a].base) !== 10);
  if (!c.raceInfo && typed && info.ab !== 'any' && Object.keys(info.ab).length) {
    included = await ask({ title: `Do your scores already include the ${e.n} adjustments?`,
      body: `${esc(abText(info.ab))}. If they do, they come back out of the scores you typed, so they aren’t counted twice.`,
      buttons: [{ label: 'Yes, they’re included', value: true, cls: 'primary' }, { label: 'No, add them', value: false }] });
    if (included === null) return;
  }
  // +2 to any one ability: ask where it went if the scores were typed in with it.
  let anyPick = '';
  if (!c.raceInfo && typed && info.ab === 'any') {
    anyPick = await ask({ title: `Is your ${e.n} +2 already in the scores you typed?`,
      body: 'Pick the ability that got it, and it comes back out of that score so it isn’t counted twice. Otherwise choose where it goes on the Build page.',
      buttons: [...ABILITIES.map((a) => ({ label: `${ABILITY_NAMES[a]} has it`, value: a })), { label: 'Not in my scores yet', value: 'none', cls: 'primary' }] });
    if (anyPick === null) return;
  }
  // Extra skill ranks per level from the race (human Skilled): ask if the typed-in extra ranks already count them.
  const perLevel = info.traits.reduce((t, x) => t + x.ranks, 0) * D.level;
  let rankFix = false;
  if (perLevel && R.num(c.extraRanks) >= perLevel && !(c.raceInfo && R.raceTraits(c).some((x) => x.ranks))) {
    rankFix = await ask({ title: `Do your extra skill ranks (${R.num(c.extraRanks)}) include the ${e.n} ranks?`,
      body: `${e.n}s get ${perLevel} at your level, now counted for you. If your extra ranks already include them, they come back out.`,
      buttons: [{ label: `Yes, take ${perLevel} out`, value: true, cls: 'primary' }, { label: 'No, keep them', value: false }] });
    if (rankFix === null) return;
  }
  R.setRace(c, info, included);
  if (anyPick && anyPick !== 'none') { c.raceInfo.pick = anyPick; c.abilities[anyPick].base = R.num(c.abilities[anyPick].base) - 2; }
  if (rankFix) c.extraRanks = R.num(c.extraRanks) - perLevel;
  touched(); render();
  toast(`${e.n}: ${SIZE_NAME(info.size)}, ${info.speed} ft.${info.ab === 'any' && !c.raceInfo.pick ? ' Choose where the +2 goes on the Build page.' : ''}`, 'Undo', () => restoreChar(before));
}

// Spells
const cap = (t) => t.replace(/\b\w/g, (m) => m.toUpperCase());
const targetCaster = (t) => (t ? char().casters.find((k) => k.id === t.id) : null);
// Class names the spell list knows (wizard, skald, warpriest…).
let SPELL_CLASSES = null;
const spellClasses = () => SPELL_CLASSES || (SPELL_CLASSES = DB.spells ? [...new Set(DB.spells.flatMap((e) => Object.keys(e.lv)))] : []);
const spellLevelFor = (e) => (drawerState?.cls && e.lv[drawerState.cls] !== undefined ? e.lv[drawerState.cls] : Math.min(...Object.values(e.lv)));
const levelsText = (lv) => Object.entries(lv).map(([c, n]) => `${c} ${n}`).join(', ');
// In the compendium a spell goes to one of the character's casters whose class list has it (the chosen list first).
function compCaster(e) {
  const c = char(), known = spellClasses(), want = drawerState?.cls;
  const all = (c.casters || []).map((k) => ({ k, cls: R.spellClass(k, c, known) })).filter((x) => x.cls && e.lv[x.cls] !== undefined);
  return all.find((x) => x.cls === want) || all[0] || null;
}
function spellPickRow(e, i, open) {
  const L = spellLevelFor(e), comp = drawerState.then === 'comp', to = comp ? compCaster(e) : null;
  const books = e.src.map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ' p. ' + pg : ''}`; }).join(' · ');
  const line = (label, v) => (v ? `<div><span class="muted">${label}</span> ${esc(v)}</div>` : '');
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(e.s || e.sch)}</small></span><span class="tag">${L === 0 ? 'Cantrip' : 'Level ' + L}</span></button>
    ${open ? `<div class="pick-body spell-facts">
      ${line('School', e.sch)}${line('Casting', [e.ct, e.comp].filter(Boolean).join(' · '))}${line('Range', e.rng)}${line(cap((e.area || '').split(':')[0] || 'Area'), (e.area || '').split(': ').slice(1).join(': '))}
      ${line('Duration', e.dur)}${line('Save', [e.sv, e.sr ? 'spell resistance ' + e.sr : ''].filter(Boolean).join(' · '))}
      ${line('Levels', levelsText(e.lv))}
      <p class="muted">${esc(books)}</p>
      <div class="btn-row">${!comp ? `<button class="btn small primary" data-pick-add="${i}">Add at level ${L}</button>`
        : to ? `<button class="btn small primary" data-pick-add="${i}">Add to ${esc(to.k.name || cap(to.cls))} at level ${e.lv[to.cls]}</button>`
        : `<span class="hint">None of ${esc(char().name || 'this character')}’s spellcasting classes has it.</span>`}
        <a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
// What the Daily tab shows when a spell is tapped: its details worked out at your caster level, and your notes.
function spellDetail(k, sp, K) {
  const d = sp.d || {}, l = K.levels[R.num(sp.level)] || {}, path = `casters.#${k.id}.spells.#${sp.id}.notes`;
  const line = (label, v) => (v ? `<div><span class="muted">${label}</span> ${v}</div>` : '');
  const save = d.sv ? `${esc(d.sv)}${R.spellHasSave(d.sv) ? ` · <b>DC ${l.dc}</b>` : ''}` : '';
  const area = (d.area || '').split(': ');
  return `<div class="spell-facts">
    ${d.s ? `<p>${esc(d.s)}</p>` : ''}
    ${line('Casting', esc([d.ct, d.comp].filter(Boolean).join(' · ')))}
    ${line('Range', d.rng ? `<b>${esc(R.spellRange(d.rng, K.cl))}</b>` : '')}
    ${line(esc(cap(area[0] || '')), esc(area.slice(1).join(': ')))}
    ${line('Duration', d.dur ? `<b>${esc(R.spellDuration(d.dur, K.cl))}</b>${R.spellDuration(d.dur, K.cl) !== d.dur ? ` <span class="muted">(${esc(d.dur)})</span>` : ''}` : '')}
    ${line('Save', [save, d.sr ? `spell resistance ${esc(d.sr)}` : ''].filter(Boolean).join(' · '))}
    ${diceMode() !== 'off' ? `<div class="btn-row"><button class="btn small ghost" data-act="conc" data-k="${k.id}" data-l="${R.num(sp.level)}">Concentration</button></div>` : ''}
    ${diceMode() !== 'off' && spellR(sp) ? `<div><button class="btn small" data-act="spell-roll" data-k="${k.id}" data-id="${sp.id}">${spellR(sp).k === 'heal' ? 'Roll healing' : spellR(sp).k === 'temp' ? 'Roll temp HP' : 'Roll damage'}</button></div>` : ''}
    ${line('School', esc(d.sch || ''))}
    ${!sp.d ? `<p class="hint" style="margin:0">Not from the spell list, so no details. Add it from the list in Edit to get them.</p>` : ''}
    <div class="grid gap-top">${textIn(path, 'My notes', 'targets, tactics, reminders')}</div>
    ${d.u ? `<a class="link" href="https://aonprd.com/${encodeURI(d.u)}" target="_blank" rel="noopener">Full rules ↗</a>` : ''}
  </div>`;
}
// A prepared spell with metamagic on it (0.81): "Empowered Fireball", and a line saying its own level and DC.
const mmWords = (k, sp) => (k.style === 'prepared' ? R.spellSlot(char(), sp).mm.map(R.mmWord).join(' ') : '');
function mmLine(k, sp, K) {
  const s = R.spellSlot(char(), sp);
  if (!s.mm.length) return '';
  const own = `${ordN(s.own)}-level spell${s.real > s.own ? ` heightened to ${ordN(s.real)}` : ''}`;
  const rest = s.mm.filter((n) => !/^heighten/i.test(n)).map((n) => n.replace(/ spell$/i, ''));
  return `<small class="mm-line">${own[0].toUpperCase() + own.slice(1)}${rest.length ? ` + ${rest.join(', ')}` : ''}${s.lineage ? ' (a level less: Magical Lineage)' : ''} · DC ${K.levels[s.real]?.dc ?? '–'}</small>`;
}
const spellName = (k, sp) => `<button class="spell-name" data-act="spell-open" data-id="${sp.id}" aria-expanded="${ui.spellOpen === sp.id}">${esc([mmWords(k, sp), sp.name || 'Unnamed spell'].filter(Boolean).join(' '))}</button>${offTag(listEntry('spells', sp.name))}`;
// Spells typed in before the list existed get their details when the name matches exactly.
function fillSpellDetails(c) {
  const todo = (c.casters || []).flatMap((k) => k.spells.filter((sp) => !sp.d && sp.name));
  if (!todo.length) return;
  if (!DB.spells) { loadDb('spells').then(() => { if (fillSpellDetails(char()) !== false) render(); }); return false; }
  let n = 0;
  for (const sp of todo) {
    const e = DB.spells.find((x) => x.n.toLowerCase() === sp.name.trim().toLowerCase());
    if (e) { sp.d = R.spellDetails(e); n++; }
  }
  if (n) touched();
}

// Magic weapons and armor
// The weapon or armor a special-ability picker adds to.
const targetThing = (t) => (t ? (t.kind === 'attack' ? char().attacks : char().gear).find((x) => x.id === t.id) : null);
// Where an ability can go: weapon abilities on weapons (melee or ranged ones only, when the list says so), armor ones on armor or shields.
function propFits(e, t) {
  const x = targetThing(t);
  if (!x) return true;
  if (t.kind === 'attack') return e.k === 'wprop' && (!e.on || e.on === 'any' || e.on === (x.kind === 'ranged' ? 'ranged' : 'melee'));
  return e.k === 'aprop' && (!e.on || e.on === 'any' || e.on === x.kind);
}
const plus = (n) => (n ? `+${n}` : '');
// "+1 flaming burst" (and material) for a list entry or a weapon or armor on the sheet.
const magicLine = (e) => [plus(R.num(e.enh)), (e.props || []).map((p) => p.n.toLowerCase()).join(' '), R.MATERIALS[e.mat ?? e.material]?.name.toLowerCase() || '']
  .filter((x) => x && x !== 'ordinary').join(' ') || 'masterwork';
function propPickRow(e, i, open) {
  const cost = e.b ? `+${e.b} bonus` : e.gp ? `+${e.gp.toLocaleString()} gp` : '';
  const auto = [e.dmg ? `+${e.dmg} on a hit` : '', e.keen ? 'Doubles the threat range' : '', R.describeEffects(e.fx || [])].filter(Boolean).join(' · ');
  const books = e.src.map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ' p. ' + pg : ''}`; }).join(' · ');
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(e.s || '')}</small></span><span class="tag">${esc(cost)}</span></button>
    ${open ? `<div class="pick-body">
      <p>${esc([cost, e.on && e.on !== 'any' ? `${e.on} only` : '', e.cl ? `caster level ${e.cl}` : ''].filter(Boolean).join(' · '))}</p>
      ${auto ? `<p class="auto-note">✓ ${esc(auto)}</p>` : ''}
      <p class="muted">${esc(books)}</p>
      <div class="btn-row">${drawerState.then === 'comp' ? '' : `<button class="btn small primary" data-pick-add="${i}">Add it</button>`}
        ${e.u ? `<a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a>` : ''}</div>
    </div>` : ''}</div>`;
}
// The Magic part of a weapon or armor editor: material, special abilities, warnings and price.
function magicBlock(x, kind) {
  const path = (kind === 'weapon' ? `attacks.#` : `gear.#`) + x.id, tk = kind === 'weapon' ? 'attack' : 'gear';
  const mats = Object.entries(R.MATERIALS).filter(([, m]) => m.for.includes(kind)).map(([k, m]) => [k, m.name]);
  const note = R.materialNote(x, kind), warn = R.magicWarnings(x), t = R.bonusTotal(x), price = R.magicPrice(x, kind === 'weapon');
  return `<div class="grid g2 gap-top">${selectIn(path + '.material', 'Material', { list: mats })}<span></span></div>
    ${note ? `<p class="hint" style="margin-top:4px">${esc(note)}</p>` : ''}
    <h3 class="lib-h">Special abilities</h3>
    ${(x.props || []).map((p, i) => `<div class="prop-line"><span class="grow"><b>${esc(p.n)}</b>
      <small>${esc([p.b ? `+${p.b}` : p.gp ? `${p.gp.toLocaleString()} gp` : '', (p.dmg || p.keen || p.fx) ? '✓ counted' : '',
        p.s || [p.dmg ? `+${p.dmg}` : '', p.keen ? 'wider crit range' : '', R.describeEffects(p.fx || [])].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}</small></span>
      ${p.u ? `<a class="link" href="https://aonprd.com/${encodeURI(p.u)}" target="_blank" rel="noopener" aria-label="Full rules for ${esc(p.n)}">↗</a>` : ''}
      <button class="x" data-act="prop-del" data-kind="${tk}" data-id="${x.id}" data-i="${i}" aria-label="Remove ${esc(p.n)}">×</button></div>`).join('')}
    <button class="link" data-act="prop-add" data-kind="${tk}" data-id="${x.id}">+ Add a special ability</button>
    ${warn.map((w) => `<p class="hint warn-note">▲ ${esc(w)}</p>`).join('')}
    ${t || price ? `<p class="hint">${t ? `Counts as +${t} in all. ` : ''}${price ? `Magic and masterwork cost ${price.toLocaleString()} gp on top of the plain ${kind}.` : ''}</p>` : ''}`;
}

// Gear and magic items
// For gear added before the list existed: the list entry with the same name, when it has bonuses and the item has none.
function listMatch(g) {
  if ((g.effects || []).length) return null;
  if (!DB.items) { loadDb('items').then(() => { if (ui.gearEdit) render(); }); return null; }
  const key = (x) => x.toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim();
  const e = DB.items.find((x) => x.fx && key(x.n) === key(g.name));
  return e || null;
}
const ITEM_KIND_NAMES = { poison: 'Poison', cursed: 'Cursed', artifact: 'Artifact', armor: 'Armor', shield: 'Shield', gear: 'Gear', consumable: 'Used up', ammo: 'Ammunition', wondrous: 'Wondrous item',
  ring: 'Ring', rod: 'Rod', staff: 'Staff' };
const itemTag = (e) => (e.k === 'armor' ? 'armor' : e.k === 'ring' ? 'ring' : e.slot || '');
const itemSlot = (e) => (e.k === 'ring' ? 'Ring' : e.slot ? R.TAG_NAMES[e.slot] || e.slot : e.k === 'rod' || e.k === 'staff' ? 'Held' : '');
function itemLine(e) {
  if (e.magic && (e.k === 'armor' || e.k === 'shield')) return [magicLine(e), e.base, e.cost].filter(Boolean).join(' · ');
  if (e.k === 'armor' || e.k === 'shield') {
    return [`+${e.ac} ${e.k === 'shield' ? 'shield' : 'AC'}`, e.maxDex !== undefined ? `max Dex +${e.maxDex}` : '', e.acp ? `check −${e.acp}` : '', e.wt ? `${e.wt} lb` : '', e.src[0]].filter(Boolean).join(' · ');
  }
  if (e.k === 'poison') return [R.poisonLine(e.pz || {}), e.cost].filter(Boolean).join(' · ');
  if (e.k === 'cursed') return `Looks like ${e.looks} · ${e.s}`;
  // An artifact's row shows its first sentence; the rest is in the open row.
  if (e.k === 'artifact') return `${e.art === 'major' ? 'Major' : 'Minor'} artifact · ${e.s.split(/(?<=[a-z.)])\. (?=[A-Z])/)[0]}`;
  if (e.k === 'gear' || e.k === 'consumable' || e.k === 'ammo') return [e.cat, e.cost, e.qty > 1 ? `${e.qty} × ${e.wt} lb` : e.wt ? `${e.wt} lb` : ''].filter(Boolean).join(' · ');
  return e.s || R.describeEffects(e.fx || []) || [ITEM_KIND_NAMES[e.k], e.cost].filter(Boolean).join(' · ');
}
// Where a new item goes when you tap Add and wear it: its usual slot, a free ring finger, or the off hand for a shield.
function wearSlot(c, g) {
  const tag = g.fits[0];
  if (g.kind === 'armor') return 'armor';
  if (tag === 'ring') return R.slotOccupants(c, 'ring1', g).length && !R.slotOccupants(c, 'ring2', g).length ? 'ring2' : 'ring1';
  if (tag === 'held' || g.kind === 'shield') return g.kind === 'shield' ? 'left' : 'right';
  return tag || 'body';
}
function itemPickRow(e, i, open) {
  const fx = R.describeEffects(e.fx || []), slot = itemSlot(e), wearable = e.k === 'armor' || e.k === 'shield' || !!slot;
  const books = e.src.map((x) => { const [b, pg] = x.split(' '); return `${BOOK_NAMES[b] || b}${pg ? ' p. ' + pg : ''}`; }).join(' · ');
  // Armor numbers as worn: magic armor counts its material and masterwork.
  const A = (e.k === 'armor' || e.k === 'shield') && open ? R.armorNumbers(R.gearFromEntry(e)) : null;
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(itemLine(e))}</small></span>${e.art ? '<span class="tag art">★ artifact</span>' : ''}${slot ? `<span class="tag">${esc(slot)}</span>` : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${esc([ITEM_KIND_NAMES[e.k], A && e.k === 'armor' ? A.cat : e.cat, slot && slot + ' slot', e.cost, A ? (A.weight ? `${A.weight} lb` : '') : e.wt ? `${e.qty > 1 ? 'each ' : ''}${e.wt} lb` : '', e.cl ? `caster level ${e.cl}` : ''].filter(Boolean).join(' · '))}</p>
      ${e.magic && e.base ? `<p><b>${esc(magicLine(e))} ${esc(e.base.toLowerCase())}</b></p>` : ''}
      ${A ? `<p>${e.k === 'shield' ? 'Shield' : 'Armor'} bonus <b>+${A.ac}</b>${A.maxDex !== '' ? ` · max Dex <b>+${A.maxDex}</b>` : ''} · check penalty <b>${A.acp ? '−' + A.acp : '0'}</b> · spell failure <b>${A.asf}%</b></p>` : ''}
      ${e.s && e.k !== 'gear' ? `<p>${esc(e.s)}</p>` : ''}
      ${fx ? `<p class="auto-note">✓ ${esc(fx)} while ${slot ? 'worn' : 'on'}</p>` : ''}
      ${e.art ? `<p>★ ${e.art === 'major' ? 'Major' : 'Minor'} artifact. How to destroy it: ${esc(e.kill || 'ask your GM')}.</p>` : ''}
      <p class="muted">${esc(books)}</p>
      <div class="btn-row"><button class="btn small primary" data-pick-add="${i}" data-then="${wearable ? 'wear' : 'pack'}">${wearable ? (slot === 'Held' ? 'Add and hold it' : 'Add and wear it') : 'Add to my pack'}</button>
        ${wearable ? `<button class="btn small" data-pick-add="${i}" data-then="pack">To my pack</button>` : ''}
        ${e.u ? `<a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a>` : ''}</div>
    </div>` : ''}</div>`;
}
// The list entry for a feat on the sheet (once the list has loaded).
let featIndex = null;
// Books: each character's switched-off books (its companions follow it). listEntry finds a rules-list entry by name for
// something the character already has, loading the list in the background the first time (only when a book is off).
const NAME_IX = {}, LOADING_IX = {};
function listEntry(list, name) {
  if (!master()?.booksOff?.length || !name) return null;
  return listEntryAny(list, name);
}
// The same without the check that the open character has a book off (the Books drawer is about any character).
function listEntryAny(list, name) {
  if (!name) return null;
  if (!DB_BASE[list]) {
    if (!LOADING_IX[list]) { LOADING_IX[list] = true; loadDb(list).then(() => render()).catch(() => {}); }
    return null;
  }
  NAME_IX[list] ||= new Map(DB_BASE[list].map((e) => [e.n.toLowerCase(), e]));
  return NAME_IX[list].get(String(name).toLowerCase().replace(/’/g, "'").trim()) || null;
}
const offBook = (e) => R.fromOffBook(master(), e);
const booksOf = (e) => R.entryBooks(e).map((b) => BOOK_NAMES[b] || b).join(' / ');
const offNote = (e) => (offBook(e) ? `<p class="hint warn-note">▲ From the ${esc(booksOf(e))}, switched off for ${esc(master().name || 'this character')} (menu → Characters → Books).</p>` : '');
const offTag = (e) => (offBook(e) ? ' <span class="tag warn">▲ book off</span>' : '');
// Everything the character has that only a switched-off book prints: [what, name, entry].
// Any character's, not just the open one's: the Books drawer opens from any row of the Characters card.
function ownedOffBook(c) {
  if (!c.booksOff?.length) return [];
  const listEntry = listEntryAny, out = [], add = (kind, n, e) => { if (R.fromOffBook(c, e)) out.push([kind, n, e]); };
  if (c.raceInfo) add('Race', c.raceInfo.n, listEntry('races', c.raceInfo.n));
  for (const cl of c.classes) {
    add('Class', cl.name, R.CLASSES[cl.preset]?.list);
    for (const a of cl.arch || []) add('Archetype', a.n, a);
  }
  for (const f of c.feats) if (!f.fromPet) add('Feat', f.name, listEntry('feats', f.name));
  for (const t of c.traits || []) add('Trait', t.n, listEntry('traits', t.n));
  for (const w of c.attacks) if (!w.natural) add('Weapon', w.name, listEntry('weapons', w.base || w.name));
  for (const g of c.gear) add('Gear', g.name, listEntry('items', g.base || g.name));
  for (const k of c.casters || []) for (const sp of k.spells || []) add('Spell', sp.name, listEntry('spells', sp.name));
  for (const p of c.pets || []) {
    add(R.PET_KINDS[p.pet.kind], `${p.name} (${p.pet.base?.n || ''})`, p.pet.base);
    for (const x of p.pet.evo || []) if (!x.free) add('Evolution', `${x.n} (${p.name})`, R.evolutionDef(x.n, p.pet));
  }
  return out;
}
const booksChar = () => store.characters.find((x) => x.id === drawerState?.id);
function booksDrawer() {
  const m = booksChar();
  if (!m) return '<p class="hint">That character is gone.</p>';
  const off = m.booksOff || [], others = store.characters.filter((x) => x.id !== m.id);
  const have = ownedOffBook(m), loading = off.length && ['feats', 'traits', 'weapons', 'items', 'spells', 'races'].some((l) => !DB_BASE[l]);
  return `<div class="grab"></div><h3>Books for ${esc(m.name || 'this character')}</h3>
    <p class="hint" style="margin-top:0">Switch off books your game doesn’t use. Their feats, spells, gear, classes, races and the rest leave ${esc(m.name || 'this character')}’s lists (each list still offers them in a line at the bottom). Anything ${esc(m.name || 'it')} already has stays, marked ▲. Each character keeps its own choice, so two campaigns can differ.</p>
    <div class="book-list">${R.BOOKS.map((b) => `<label class="check"><input type="checkbox" data-book="${b}" ${b === 'Core' || !off.includes(b) ? 'checked' : ''} ${b === 'Core' ? 'disabled' : ''}> ${esc(BOOK_NAMES[b] || b)}${b === 'Core' ? ' <span class="muted">(always)</span>' : ''}</label>`).join('')}</div>
    ${others.length ? `<label class="field gap-top"><span>Copy the choice from</span><select id="books-copy"><option value="">Another character…</option>
      ${others.map((x) => `<option value="${x.id}">${esc(x.name || 'Unnamed')}${x.booksOff?.length ? ` (${x.booksOff.length} off)` : ' (all on)'}</option>`).join('')}</select></label>` : ''}
    ${have.length ? `<p class="warn-text gap-top">▲ ${esc(m.name || 'This character')} has ${have.length} thing${have.length === 1 ? '' : 's'} from switched-off books:</p>
      <ul class="small-note">${have.map(([k, n, e]) => `<li>${esc(k)}: <b>${esc(n)}</b> <span class="muted">(${esc(booksOf(e))})</span></li>`).join('')}</ul>`
      : off.length ? `<p class="hint gap-top">${loading ? 'Checking what it already has…' : `Nothing ${esc(m.name || 'it')} has comes only from those books.`}</p>` : ''}
    <div class="btn-row gap-top"><button class="btn primary" data-act="close">Done</button></div>`;
}
// A book switched on or off, or another character's choice copied, for the character the drawer is about.
function booksChange(el) {
  const m = booksChar();
  if (!m) return;
  if (el.dataset.book) {
    const off = new Set(m.booksOff || []);
    if (el.checked) off.delete(el.dataset.book); else off.add(el.dataset.book);
    m.booksOff = R.BOOKS.filter((b) => off.has(b));
  } else {
    const from = store.characters.find((x) => x.id === el.value);
    if (!from) return;
    m.booksOff = [...(from.booksOff || [])];
    toast(`${m.name || 'This character'} now uses ${from.name || 'that character'}’s books.`);
  }
  if (m === master()) touched(); else { m.updated = Date.now(); save(); }
  render();
}
function featEntry(name) {
  if (!DB.feats) return null;
  if (!featIndex) featIndex = new Map(DB.feats.map((e) => [e.n.toLowerCase(), e]));
  return featIndex.get(String(name).toLowerCase().replace(/’/g, "'").trim()) || null;
}
const booksLine = (e) => e.src.map((b) => BOOK_NAMES[b] || b).join(' · ');
const featLink = (n, cls = 'btn small') => `<a class="${cls}" href="https://aonprd.com/FeatDisplay.aspx?ItemName=${encodeURIComponent(n)}" target="_blank" rel="noopener">Full rules ↗</a>`;
function featPickRow(e, i, open) {
  const c = char(), unmet = waived(drawerState.fslot, e) ? [] : R.featUnmet(c, D, e), have = R.hasFeat(c, e.n), rule = R.featRule(e.n);
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(e.s || e.t.join(', '))}</small></span>${have ? '<span class="tag">✓ taken</span>' : unmet.length ? '<span class="tag warn">▲ needs more</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${esc(e.t.join(' · '))} feat · ${esc(booksLine(e))}</p>
      ${e.pre ? `<p>Prerequisites: ${esc(e.pre)}${waived(drawerState.fslot, e) ? ` (not needed: ${esc(drawerState.fslot.label)} waives them)` : ''}</p>` : '<p>No prerequisites.</p>'}
      ${unmet.length ? `<p class="warn-note">▲ You’re missing: ${esc(unmet.join(', '))}</p>` : ''}
      ${rule ? `<p class="auto-note">✓ ${esc(rule.says)}</p>` : ''}
      ${!rule && R.featSays(c, { name: e.n }) ? `<p class="auto-note">✓ ${esc(cap1(R.featSays(c, { name: e.n })))}</p>` : ''}
      <div class="btn-row"><button class="btn small primary" data-pick-add="${i}">${drawerState.target?.replace ? 'Change to this' : drawerState.fslot ? `Put in ${esc(drawerState.fslot.label)}` : have ? 'Add it again' : 'Add to my feats'}</button>${featLink(e.n)}</div>
    </div>` : ''}</div>`;
}
// ---------- Feat slots (Build) ----------
// Slots come from rules.js featSlotList: character level, race and class bonus feats, each with the kind of feat it takes.
const featSlotsNow = (c) => R.featSlotList(c, featEntry);
const slotFits = (slot, e) => R.slotFits(slot, e);
// A slot whose list waives prerequisites (monk bonus feats, combat style feats): what's missing doesn't count there.
const waived = (slot, e) => !!(slot?.noPrereq && e && R.slotFits(slot, e) && R.slotLimited(slot));
const slotName = (key) => (key === 'extra' ? 'extra feats' : featSlotsNow(char()).find((s) => s.key === key)?.label || 'a slot');
function featCard(c, f, slot, slots) {
  const skillList = c.skills.map((sk) => { const d = D.skills.find((x) => x.id === sk.id); return [R.skillChoice(sk), d ? d.name : sk.key]; });
  const fixed = !!(f.granted || f.fromPet || (slot?.name && !slot.types.length));   // a slot that gives this very feat
  const open = slots.filter((s) => !s.fixed && !(s.name && !s.types.length) && !c.feats.some((x) => x.slot === s.key) && s.key !== f.slot);
  const slotRow = fixed ? `<p class="hint slot-note">Comes with ${esc(slot?.label || 'your class')}${f.fromPet ? '' : ' as a bonus feat'}.</p>`
    : `<div class="slot-move"><label class="field"><span>Slot</span><select data-feat-slot="${f.id}">
        ${slot ? `<option value="${esc(slot.key)}" selected>${esc(slot.label)} · ${esc(R.kindText(slot))}</option>` : `<option value="${esc(f.slot || '')}" selected>Not in a slot</option>`}
        ${open.map((s) => `<option value="${esc(s.key)}">${esc(s.label)} · ${esc(R.kindText(s))}</option>`).join('')}
        ${f.slot === 'extra' ? '' : '<option value="extra">Extra feat (not in a slot)</option>'}</select></label>
      ${slot && featEntry(f.name) ? `<button class="btn small" data-act="slot-change" data-id="${f.id}">Change</button>` : ''}</div>`;
  const e = featEntry(f.name), wrongKind = slot && e && !slotFits(slot, e);
  const rule = R.featRule(f.name), unmet = e && !waived(slot, e) ? R.featUnmet(c, D, e) : [], fd = R.featFx(f.name);
  const p = (k) => `feats.#${f.id}.${k}`;
  const choice = rule?.choice === 'skill'
    ? `<div class="grid gap-top">${selectIn(p('choice'), 'Which skill?', { list: [['', 'Pick a skill'], ...skillList] })}</div>`
    : rule?.choice === 'weapon'
      ? `<label class="field gap-top"><span>Which weapon?</span><input type="text" data-path="${p('choice')}" data-kind="text" value="${esc(f.choice)}" list="feat-weapons" placeholder="e.g. longsword" autocomplete="off"></label>`
      : fd?.ch?.k === 'skill'
        ? `<div class="grid gap-top">${selectIn(p('choice'), 'Which skill?', { list: [['', 'Pick a skill'], ...skillList.filter(([v]) => !fd.ch.opts || fd.ch.opts.includes(v.split(':')[0]))] })}</div>`
        : fd?.ch?.k === 'opt'
          ? `<div class="grid gap-top">${selectIn(p('opt'), 'Which one?', { list: [['', 'Pick one'], ...fd.ch.opts.map((o) => [o.n, o.n])] })}</div>`
          : '';
  const says = R.featSays(c, f), unpicked = fd?.ch && !(fd.ch.k === 'skill' ? f.choice : f.opt);
  const choiceWarn = (rule && rule === R.FEAT_RULES['signature skill'] ? signatureNote(c, f) : '') + (rule?.choice === 'weapon' && f.choice && !c.attacks.some((w) => R.weaponFeatMods({ feats: [f] }, w).length)
    ? '<p class="hint warn-note">▲ None of your weapons has that name yet.</p>' : '');
  return `<div class="sub-card feat-card slot-open">
    <div class="head feat-head${e ? ' named' : ''}">${e ? `<b class="grow">${esc(f.name)}</b>` : textIn(p('name'), 'Feat', 'e.g. a feat from another book')}
      ${fixed ? '' : `<button class="x" data-act="feat-remove" data-id="${f.id}" aria-label="Remove ${esc(f.name || 'feat')}">×</button>`}</div>
    ${slotRow}
    ${wrongKind ? `<p class="hint warn-note">▲ ${esc(slot.label)} takes ${esc(R.kindText(slot))}.</p>` : ''}
    ${e || f.s ? `<p class="feat-sum">${esc(e?.s || f.s || '')}</p>` : ''}
    ${offNote(e)}
    ${rule ? `<p class="auto-note">✓ ${esc(rule.says)}</p>` : ''}
    ${says ? `<p class="auto-note">✓ ${esc(cap1(says))}${unpicked ? ' (counted once you pick)' : ''}</p>` : ''}
    ${f.fx?.length && R.describeEffects(f.fx) ? `<p class="auto-note">✓ ${esc(R.describeEffects(f.fx))}</p>` : ''}
    ${choice}${choiceWarn}
    ${unmet.length ? `<p class="hint warn-note">▲ You’re missing: ${esc(unmet.join(', '))}</p>` : ''}
    ${e?.pre ? `<p class="hint">Prerequisites: ${esc(e.pre)}${waived(slot, e) ? ` (not needed: ${esc(slot.label)} waives them)` : ''}</p>` : ''}
    ${!e || f.notes || ui.featNote === f.id ? `<div class="grid gap-top">${textIn(p('notes'), 'Notes', e ? 'e.g. taken at 3rd level' : 'what it does')}</div>` : ''}
    ${e ? `<p class="feat-links">${e.hb ? '' : featLink(f.name, 'link')}${f.notes || ui.featNote === f.id ? '' : `${e.hb ? '' : ' · '}<button class="link" data-act="feat-note" data-id="${f.id}">Add a note</button>`}</p>` : ''}
  </div>`;
}
// A ranger's combat style (or any class with styles): the list its style feats come from.
function styleBlock(cl) {
  const st = R.classEntry(cl)?.styles;
  if (!st || !R.classFeatures(cl).some((f) => f.fg?.some((g) => g.style))) return '';
  const pick = st[cl.style];
  return `<div class="grid gap-top">${selectIn(`classes.#${cl.id}.style`, 'Combat style', { list: [['', 'Pick a style'], ...Object.keys(st).filter((k) => k === cl.style || !offBook({ src: [st[k].src] })).map((k) => [k, k])] })}</div>
    ${pick ? `<p class="hint">${esc(R.styleNow(cl).join(', '))}</p>` : '<p class="hint warn-note">▲ Pick a style: your combat style feats come from its list.</p>'}`;
}
function featFlag(c, f, slot) {
  const e = featEntry(f.name);
  if (f.granted || f.fromPet || slot?.name || !e) return '';
  return (!waived(slot, e) && R.featUnmet(c, D, e).length) || (slot && !slotFits(slot, e)) ? '<span class="slot-flag" aria-label="needs a look">▲</span>' : '';
}
// ---------- Class choices (Build) ----------
// Boxes like the feat slots, one per rage power, talent, hex, bloodline, domain and so on (rules.js choiceSlotList); a
// pick lives on its class (cl.picks). Optional picks (masterpieces, vows) have no boxes of their own: + Add makes one.
let choicesLoading = false;
// Signature Skill (0.87): which of the picked skill's unlocks the ranks have reached, and the unlock text from the choices list.
function signatureNote(c, f) {
  const g = R.signatureSkill(c, f);
  if (!g) return '';
  if (!DB.choices && !choicesLoading) { choicesLoading = true; loadDb('choices').then(() => { choicesLoading = false; render(); }).catch(() => { choicesLoading = false; }); }
  const e = choiceEntry('skill unlock', g.unlock);
  return `${g.ranks < 5 ? `<p class="hint warn-note">▲ Needs 5 ranks in the skill (you have ${g.ranks}).</p>` : `<p class="auto-note">✓ ${esc(g.unlock)} unlocks reached: ${g.tiers.join(', ')} ranks (you have ${g.ranks})</p>`}
    ${e?.s ? `<p class="hint">${esc(e.s)}</p>` : ''}`;
}
const choiceEntry = (k, n) => DB.choices?.find((e) => e.k === k && e.n === n) || null;
const pickId = (x) => `${x.cl.id}|${x.i}`;
function pickAt(c, id) {
  const [cid, i] = String(id).split('|'), cl = c.classes.find((x) => x.id === cid), p = cl?.picks?.[Number(i)];
  return p ? { cl, i: Number(i), p } : null;
}
function choiceFlag(c, x, s) {
  const e = choiceEntry(x.p.k, x.p.n);
  return e && s && (R.choiceUnmet(c, s, e).length || !R.choiceFits(c, s, e)) ? '<span class="slot-flag" aria-label="needs a look">▲</span>' : '';
}
function choicesSection(c) {
  const slots = R.choiceSlotList(c);
  const picks = (c.classes || []).flatMap((cl) => (cl.picks || []).map((p, i) => ({ p, cl, i })));
  if (!slots.length && !picks.length) return '';
  if (!DB.choices && !choicesLoading) { choicesLoading = true; loadDb('choices').then(() => { choicesLoading = false; if (['build', 'create'].includes(store.settings.tab)) render(); }); }
  const byKey = new Map(picks.filter((x) => x.p.slot).map((x) => [x.p.slot, x]));
  const box = (s, x, small) => `<button class="slot-box${x ? '' : ' empty'}${x && ui.choiceOpen === pickId(x) ? ' open' : ''}" data-act="choice-tap" data-slot="${esc(s.key)}"${x ? ` data-id="${pickId(x)}" aria-expanded="${ui.choiceOpen === pickId(x)}"` : ''}>
    <small>${esc(small || s.label)}</small><b>${x ? esc(x.p.n) : '+ Choose'}</b>${x ? choiceFlag(c, x, s) : ''}</button>`;
  const groups = [];
  for (const s of slots) { const g = groups.find((y) => y.key === s.group); if (g) g.slots.push(s); else groups.push({ key: s.group, label: s.groupLabel, note: s.note, slots: [s] }); }
  const body = groups.map((g) => {
    const s0 = g.slots[0], opt = s0.opt;
    const mine = opt ? picks.filter((x) => x.p.slot === s0.key) : g.slots.map((s) => byKey.get(s.key)).filter(Boolean);
    const cells = opt ? mine.map((x) => box(s0, x, R.choiceName(x.p.k))).join('') + `<button class="slot-box empty" data-act="choice-tap" data-slot="${esc(s0.key)}"><small>Optional</small><b>+ Add</b></button>`
      : g.slots.map((s) => box(s, byKey.get(s.key))).join('');
    const openX = mine.find((x) => ui.choiceOpen === pickId(x));
    return `<div class="slot-grp"><div class="slot-gh"><span>${esc(g.label)}</span><span>${opt ? mine.length : `${mine.length} of ${g.slots.length}`}</span></div>
      ${g.note ? `<p class="hint slot-gnote">${esc(g.note)}.</p>` : ''}
      <div class="slot-grid">${cells}</div>${openX ? choiceCard(c, openX, opt ? s0 : slots.find((s) => s.key === openX.p.slot)) : ''}</div>`;
  }).join('');
  const loose = picks.filter((x) => !x.p.slot);
  const extras = loose.length ? `<div class="slot-grp"><div class="slot-gh"><span>Not in a slot</span><span>${loose.length}</span></div>
    <p class="hint warn-note slot-gnote">▲ Their box went with a level or an archetype. Change one to put it in an open box, or remove it.</p>
    <div class="slot-grid">${loose.map((x) => `<button class="slot-box${ui.choiceOpen === pickId(x) ? ' open' : ''}" data-act="choice-tap" data-slot="" data-id="${pickId(x)}"><small>${esc(R.choiceName(x.p.k))}</small><b>${esc(x.p.n)}</b></button>`).join('')}</div>
    ${loose.filter((x) => ui.choiceOpen === pickId(x)).map((x) => choiceCard(c, x, null)).join('')}</div>` : '';
  return body + extras + '<p class="hint">Tap an empty box to pick from its list; tap a pick to see, change or remove it. ▲ a level or a power it builds on that you don’t have yet, or one that isn’t from your mystery or spirit.</p>';
}
const ORD = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;
// The facts a list entry carries beyond its summary: prerequisites, bonus feats and spells, powers and so on.
function choiceFacts(e) {
  if (!e) return '';
  const line = (t, v) => (v ? `<p><span class="muted">${t}:</span> ${esc(v)}</p>` : '');
  const spells = e.spells ? Object.entries(e.spells).map(([l, n]) => `${ORD(Number(l))} ${n}`).join(', ') : '';
  return line('Prerequisites', e.pre) + line('From level', e.lv ? String(e.lv) : '') + line(e.k === 'revelation' ? 'Mystery' : e.k === 'subdomain' ? 'Domain' : 'Goes with', (e.parent || []).join(', '))
    + line('Class skill', e.skill) + line('Class skills', Array.isArray(e.skills) ? e.skills.join(', ') : e.skills)
    + line('Bonus feats', (e.feats || []).join(', ')) + line('Bonus spells', spells) + line('Hexes', (e.hexes || []).join(', '))
    + line('Powers', (e.powers || []).map((x) => (x.lv ? `${x.n} (${ORD(x.lv)})` : x.n)).join(', ')) + line('Final revelation', e.final) + line('Edict', e.edict)
    + `<p class="muted">${e.src.map((x) => { const [bk, pg] = x.split(' '); return `${esc(BOOK_NAMES[bk] || bk)}${pg ? ` p. ${esc(pg)}` : ''}`; }).join(' · ')}</p>`;
}
const choiceLink = (e) => (e?.u ? `<a class="btn small" href="https://aonprd.com/${encodeURI(e.u)}" target="_blank" rel="noopener">Full rules ↗</a>` : '');
function choiceCard(c, x, slot) {
  const e = choiceEntry(x.p.k, x.p.n), unmet = e && slot ? R.choiceUnmet(c, slot, e) : [], wrong = e && slot && !R.choiceFits(c, slot, e);
  const says = R.choiceSays(c, x.cl, x.p), fb = R.favoredKind(x.cl, x.p.k) && R.favoredBoosts(x.cl, x.p.k);
  // A ranger's favored enemy or terrain: how many of the extra +2s go on this one (one to hand out per pick after the first).
  const boost = fb && fb.have ? `<div class="grid gap-top">${selectIn(`classes.#${x.cl.id}.picks.${x.i}.boost`, 'Its bonus',
      { list: Array.from({ length: fb.have + 1 }, (_, n) => [n ? String(n) : '', `${R.signed(2 + 2 * n)}${n ? ` (${n} extra +2${n > 1 ? 's' : ''})` : ''}`]) })}</div>
    ${fb.placed !== fb.have ? `<p class="warn-note">▲ You’ve put ${fb.placed} of your ${fb.have} extra +2${fb.have > 1 ? 's' : ''} on your ${esc(R.choiceName(x.p.k, true).toLowerCase())}; you get one each time you pick another.</p>` : ''}` : '';
  // Greater mutagen or cognatogen: which other score gets the next bonus (grand mutagen uses the same order).
  const mk = /^(alchemist|master chymist)$/.test(x.cl.preset) && Object.keys(R.MUTAGENS).find((k) => R.MUTAGENS[k].tiers[0] === x.p.n);
  const perms = (xs) => (xs.length < 2 ? [xs] : xs.flatMap((a) => perms(xs.filter((b) => b !== a)).map((r) => [a, ...r])));
  const order = mk ? `<div class="grid gap-top">${selectIn(`classes.#${x.cl.id}.picks.${x.i}.order`, 'Order for the other scores',
    { list: perms(R.MUTAGENS[mk].abs).map((o, n) => [n ? o.join(',') : '', o.map((a) => a[0].toUpperCase() + a.slice(1)).join(', then ')]) })}</div>` : '';
  return `<div class="sub-card feat-card slot-open">
    <div class="head feat-head named"><b class="grow">${esc(x.p.n)}</b><span class="muted">${esc(R.choiceName(x.p.k))}${e?.ty ? ` (${esc(e.ty)})` : ''}</span></div>
    ${e?.s ? `<p>${esc(e.s)}</p>` : DB.choices && !e ? '<p class="hint">Not in the list any more; your pick stays as it is.</p>' : ''}
    ${choiceFacts(e)}
    ${says ? `<p class="auto-note">✓ ${esc(cap1(says))}</p>` : ''}${boost}${order}
    ${unmet.length ? `<p class="warn-note">▲ You’re missing: ${esc(unmet.join(', '))}</p>` : ''}
    ${wrong ? `<p class="warn-note">▲ ${esc(slot.label || 'This box')} doesn’t take this kind of pick.</p>` : ''}
    <div class="btn-row"><button class="btn small" data-act="choice-change" data-id="${pickId(x)}">Change</button>
      <button class="btn small alt" data-act="choice-del" data-id="${pickId(x)}">Remove</button>${choiceLink(e)}</div></div>`;
}
// The box a choice picker fills: the slot tapped, or for a pick with no box, its kind on its class.
function choiceSlotFor(target) {
  const c = char(), slots = R.choiceSlotList(c), s = slots.find((x) => x.key === target?.choiceSlot);
  if (s) return s;
  const x = target?.replace && pickAt(c, target.replace);
  return x ? { cls: x.cl.id, key: '', kinds: [x.p.k], lv: R.num(x.cl.level), label: '' } : null;
}
// Which class a kind of choice belongs to, for the compendium's Kind list.
const KIND_CLASS = { 'discovery': 'Alchemist', 'grand discovery': 'Alchemist', 'cruelty': 'Antipaladin', 'exploit': 'Arcanist', 'greater exploit': 'Arcanist',
  'rage power': 'Barbarian, Skald', 'bloodline': 'Sorcerer', 'bloodrager bloodline': 'Bloodrager', 'order': 'Cavalier, Samurai', 'domain': 'Cleric, Inquisitor',
  'subdomain': 'Cleric, Inquisitor', 'druid domain': 'Druid', 'inquisition': 'Inquisitor', 'variant channeling': 'Cleric', 'weapon group': 'Fighter',
  'animal focus': 'Hunter', 'investigator talent': 'Investigator', 'magus arcana': 'Magus', 'ninja trick': 'Ninja', 'master trick': 'Ninja',
  'mystery': 'Oracle', 'curse': 'Oracle', 'revelation': 'Oracle', 'mercy': 'Paladin', 'oath': 'Paladin', 'favored enemy': 'Ranger', 'favored terrain': 'Ranger',
  'ranger trap': 'Ranger', 'rogue talent': 'Rogue', 'advanced rogue talent': 'Rogue', 'spirit': 'Shaman', 'shaman hex': 'Shaman', 'shifter aspect': 'Shifter',
  'slayer talent': 'Slayer', 'advanced slayer talent': 'Slayer', 'social talent': 'Vigilante', 'vigilante talent': 'Vigilante', 'blessing': 'Warpriest', 'nature bond': 'Druid',
  'hex': 'Witch', 'major hex': 'Witch', 'grand hex': 'Witch', 'patron': 'Witch', 'school': 'Wizard', 'arcane discovery': 'Wizard', 'masterpiece': 'Bard',
  'versatile performance': 'Bard, Skald', 'vow': 'Monk', 'dare': 'Gunslinger, Swashbuckler',
  'unchained rage power': 'Barbarian (Unchained)', 'ki power': 'Monk (Unchained)', 'style strike': 'Monk (Unchained)', 'unchained rogue talent': 'Rogue (Unchained)',
  'unchained advanced rogue talent': 'Rogue (Unchained)', 'skill unlock': 'Rogue (Unchained)' };
const kindLabel = (k) => `${R.choiceName(k, true)}${KIND_CLASS[k] ? ' · ' + KIND_CLASS[k] : ''}`;
const CHOICE_PARENT_KINDS = { 'revelation': ['mystery'], 'shaman hex': ['spirit'] };
function choiceParents(slot) {
  const par = slot.kinds.flatMap((k) => CHOICE_PARENT_KINDS[k] || []), cl = char().classes.find((x) => x.id === slot.cls);
  return (cl?.picks || []).filter((p) => par.includes(p.k)).map((p) => `${p.n} ${R.choiceName(p.k).toLowerCase()}`);
}
function choicePickRow(e, i, open) {
  const st = drawerState, c = char(), unmet = st.cslot ? R.choiceUnmet(c, st.cslot, e) : [];
  const taken = (c.classes || []).some((cl) => (cl.picks || []).some((p) => p.k === e.k && p.n === e.n));
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
      <small>${esc(st.cslot && st.cslot.kinds.length === 1 ? e.s || '' : `${R.choiceName(e.k)}${e.s ? ' · ' + e.s : ''}`)}</small></span>
      ${taken ? '<span class="tag">✓ taken</span>' : ''}${unmet.length ? `<span class="tag warn">▲ ${unmet.every((u) => /^not one of /.test(u)) ? `not ${esc(R.deityOf(c).n)}’s` : 'needs more'}</span>` : ''}</button>
    ${open ? `<div class="pick-body">${e.s ? `<p>${esc(e.s)}</p>` : ''}${choiceFacts(e)}
      ${unmet.length ? `<p class="warn-note">▲ You’re missing: ${esc(unmet.join(', '))}</p>` : ''}
      <div class="btn-row">${st.then === 'comp' && !R.choiceSlotList(c).some((s) => s.kinds.includes(e.k)) ? ''
        : `<button class="btn small primary" data-pick-add="${i}">${st.target?.replace ? 'Change to this' : st.cslot?.label ? `Put in ${esc(st.cslot.label)}` : 'Add'}</button>`}${choiceLink(e)}</div>
    </div>` : ''}</div>`;
}
function addChoice(entry) {
  const c = char(), before = JSON.parse(JSON.stringify(c)), st = drawerState;
  let slot = st.cslot;
  if (st.target?.replace) { const x = pickAt(c, st.target.replace); if (x) x.cl.picks.splice(x.i, 1); }
  // From the compendium: the first open box that takes it.
  if (!slot) {
    const taken = new Set(c.classes.flatMap((cl) => (cl.picks || []).map((p) => p.slot)));
    const fits = R.choiceSlotList(c).filter((s) => s.kinds.includes(entry.k));
    slot = fits.find((s) => s.opt || !taken.has(s.key)) || (fits[0] && { ...fits[0], key: '' });
  }
  const cl = slot && c.classes.find((x) => x.id === slot.cls);
  if (!cl) { closeDrawer(); toast(`None of ${c.name || 'this character'}’s classes takes ${R.choiceName(entry.k, true).toLowerCase()}.`); return; }
  cl.picks = [...(cl.picks || []), R.pickFromEntry(entry, slot.key)];
  ui.choiceOpen = null; closeDrawer(); touched(); render();
  toast(`${entry.n} ${slot.key ? `put in ${slot.label || R.choiceName(entry.k)}` : 'added, not in a box (none open)'}.`, 'Undo', () => restoreChar(before));
}
function featsSection(c) {
  if (!featsReady) { loadDb('feats').then(() => { if (['build', 'create'].includes(store.settings.tab)) render(); }); return '<p class="calc">Loading your feat slots…</p>'; }
  const slots = featSlotsNow(c), keys = new Set(slots.map((s) => s.key));
  const inSlot = new Map(c.feats.filter((f) => keys.has(f.slot)).map((f) => [f.slot, f]));
  const loose = c.feats.filter((f) => !keys.has(f.slot) || inSlot.get(f.slot) !== f);
  const weapons = [...new Set(c.attacks.map((w) => w.base || w.name).filter(Boolean))];
  const list = store.settings.featLayout === 'list';
  const card = (f, slot) => (ui.featOpen === f.id ? featCard(c, f, slot, slots) : '');
  const cell = (s) => {
    const f = inSlot.get(s.key), open = f && ui.featOpen === f.id;
    const attrs = `data-act="slot-tap" data-slot="${esc(s.key)}"${f ? ` data-id="${f.id}" aria-expanded="${open}"` : ''}`;
    if (list) return `<button class="slot-row${f ? '' : ' empty'}${open ? ' open' : ''}" ${attrs}><span class="src"><b>${esc(s.label)}</b>${esc(R.kindText(s))}</span>
      <span class="feat">${f ? esc(f.name || 'Unnamed feat') : '+ Choose a feat'}</span>${f ? featFlag(c, f, s) : ''}</button>${f ? card(f, s) : ''}`;
    return `<button class="slot-box${f ? '' : ' empty'}${open ? ' open' : ''}" ${attrs}><small>${esc(s.label)}</small>
      <b>${f ? esc(f.name || 'Unnamed feat') : '+ Choose'}</b>${f ? featFlag(c, f, s) : ''}</button>`;
  };
  const groups = [];
  for (const s of slots) { const g = groups.find((x) => x.key === s.group); if (g) g.slots.push(s); else groups.push({ key: s.group, label: s.groupLabel, note: s.note, slots: [s] }); }
  const filled = slots.filter((s) => inSlot.has(s.key)).length;
  const body = list
    ? `<div class="slot-list">${slots.map(cell).join('')}</div>`
    : groups.map((g) => {
      const openF = g.slots.map((s) => inSlot.get(s.key)).find((f) => f && ui.featOpen === f.id);
      return `<div class="slot-grp"><div class="slot-gh"><span>${esc(g.label)}</span><span>${g.slots.filter((s) => inSlot.has(s.key)).length} of ${g.slots.length}</span></div>
        ${g.note ? `<p class="hint slot-gnote">${esc(g.note)}.</p>` : ''}
        <div class="slot-grid">${g.slots.map(cell).join('')}</div>${openF ? featCard(c, openF, slots.find((s) => s.key === openF.slot), slots) : ''}</div>`;
    }).join('');
  const extras = loose.length ? `<div class="slot-grp"><div class="slot-gh"><span>Not in a slot</span><span>${loose.length}</span></div>
    ${loose.some((f) => f.slot !== 'extra') ? '<p class="hint warn-note slot-gnote">▲ More feats than open slots that fit them. Move one into a slot, or keep it here if it came from an item, a story award or your GM.</p>' : ''}
    <div class="${list ? 'slot-list' : 'slot-grid'}">${loose.map((f) => `<button class="${list ? 'slot-row' : 'slot-box'}${ui.featOpen === f.id ? ' open' : ''}" data-act="slot-tap" data-slot="" data-id="${f.id}" aria-expanded="${ui.featOpen === f.id}">
      ${list ? `<span class="src"><b>${f.slot === 'extra' ? 'Extra' : 'No slot'}</b>${f.slot === 'extra' ? 'set aside' : 'needs a slot'}</span><span class="feat">${esc(f.name || 'Unnamed feat')}</span>`
        : `<small>${f.slot === 'extra' ? 'Extra' : 'No slot'}</small><b>${esc(f.name || 'Unnamed feat')}</b>`}${featFlag(c, f, null)}</button>${list ? card(f, null) : ''}`).join('')}</div>
    ${!list ? loose.filter((f) => ui.featOpen === f.id).map((f) => featCard(c, f, null, slots)).join('') : ''}</div>` : '';
  return `<p class="calc">${filled} of ${slots.length} slot${slots.length === 1 ? '' : 's'} filled${loose.length ? ` · ${loose.length} not in a slot` : ''}</p>
    ${body}${extras}<datalist id="feat-weapons">${weapons.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="btn-row gap-top"><button class="btn small" data-act="feat-extra">+ Extra feat from the list</button>
    <button class="btn small" data-act="feat-add">+ Make your own</button></div>
    <p class="hint">Tap an empty slot to pick its feat; the list shows only the kind that slot takes. Tap a feat to see, change or move it. ✓ the app adds the bonus. ▲ a prerequisite you don’t meet yet, or a feat that isn’t the kind its slot takes; it doesn’t stop you. Class features and race requirements aren’t checked.</p>`;
}
function pickMatches() {
  const st = drawerState, all = DB[st.list] || [];
  const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
  const fs = PICK_FILTERS[st.list].filter(([k]) => st.filters.includes(k));
  const text = (e) => (st.list === 'choices' ? `${e.n} ${e.s || ''} ${e.pre || ''} ${e.g || ''} ${(e.parent || []).join(' ')} ${R.choiceName(e.k)}`.toLowerCase() : st.list === 'feats' ? `${e.n} ${e.s || ''} ${e.t.join(' ')} ${e.pre || ''}`
    : st.list === 'items' ? `${e.n} ${e.s || ''} ${e.looks || ''} ${e.cat || ''} ${e.slot || ''} ${ITEM_KIND_NAMES[e.k] || ''} ${e.base || ''} ${e.mat || ''}`
    : st.list === 'arms' ? `${e.n} ${e.s || ''} ${e.dmg || ''}` : st.list === 'races' ? `${e.n} ${e.traits.map((t) => `${t.n} ${t.s || ''}`).join(' ')}`
    : st.list === 'racealt' ? `${e.n} ${e.s || ''} ${e.rep.join(' ')}`
    : st.list === 'animals' || st.list === 'familiars' ? `${e.n} ${e.sq || ''} ${e.sa || ''} ${e.bonus || ''} ${e.speed || ''} ${e.senses || ''}`
    : st.list === 'traits' ? `${e.n} ${e.s || ''} ${R.TRAIT_CATS[e.c]} ${e.req || ''}`
    : st.list === 'deities' ? `${e.n} ${e.title} ${e.al} ${e.areas} ${e.dom.join(' ')} ${e.sub.join(' ')} ${e.fw}`
    : st.list === 'archetypes' ? `${e.n} ${e.c} ${e.s || ''} ${(e.rep || []).map((r) => r.n).join(' ')} ${(e.features || []).map((f) => `${f.n} ${f.s || ''}`).join(' ')}` : st.list === 'spells' ? `${e.n} ${e.s || ''} ${e.sch || ''}` : `${e.n} ${e.sp || ''} ${e.g || ''} ${e.base || ''} ${e.s || ''}`).toLowerCase();
  const inSlot = (e) => (!st.slot || itemTag(e) === R.slotTag(st.slot)) && (st.list !== 'arms' || propFits(e, st.target))
    && (st.list !== 'spells' || !st.cls || e.lv[st.cls] !== undefined)
    && (st.list !== 'feats' || !st.featOnly || slotFits(st.fslot, e))
    && (st.list !== 'choices' || (st.cslot ? st.cslot.kinds.includes(e.k) && (!st.parentOnly || R.choiceFits(char(), st.cslot, e)) : !st.kind || e.k === st.kind))
    && (st.list !== 'racealt' || !st.target?.trait || replacesTrait(e, st.target.trait))
    && (st.list !== 'archetypes' || st.then === 'comp' || R.archFits(e, targetClass(st.target)?.preset, DB.archetypes));
  const rf = RULE_FILTERS.filter(([k]) => st.filters.includes(k)), full = st.filters.includes('r-text');
  const hay = (e) => (full ? `${text(e)} ${rulesPlain(st.list, e).toLowerCase()}` : text(e));
  const found = all.filter((e) => inSlot(e) && fs.every(([, , f]) => f(e)) && rf.every(([, , f]) => ruleHas(st.list, e, f)) && (!words.length || ((h) => words.every((w) => h.includes(w)))(hay(e))));
  // Entries only in books switched off for this character: left out, but counted, and shown on request.
  const off = new Set(found.filter((e) => offBook(e)));
  st.offCount = off.size;
  // Feats only other races can take (0.89.2): your race can't change to meet them, so they're left out the same way, unless
  // the race was typed in rather than chosen from the list (then the name may not match). Shown on request for a GM's yes.
  const c0 = char(), other = new Set(st.list === 'feats' && c0.raceInfo ? found.filter((e) => R.featOtherRace(c0, e)) : []);
  st.raceCount = other.size;
  const hits = found.filter((e) => (st.showOff || !off.has(e)) && (st.showRace || !other.has(e)));
  if (st.sort) return sortHits(hits, st);
  if (!words.length) return hits;
  // Names that match come first: the exact name, then names starting with the search, then names containing every word.
  const q = words.join(' ');
  const rank = (e) => { const n = e.n.toLowerCase(); return n === q ? 0 : n.startsWith(q) ? 1 : words.every((w) => n.includes(w)) ? 2 : 3; };
  return hits.map((e, i) => [rank(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
function pickList() {
  const st = drawerState, hits = pickMatches(), c = char(), shown = hits.slice(0, st.limit || PAGE);
  const sorter = sortsFor(st.list).find((x) => x[0] === st.sort), shows = sorter?.[3];
  return (shown.map((e) => {
    const html0 = pickRow(e, st, c), v = shows ? shows(e) : '';
    // The open row gets its rules: attribute tags and the full text, above its buttons.
    const html = st.open !== null && DB[st.list].indexOf(e) === st.open ? ((b) => (html0.includes('<div class="btn-row')
      ? html0.replace('<div class="btn-row', `${b}<div class="btn-row`) : html0.replace(/<\/div>\s*$/, `${b}</div>`)))(rulesBlock(st.list, e)) : html0;
    const out0 = v ? html.replace('</b>', `</b> <span class="sort-val">${esc(v)}</span>`) : html;
    const out = offBook(e) ? out0.replace('</b>', `</b>${offTag(e).replace('class="tag warn"', `class="tag warn" title="${esc(booksOf(e))} is switched off"`)}`) : out0;
    return e.hb ? homebrewRow(out, e) : out;
  }).join('') || '<p class="hint">Nothing matches. Try fewer words or filters.</p>')
    + (hits.length > shown.length ? `<div class="btn-row"><button class="btn small" data-pick-more>Show ${Math.min(PAGE, hits.length - shown.length)} more</button>
      <span class="hint">${hits.length - shown.length} left; typing narrows the list</span></div>` : '')
    + (st.offCount ? `<div class="btn-row gap-top"><button class="btn small" data-pick-off>${st.showOff ? `Hide the ${st.offCount} from switched-off books`
      : `Show ${st.offCount} more from books switched off for ${esc(master().name || 'this character')}`}</button></div>` : '')
    + (st.raceCount ? `<div class="btn-row gap-top"><button class="btn small" data-pick-race>${st.showRace ? `Hide the ${st.raceCount} for other races`
      : `Show ${st.raceCount} more only other races can take`}</button></div>` : '');
}
// A homebrew entry's row: a Homebrew tag, Edit and Delete, and no link to the rules site.
function homebrewRow(html, e) {
  return html.replace('</b>', '</b> <span class="tag cls">Homebrew</span>')
    .replace(/<a class="btn small" href="https:\/\/aonprd\.com\/[^"]*"[^>]*>Full rules ↗<\/a>/g, '')
    .replace('<div class="btn-row">', `<div class="btn-row"><button class="btn small" data-hb-edit="${esc(e.hb)}">Edit</button>
      <button class="btn small alt" data-hb-del="${esc(e.hb)}">Delete</button></div><div class="btn-row">`);
}
function pickRow(e, st, c) {
  {
    const i = DB[st.list].indexOf(e), open = st.open === i;
    if (st.list === 'feats') return featPickRow(e, i, open);
    if (st.list === 'choices') return choicePickRow(e, i, open);
    if (st.list === 'items') return itemPickRow(e, i, open);
    if (st.list === 'arms') return propPickRow(e, i, open);
    if (st.list === 'spells') return spellPickRow(e, i, open);
    if (st.list === 'races') return racePickRow(e, i, open);
    if (st.list === 'racealt') return altPickRow(e, i, open);
    if (st.list === 'archetypes') return archPickRow(e, i, open);
    if (st.list === 'traits') return traitPickRow(e, i, open);
    if (st.list === 'deities') return deityPickRow(e, i, open);
    if (st.list === 'animals' || st.list === 'familiars') return petPickRow(e, i, open);
    if (st.list === 'eidolons' || st.list === 'ucforms') return formPickRow(e, i, open);
    if (st.list === 'evolutions' || st.list === 'ucevolutions') return evoPickRow(e, i, open);
    const prof = R.isProficient(c, e);
    return `<div class="pick-row ${open ? 'open' : ''}">
      <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b>
        <small>${esc(weaponLine(e))}</small></span>${e.art ? '<span class="tag art">★ artifact</span>' : ''}${prof ? '' : '<span class="tag warn">▲ not proficient</span>'}</button>
      ${open ? `<div class="pick-body">
        <p>${esc(CAT_NAMES[e.c] || 'Firearm')} · ${esc(e.p === 'firearm' ? 'firearm' : e.p)} · ${esc(e.cost || (e.art ? 'no price' : 'free'))}</p>
        <p>Damage <b>${esc(e.dM || '—')}</b> (Small ${esc(e.dS || '—')}) · crit <b>${esc(e.crit || '×2')}</b> · ${esc(e.type || '')}${e.range ? ` · range ${esc(e.range)} ft` : ''}</p>
        ${e.k === 'magic' ? `<p><b>${esc(magicLine(e))}</b>${e.s ? ` · ${esc(e.s)}` : ''}</p>` : ''}
        ${e.art ? `<p>★ ${e.art === 'major' ? 'Major' : 'Minor'} artifact. How to destroy it: ${esc(e.kill || 'ask your GM')}.</p>` : ''}
        ${e.sp ? `<p>Special: ${esc(e.sp)}</p>` : ''}${e.g ? `<p>Groups: ${esc(e.g)}</p>` : ''}
        <p class="muted">${e.src.map((x) => { const [b, pg] = x.split(' '); return `${esc(BOOK_NAMES[b] || b)}${pg ? ` p. ${esc(pg)}` : ''}`; }).join(' · ')}</p>
        <div class="btn-row"><button class="btn small primary" data-pick-add="${i}">${st.then === 'draw' ? 'Add and draw it' : 'Add to my weapons'}</button>
          <a class="btn small" href="https://aonprd.com/${e.u ? encodeURI(e.u) : 'EquipmentWeaponsDisplay.aspx?ItemName=' + encodeURIComponent(e.n)}" target="_blank" rel="noopener">Full rules ↗</a></div>
      </div>` : ''}</div>`;
  }
}
function pickDrawer() {
  const st = drawerState;
  if (st.loading) return '<div class="grab"></div><h3>Loading the list…</h3>';
  const L = { feats: ['Feats', 'Search names, what they do, prerequisites'], items: ['Gear and magic items', 'Search names, what they do, slots'],
    weapons: ['Weapons', 'Search names, specials, groups'], traits: ['Traits & drawbacks', 'Search names, what they do, races, deities'], races: ['Races', 'Search names and racial traits'],
    archetypes: [`Archetypes for ${esc(targetClass(st.target)?.name || 'your class')}`, 'Search names, what they do, what they replace'],
    choices: [st.cslot ? `${esc(st.cslot.title || R.choiceName(st.cslot.kinds[0], true))}${st.cslot.label ? ` for ${esc(st.cslot.label)}` : ''}` : 'Class choices', 'Search names, what they do, prerequisites'],
    deities: ['Deities', 'Search names, domains, weapons, areas'], animals: ['Animal companions & mounts', 'Search names, speeds, abilities'], familiars: ['Familiars', 'Search names and what you gain'],
    eidolons: ['Eidolon base forms', 'Search forms'], evolutions: [char().pet?.kind === 'eidolon' ? `Evolutions for ${esc(char().name || 'your eidolon')}` : 'Evolutions', 'Search names and what they do'],
    ucforms: ['Eidolon subtypes and forms (Unchained)', 'Search subtypes, alignments, forms'], ucevolutions: [char().pet?.kind === 'eidolon' ? `Unchained evolutions for ${esc(char().name || 'your eidolon')}` : 'Eidolon evolutions (Unchained)', 'Search names and what they do'],
    racealt: [st.target?.trait ? `Swap ${esc(st.target.name)} for…` : `Alternate traits for ${esc(char().raceInfo?.n || 'your race')}`, 'Search names, what they do, what they replace'], spells: [`Spells for ${esc(targetCaster(st.target)?.name || 'your list')}`, 'Search names, what they do, schools'], arms: [`Special abilities for ${esc(targetThing(st.target)?.name || 'this item')}`, 'Search names and what they do'],
    ...(st.then === 'comp' ? { archetypes: ['Archetypes', 'Search names, classes, what they replace'], spells: ['Spells', 'Search names, what they do, schools'],
      arms: ['Weapon & armor special abilities', 'Search names and what they do'], evolutions: ['Eidolon evolutions', 'Search names and what they do'],
      ucevolutions: ['Eidolon evolutions (Unchained)', 'Search names and what they do'] } : {}) }[st.list];
  const sorts = sortsFor(st.list);
  const comp = st.then === 'comp';
  return `<div class="grab"></div><h3>${comp ? 'Compendium: ' : ''}${L[0]}</h3>
    ${comp && st.list !== 'evolutions' && st.list !== 'ucevolutions' ? `<p class="hint" style="margin-top:0">Anything you add goes to <b>${esc(char().name || 'this character')}</b>.${st.list === 'arms' ? ' These go on a weapon or armor: open it on the Build or Gear tab and add them there.' : ''}</p>` : ''}
    <input id="pick-q" type="search" placeholder="${L[1]}" value="${esc(st.q)}" autocomplete="off" aria-label="Search ${L[0].toLowerCase()}">
    ${st.list === 'items' && st.filters.includes('artifact') ? '<p class="hint" style="margin:8px 0 0">The artifact weapons (Axe of the Dwarvish Lords, Fork of the Forgotten One and Hammer of Thunderbolts) are in the weapon list.</p>' : ''}
    ${st.slot ? `<div class="toolbar gap-top"><button class="chip" data-pick-slot aria-pressed="true">✓ ${esc(R.SLOT_NAMES[st.slot])} slot only ×</button></div>` : ''}
    ${st.list === 'feats' && st.target?.featSlot ? `<p class="hint" style="margin:8px 0 0">${st.target.featSlot === 'extra' ? 'An extra feat, not in a slot: from an item, a story award or your GM.'
      : st.fslot ? `For ${esc(st.fslot.label)}: ${esc(R.kindText(st.fslot))}.${st.fslot.note ? ' ' + esc(st.fslot.note) + '.' : ''}` : ''}</p>` : ''}
    ${st.list === 'feats' && st.featOnly ? `<div class="toolbar gap-top"><button class="chip" data-pick-fslot aria-pressed="true">✓ ${esc(R.kindText(st.fslot))} only ×</button></div>` : ''}
    ${st.list === 'racealt' && st.target?.trait ? `<div class="toolbar gap-top"><button class="chip" data-pick-trait aria-pressed="true">✓ Replaces ${esc(st.target.name)} only ×</button></div>` : ''}
    ${st.list === 'choices' && st.cslot && st.parentOnly && choiceParents(st.cslot).length ? `<div class="toolbar gap-top"><button class="chip" data-pick-parent aria-pressed="true">✓ For your ${esc(choiceParents(st.cslot).join(' and '))} only ×</button></div>` : ''}
    ${st.list === 'choices' && st.cslot?.note ? `<p class="hint" style="margin:8px 0 0">${esc(st.cslot.note)}.</p>` : ''}
    ${st.list === 'choices' && !st.cslot ? `<label class="field gap-top"><span>Kind</span><select id="pick-kind-sel"><option value="">Every kind</option>
      ${[...new Set((DB.choices || []).map((e) => e.k))].sort((a, b) => kindLabel(a).localeCompare(kindLabel(b))).map((k) => `<option value="${esc(k)}" ${st.kind === k ? 'selected' : ''}>${esc(kindLabel(k))}</option>`).join('')}</select></label>` : ''}
    ${st.list === 'spells' && st.cls ? `<div class="toolbar gap-top"><button class="chip" data-pick-cls aria-pressed="true">✓ ${esc(cap(st.cls))} spells only ×</button></div>` : ''}
    ${st.list === 'spells' && !st.cls && comp ? `<label class="field gap-top"><span>Spell list</span><select id="pick-cls-sel">
      <option value="">Every class</option>${[...spellClasses()].sort().map((k) => `<option value="${esc(k)}">${esc(cap(k))}</option>`).join('')}</select></label>` : ''}
    ${sorts.length ? `<div class="pick-sort gap-top"><label class="field"><span>Sort by</span><select id="pick-sort">
      <option value="">${st.q ? 'Best match' : 'As listed'}</option>${sorts.map(([k, t]) => `<option value="${k}" ${st.sort === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      ${st.sort ? `<button class="chip" data-pick-dir aria-pressed="${!!st.desc}">${st.desc ? '↓ High to low' : '↑ Low to high'}</button>` : ''}</div>` : ''}
    <div class="toolbar gap-top">${PICK_FILTERS[st.list].map(([k, t]) => `<button class="chip" data-pick-filter="${k}" aria-pressed="${st.filters.includes(k)}">${t}</button>`).join('')}</div>
    <div id="pick-rules">${rulesChips()}</div>
    <div id="pick-list" class="pick-list gap-top">${pickList()}</div>
    <p class="hint">${st.list === 'ucforms' || st.list === 'ucevolutions' ? 'From Pathfinder Unchained (Open Game Content)' : 'From the Core Rulebook, the Advanced Player’s, Advanced Class and Advanced Race Guides, the Ultimate books and the Healer’s Handbook (Open Game Content)'}${HB.HB_LISTS[st.list] ? ', plus your homebrew' : ''}.${master().booksOff?.length ? ` Books switched off for ${esc(master().name || 'this character')} are left out (menu → Characters → Books).` : ''}</p>
    <div class="btn-row gap-top">${HB.HB_LISTS[st.list] ? `<button class="btn small" data-hb-new>+ Make your own ${esc(HB.HB_LISTS[st.list].toLowerCase())}</button>` : ''}
      <button class="btn ghost" data-act="close">Close</button></div>`;
}
function pickClick(e) {
  const st = drawerState;
  const f = e.target.closest('[data-pick-filter]');
  if (f) {
    const k = f.dataset.pickFilter, lvl = (x) => /^L\d$/.test(x);
    // Spell levels: one at a time.
    const others = st.list === 'spells' && lvl(k) ? st.filters.filter((x) => !lvl(x) || x === k) : st.filters;
    st.filters = others.includes(k) ? others.filter((x) => x !== k) : [...others, k]; st.open = null; st.limit = PAGE; renderDrawer(); return true;
  }
  if (e.target.closest('[data-pick-slot]')) { st.slot = ''; st.open = null; renderDrawer(); return true; }
  if (e.target.closest('[data-pick-fslot]')) { st.featOnly = false; st.open = null; renderDrawer(); return true; }
  if (e.target.closest('[data-pick-trait]')) { st.target = null; st.open = null; renderDrawer(); return true; }
  if (e.target.closest('[data-pick-parent]')) { st.parentOnly = false; st.open = null; renderDrawer(); return true; }
  if (e.target.closest('[data-pick-cls]')) { st.cls = ''; st.open = null; renderDrawer(); return true; }
  if (e.target.closest('[data-hb-new]')) { homebrewEdit(st.list, null); return true; }
  const he = e.target.closest('[data-hb-edit]'), hd = e.target.closest('[data-hb-del]');
  if (he) { homebrewEdit(st.list, store.homebrew[st.list].find((x) => x.hb === he.dataset.hbEdit)); return true; }
  if (hd) { homebrewDelete(st.list, hd.dataset.hbDel, st); return true; }
  if (e.target.closest('[data-pick-off]')) { st.showOff = !st.showOff; st.open = null; st.limit = PAGE; $('#pick-list').innerHTML = pickList(); return true; }
  if (e.target.closest('[data-pick-race]')) { st.showRace = !st.showRace; st.open = null; st.limit = PAGE; $('#pick-list').innerHTML = pickList(); return true; }
  if (e.target.closest('[data-pick-more]')) { st.limit = (st.limit || PAGE) + PAGE; $('#pick-list').innerHTML = pickList(); return true; }
  if (e.target.closest('[data-pick-dir]')) { st.desc = !st.desc; st.open = null; st.limit = PAGE; renderDrawer(); return true; }
  const o = e.target.closest('[data-pick-open]');
  if (o) { const i = Number(o.dataset.pickOpen); st.open = st.open === i ? null : i; $('#pick-list').innerHTML = pickList(); return true; }
  const a = e.target.closest('[data-pick-add]');
  if (a) { addFromList(DB[st.list][Number(a.dataset.pickAdd)], a.dataset.then || st.then); return true; }
  return false;
}
function petPickRow(e, i, open) {
  const fam = drawerState.list === 'familiars', swap = drawerState.then === 'pet-swap';
  const line = [SIZE_NAME(e.size), e.speed, fam ? e.bonus : atkText(e.atk)].filter(Boolean).join(' · ');
  const url = fam ? `MonsterDisplay.aspx?ItemName=${encodeURIComponent(e.mon)}` : `DruidCompanions.aspx?ItemName=${encodeURIComponent(e.n)}`;
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b><small>${esc(line)}</small></span>
      ${fam && e.fx ? '<span class="tag cls">✓ counted</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      ${fam ? `<p>You get: <b>${esc(e.bonus)}</b></p>` : ''}
      <p>${esc(SIZE_NAME(e.size))} ${esc(e.type || e.ctype || 'animal')} · ${esc(e.speed || '')}${e.nat ? ` · +${e.nat} natural armor` : ''}</p>
      <p>Attacks: ${esc(atkText(e.atk) || 'none')}</p><p>${esc(abLine(e.ab))}</p>
      ${[e.senses, e.sq].filter(Boolean).length ? `<p>${esc([e.senses, e.sq].filter(Boolean).join(', '))}</p>` : ''}${e.sa ? `<p>Special attacks: ${esc(e.sa)}</p>` : ''}
      ${e.adv ? `<p>At level ${e.adv.lv}: ${esc(advText(e.adv))}</p>` : ''}
      <p class="muted">${e.src.map((x) => { const [b, pg] = x.split(' '); return `${esc(BOOK_NAMES[b] || b)}${pg ? ` p. ${esc(pg)}` : ''}`; }).join(' · ')}</p>
      <div class="btn-row"><button class="btn small primary" data-pick-add="${i}">${swap ? 'Change to this' : fam ? 'Add as my familiar' : 'Add as my companion'}</button>
        <a class="btn small" href="https://aonprd.com/${url}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
// Would this evolution fit the eidolon on screen right now? (no ▲ besides the choice it still needs)
function evoTry(e) {
  const c = char();
  if (c.pet?.kind !== 'eidolon') return null;
  const x = R.newEvolution(e.n, { choice: '?' }), P = { ...c.pet, evo: [...(c.pet.evo || []), x] }, L = Math.max(1, R.num(c.pet.calc?.L));
  const E = R.eidolonCalc(P, L), was = c.pet.calc?.E || {};
  return [...R.evolutionFlags(P, x, L), E.spent > E.pool ? `${E.spent} points would be more than the pool of ${E.pool}` : '',
    E.natCount > E.maxAtk && E.natCount > R.num(was.natCount) ? `${E.natCount} natural attacks would be more than ${E.maxAtk}` : ''].filter(Boolean);
}
const evoFits = (e) => { const f = evoTry(e); return !f || !f.length; };
const srcLine = (e) => (e.src || []).map((x) => { const [b, pg] = x.split(' '); return `${esc(BOOK_NAMES[b] || b)}${pg ? ` p. ${esc(pg)}` : ''}`; }).join(' · ');
const savesLine = (e) => ['fort', 'ref', 'will'].map((k) => `${{ fort: 'Fort', ref: 'Ref', will: 'Will' }[k]} ${e.saves?.[k] === 'good' ? 'good' : 'poor'}`).join(', ');
const freeLine = (e) => (e.free || []).map((f) => `${f.n.toLowerCase()}${f.choice ? ` (${f.choice})` : ''}`).join(', ');
function formPickRow(e, i, open) {
  const swap = drawerState.then === 'pet-swap', sub = e.sub ? R.EIDOLON_SUBTYPES.find((s) => s.n === e.sub) : null;
  const evoTxt = ([n, ch]) => `${n.toLowerCase()}${ch && !ch.startsWith('*') ? ` (${ch})` : ''}`;
  const gains = (sub?.steps || []).filter((s) => !s.elem).map((s) => `${ordinal(s.lv)}: ${[...(s.add || []).map(evoTxt).map((x, i) => (i === 0 && s.drop ? `${x} in place of ${s.drop.map(evoTxt).join(' and ')}` : x)),
    s.pool ? `+${s.pool} evolution point` : '', s.note || ''].filter(Boolean).join('; ')}`);
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b><small>${esc([e.speed, atkText(e.atk)].join(' · '))}</small></span></button>
    ${open ? `<div class="pick-body">
      <p>${esc(SIZE_NAME(e.size))} · ${esc(e.speed)} · +${e.nat} natural armor · ${esc(savesLine(e))}</p>
      <p>Attacks: ${esc(atkText(e.atk))}</p><p>${esc(abLine(e.ab))}</p>
      <p>Free evolutions: ${esc(freeLine(e))}</p>
      ${sub ? `<p>${esc(e.align)}.${sub.choose === 'element' ? ' Pick air, earth, fire or water on its Build page.' : ''}</p><div class="small-note">${gains.map((g) => `<div>${esc(g)}</div>`).join('')}</div>` : ''}
      <p class="muted">${srcLine(e)}</p>
      <div class="btn-row">${drawerState.then === 'comp' ? '' : `<button class="btn small primary" data-pick-add="${i}">${swap ? 'Change to this' : 'Add as my eidolon'}</button>`}
        <a class="btn small" href="https://aonprd.com/${sub ? 'EidolonUCSubtypes.aspx' : 'EidolonBaseForms.aspx'}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
function evoPickRow(e, i, open) {
  const comp = drawerState.then === 'comp', flags = comp ? null : evoTry(e);
  const need = [e.lv ? `summoner level ${e.lv}` : '', e.forms ? `${e.forms.join(' or ').toLowerCase()} form` : '', e.subs ? `${e.subs.join(', ').toLowerCase()} subtype` : '',
    ...(e.needs || []).map((x) => (Array.isArray(x) ? x.join(' or ') : x).toLowerCase()), ...(e.also || []).map((x) => x.toLowerCase())].filter(Boolean);
  return `<div class="pick-row ${open ? 'open' : ''}">
    <button class="pick-head" data-pick-open="${i}" aria-expanded="${open}"><span class="grow"><b>${esc(e.n)}</b><small>${e.cost} point${e.cost > 1 ? 's' : ''} · ${esc(e.s)}</small></span>
      ${R.EVO_COUNTED.has(e.n) ? '<span class="tag cls">✓ counted</span>' : ''}${flags?.length ? '<span class="tag warn">▲</span>' : ''}</button>
    ${open ? `<div class="pick-body">
      <p>${esc(e.s)}.</p>
      <p>Costs <b>${e.cost}</b> point${e.cost > 1 ? 's' : ''}${R.EVO_MORE.includes(e.n) ? ', more for a stronger version' : ''}${e.rep ? ' · can be taken more than once' : ''}.</p>
      ${need.length ? `<p>Needs: ${esc(need.join(', '))}.</p>` : ''}
      ${flags?.length ? `<p class="warn-text">▲ ${esc(flags.join('; '))}.</p>` : ''}
      <p class="muted">${srcLine(e)}</p>
      <div class="btn-row">${comp ? '' : `<button class="btn small primary" data-pick-add="${i}">Add to ${esc(char().name || 'my eidolon')}</button>`}
        <a class="btn small" href="https://aonprd.com/${e.u || 'SummonerEvolutions.aspx'}" target="_blank" rel="noopener">Full rules ↗</a></div>
    </div>` : ''}</div>`;
}
function addFromList(entry, then) {
  if (drawerState?.list === 'choices') { addChoice(entry); return; }
  const c = char(), before = JSON.parse(JSON.stringify(c)), st = R.actionState(c);
  if (drawerState?.list === 'deities') {
    c.deity = entry.n; closeDrawer(); touched(); render();
    toast(`${entry.n} is your deity${R.deityClasses(c).length ? `: ${R.deityWeapon(c)} counts as proficient` : ''}.`, 'Undo', () => restoreChar(before)); return;
  }
  if (drawerState?.list === 'evolutions' || drawerState?.list === 'ucevolutions') {
    const m = master(), b4 = JSON.parse(JSON.stringify(m));
    if (c.pet?.kind !== 'eidolon') { closeDrawer(); return; }
    c.pet.evo = [...(c.pet.evo || []), R.newEvolution(entry.n)];
    closeDrawer(); touched(); render();
    toast(`${entry.n} added (${entry.cost} point${entry.cost > 1 ? 's' : ''}).`, 'Undo', () => restoreMaster(b4)); return;
  }
  if (['animals', 'familiars', 'eidolons', 'ucforms'].includes(drawerState?.list)) {
    const kind = { familiars: 'familiar', eidolons: 'eidolon', ucforms: 'eidolon' }[drawerState.list] || 'animal', m = master(), b4 = JSON.parse(JSON.stringify(m));
    if (then === 'pet-swap' && c.pet) {
      const was = c.pet.base?.n || '';
      if (!c.name || c.name === was.split(',')[0].split(' (')[0]) c.name = entry.n.split(',')[0].split(' (')[0];
      if (kind === 'eidolon') c.pet.evo = [...R.eidolonFree(entry), ...(c.pet.evo || []).filter((x) => !x.free)];
      c.pet.base = entry; c.speed.base = R.num(entry.spd);
      closeDrawer(); touched(); render();
      toast(`Now ${entry.n}.`, 'Undo', () => restoreMaster(b4)); return;
    }
    const p = R.addPet(m, kind, entry);
    if (store.settings.tab === 'create') {   // keep going with the steps; its own sheet waits until the end
      closeDrawer(); touched(); render();
      toast(`${p.name} added as your ${R.PET_KINDS[kind].toLowerCase()}. Its sheet is behind the paw at the top.`, 'Undo', () => restoreMaster(b4)); return;
    }
    store.settings.pet = p.id; closeDrawer(); touched(); goTab('sheet');
    toast(`${p.name} added as your ${R.PET_KINDS[kind].toLowerCase()}. The paw at the top switches back.`, 'Undo', () => restoreMaster(b4));
    return;
  }
  if (drawerState?.list === 'races') { chooseRace(entry, before); return; }
  if (drawerState?.list === 'archetypes') {
    const cl = archClass(entry);
    if (!cl) { closeDrawer(); return; }
    const have = cl.arch.find((a) => a.k === entry.k), clash = have ? [] : R.archClashWith(cl, entry);
    cl.arch = have ? cl.arch.filter((a) => a !== have) : [...cl.arch, R.archFromEntry(entry)];
    closeDrawer(); touched(); render();
    toast(have ? `${entry.n} taken off ${cl.name}.` : `${cl.name}: ${entry.n} added.${clash.length ? ` ▲ Clashes with ${clash.map((x) => x.a).join(', ')}; check with your GM.` : ''}`, 'Undo', () => restoreChar(before));
    return;
  }
  if (drawerState?.list === 'traits') {
    const have = c.traits.find((t) => R.traitKey(t.n) === R.traitKey(entry.n));
    const flags = have ? [] : traitWouldFlag(entry);
    if (have) R.removeTrait(c, have.id); else R.addTrait(c, entry);
    closeDrawer(); touched(); render();
    const counts = traitCountsText(entry);
    toast(have ? `${entry.n} removed.` : `${entry.n} added.${counts ? ' The app counts it for you.' : ''}${flags.length ? ` ▲ ${flags[0]}.` : ''}`, 'Undo', () => restoreChar(before));
    return;
  }
  if (drawerState?.list === 'racealt') {
    const on = !c.raceInfo.traits.some((t) => R.traitKey(t.n) === R.traitKey(entry.n));
    R.swapTrait(c, entry, on);
    closeDrawer(); touched(); render();
    toast(on ? `${entry.n} swapped in${entry.rep.length ? ` for ${entry.rep.join(', ')}` : ''}.` : `${entry.n} swapped back out.`, 'Undo', () => restoreChar(before));
    return;
  }
  if (drawerState?.list === 'spells') {
    const to = drawerState.then === 'comp' ? compCaster(entry) : null;
    const k = to ? to.k : targetCaster(drawerState.target);
    if (!k) { closeDrawer(); return; }
    const sp = R.spellFromEntry(entry, to ? to.cls : drawerState.cls);
    k.spells.push(sp);
    closeDrawer(); touched(); render();
    toast(`${sp.name} added at level ${sp.level}.`, 'Undo', () => restoreChar(before));
    return;
  }
  if (drawerState?.list === 'arms') {
    const x = targetThing(drawerState.target);
    if (!x) { closeDrawer(); return; }
    x.props = [...(x.props || []), R.newProp(entry)];
    if (entry.b && R.num(x.enh) < 1) x.enh = 1;
    closeDrawer(); touched(); render();
    const warn = R.magicWarnings(x);
    toast(`${x.name}: ${entry.n} added. Counts as +${R.bonusTotal(x)} in all.${warn.length ? ' ▲ ' + warn[0] + '.' : ''}`, 'Undo', () => restoreChar(before));
    return;
  }
  if (drawerState?.list === 'items') {
    const g = R.gearFromEntry(entry), drawerSlot = drawerState.slot;
    c.gear.push(g);
    closeDrawer(); touched();
    if (then === 'wear') { putInSlot(g, drawerSlot || wearSlot(c, g)); return; }
    render();
    const fx = R.describeEffects(g.effects);
    toast(`${g.name} added to your pack.${fx ? ` ${fx} while ${g.fits.length ? 'worn' : 'on'}.` : ''}`, 'Undo', () => restoreChar(before));
    return;
  }
  if (drawerState?.list === 'feats') {
    const unmet = waived(drawerState.fslot, entry) ? [] : R.featUnmet(c, D, entry), rule = R.featRule(entry.n);
    const tg = drawerState.target || {};
    if (tg.replace) R.removeFeat(c, tg.replace);
    const nf = R.addFeat(c, { name: entry.n, slot: tg.featSlot || '', ...(entry.hb ? { s: entry.s, fx: (entry.fx || []).map((x) => ({ ...x })) } : {}) });
    closeDrawer(); touched(); render();
    if (tg.featSlot) toast(`${entry.n} ${tg.featSlot === 'extra' ? 'added as an extra feat' : `put in ${slotName(nf.slot)}`}.${unmet.length ? ` ▲ Missing: ${unmet.join(', ')}.` : ''}`, 'Undo', () => restoreChar(before));
    if (tg.featSlot) return;
    const extra = rule?.choice ? ` Pick the ${rule.choice} on Build.` : rule?.preset ? ' Its switch is on the Combat tab.' : rule || entry.fx?.length ? ' The app counts it for you.' : '';
    toast(`${entry.n} added.${extra}${unmet.length ? ` ▲ Missing: ${unmet.join(', ')}.` : ''}`, 'Undo', () => restoreChar(before));
    return;
  }
  const w = R.attackFromEntry(entry, D.size.key, c);
  c.attacks.push(w);
  let traded = '';
  if (then === 'draw') { R.equip(c, w, R.defaultSlot(w), 'swap'); traded = R.spendAction(c, 'move', { key: 'draw', name: `Draw ${w.name}`, undo: R.actionChanges(st, c) }); }
  closeDrawer(); touched(); render();
  toast(`${w.name} ${then === 'draw' ? `in hand${traded ? ` (${traded})` : ''}` : 'added to your weapons'}${w.proficient ? '' : '. Not proficient: −4 to hit'}.`, 'Undo', () => restoreChar(before));
}

// ---------- Sharing by link and QR code ----------
// Share a character (the open one, or a Characters-card row's since 0.88.5) as a link and QR code.
async function openShare(c = char()) {
  openDrawer({ type: 'share', name: c.name || 'this character' });
  try {
    const link = await Share.shareLink(c, location.origin + location.pathname);
    if (drawerState?.type === 'share') { drawerState.link = link; drawerState.name = c.name || 'this character'; renderDrawer(); }
  } catch (e) { closeDrawer(); toast('Couldn’t make a link: ' + e.message); }
}
function shareDrawer() {
  const st = drawerState, head = `<div class="grab"></div><h3>Share ${esc(st.name)}</h3>`;
  if (!st.link) return head + '<p class="hint">Packing…</p>';
  const L = st.link, dense = L.modules > 77;
  const code = L.svg
    ? `<button class="qr-box" data-share="big" aria-label="Show the code full screen">${L.svg}</button>
       <p class="hint">${dense ? 'This character has a lot in it, so the code is dense. Scan it from a PC screen, or tap it to fill the screen. If it won’t scan, send the link instead.'
         : 'On the other phone, point the camera at this code and open the link. Tap the code to fill the screen.'}</p>`
    : '<p class="hint">This character is too big for a QR code. Send the link instead.</p>';
  return head + code + `<div class="btn-row gap-top">${navigator.share ? '<button class="btn primary" data-share="send">Send link</button>' : ''}
      <button class="btn ${navigator.share ? '' : 'primary'}" data-share="copy">Copy link</button><button class="btn ghost" data-act="close">Close</button></div>
    <p class="hint">The link holds the whole character, so nothing is stored online. Opening it in Chrome adds a copy to Hero Ledger on that device. If the character is already there, it asks before replacing it.</p>`;
}
async function shareAction(what) {
  const L = drawerState?.link;
  if (!L) return;
  if (what === 'big') {
    const d = document.createElement('div');
    d.className = 'qr-full'; d.innerHTML = L.svg + '<p>Tap to close</p>';
    d.addEventListener('click', () => d.remove());
    document.body.append(d);
    return;
  }
  if (what === 'send') {
    try { await navigator.share({ title: `${drawerState.name} (Hero Ledger)`, url: L.url }); }
    catch (e) { if (e.name !== 'AbortError') toast('Couldn’t open sharing. Use Copy link instead.'); }
    return;
  }
  try { await navigator.clipboard.writeText(L.url); toast('Link copied. Paste it into a message or email.'); }
  catch { toast('Couldn’t copy here. Use Send link instead.'); }
}
// Opened from a shared link: offer to add the character, and take it out of the address bar.
async function receiveLink() {
  const payload = Share.payloadFrom(location.hash);
  if (!payload) return;
  history.replaceState(null, '', location.pathname + location.search);
  let c;
  try { c = await Share.unpack(payload); }
  catch { toast('That link is cut off or damaged. Ask for it to be sent again.'); return; }
  const d = R.compute(c);
  const yes = await ask({ title: `Add ${c.name || 'this character'}?`,
    body: `${esc(classLine(c))} · HP ${d.hp.max}. This came from a shared link.`,
    buttons: [{ label: 'Add', value: true, cls: 'primary' }, { label: 'Cancel', value: false }] });
  if (yes) importCharacters([c]);
}
addEventListener('hashchange', receiveLink);

// ---------- Theme, toast, updates ----------
// The display font for names, card titles, crests and the loading screen (style.css html[data-font]).
const FONTS = [['cinzel', 'Cinzel'], ['alegreya', 'Alegreya'], ['fell', 'IM Fell English'], ['marcellus', 'Marcellus'], ['cormorant', 'Cormorant'], ['uncial', 'Uncial'], ['book', 'Book serif']];
function applyFont() {
  const f = store.settings.font || 'cinzel';
  if (f === 'cinzel' || !FONTS.some(([k]) => k === f)) delete document.documentElement.dataset.font; else document.documentElement.dataset.font = f;
}
function applyTheme() {
  const t = store.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#12141a' : '#f3f1ec';
}
let toastTimer;
// Undo lives in the header (0.88.1): the message shows briefly, and an undo arrow sits by the Build button until you undo,
// make any other change, or switch characters. It only waits for this tap's own changes to finish before it counts edits.
function toast(msg, actionLabel, action) {
  if (actionLabel === 'Undo') {
    const u = { msg, action, who: master().id, ver: -1 };
    ui.undo = u;
    setTimeout(() => { if (ui.undo === u) { u.ver = editVer; renderTop(); } }, 0);
    actionLabel = '';
  }
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
  t.hidden = false;
  if (actionLabel) t.querySelector('button').onclick = () => { t.hidden = true; action(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, actionLabel ? 15000 : 3500);
}
const undoReady = () => !!ui.undo && ui.undo.ver === editVer && ui.undo.who === master().id;
function runUndo() {
  if (!undoReady()) { ui.undo = null; renderTop(); return; }
  const u = ui.undo; ui.undo = null;
  u.action();
  $('#toast').hidden = true;
  toast(`Undone: ${lowerFirst(u.msg.replace(/\.$/, ''))}.`);
  render();
}

// ---------- Party at the table (0.85) ----------
// Phones at one table join a party by its code (party.js has the messages). Players share buffs, check on each other
// (the GM decides what a check shows) and the GM sees everyone's numbers and can change a sheet. While in a party,
// store.settings.party = { code, role: 'player' | 'gm' } (rejoined on load); store.settings.partyMe is this device's id.
const party = { link: null, members: {}, offers: [], checks: [], reveals: {}, pending: {}, sent: '', share: null, shareTo: null, dirty: false };
const inParty = () => !!(party.link && store.settings.party);
const partyRole = () => store.settings.party?.role;
const partyMe = () => store.settings.partyMe || (store.settings.partyMe = R.uid());
const partyPlayers = () => Object.entries(party.members).filter(([, m]) => m.role !== 'gm');
// What the others get: the numbers a GM keeps an eye on, never the whole character.
function partySummary() {
  const c = master(), d = c === char() ? D : R.compute(c), per = d.skills.find((s) => s.key === 'perception');
  return { n: c.name || 'Unnamed', cls: classLine(c), hp: d.hp.current, max: d.hp.max, temp: R.num(d.hp.temp),
    ac: d.ac.total, touch: d.touch.total, flat: d.flat.total, fort: d.saves.fort.total, ref: d.saves.ref.total, will: d.saves.will.total,
    init: d.init.total, per: per ? per.total : 0, cond: Object.keys(c.conditions || {}).filter((k) => c.conditions[k]),
    buffs: (c.buffs || []).filter((b) => b.active).map((b) => b.name || 'Effect') };
}
function partyJoin(code, role) {
  partyLeave(true);
  const was = store.settings.party;
  store.settings.party = { code, role, reveals: was?.code === code ? was.reveals || {} : {} }; save();
  party.reveals = store.settings.party.reveals;   // what the GM showed me survives the app being closed
  party.link = Party.connect(code, partyMe(), partyMsg);
}
function partyLeave(keep) {
  if (party.link) { party.link.send({ t: 'bye' }); party.link.close(); }
  Object.assign(party, { link: null, members: {}, offers: [], checks: [], reveals: {}, pending: {}, sent: '', share: null, shareTo: null });
  if (keep && store.settings.party) party.reveals = store.settings.party.reveals || {};
  if (!keep) { store.settings.party = null; save(); }
}
const partySend = (m) => party.link?.send(m);
// Send my summary when it changed (called after every render), and end the buffs I shared once they're off my sheet.
function partyPulse(force) {
  if (!inParty()) return;
  if (partyRole() === 'gm') { if (force) partySend({ t: 'state', role: 'gm' }); return; }
  for (const b of master().buffs || []) if (b.shared && !b.active) { partySend({ t: 'end', key: b.shared }); delete b.shared; save(); }
  const s = partySummary(), j = JSON.stringify(s);
  if (!force && j === party.sent) return;
  party.sent = j; partySend({ t: 'state', role: 'player', s });
}
// Redraw for a message, but not under a field someone is typing in (the GM's damage box): wait until they leave it.
function partyRender() {
  const a = document.activeElement;
  if (a && a.closest?.('#view') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { party.dirty = true; return; }
  render();
}
function partyMsg(m) {
  const me = partyMe(), gm = partyRole() === 'gm';
  switch (m.t) {
    case 'open': partySend({ t: 'hello', role: partyRole(), n: gm ? 'GM' : master().name }); partyPulse(true); return;
    case 'hello': party.members[m.from] = { ...(party.members[m.from] || {}), role: m.role, n: m.n }; partyPulse(true); break;
    case 'state': party.members[m.from] = { role: m.role, n: m.s?.n || 'GM', s: m.s }; break;
    case 'bye': delete party.members[m.from]; break;
    case 'offer':
      party.pending[m.key] = { ...m, open: [...m.to] };   // who hasn't answered yet (the GM can add it for them)
      if (!gm && m.to.includes(me)) { if (m.force) takeOffer(m); else if (!party.offers.some((o) => o.key === m.key)) party.offers.push(m); }
      break;
    case 'took': { const p = party.pending[m.key]; if (p) p.open = p.open.filter((x) => x !== m.from); break; }
    case 'end': endShared(m.key); delete party.pending[m.key]; break;
    case 'force': if (m.to === me && !gm) { const o = party.offers.find((x) => x.key === m.key) || party.pending[m.key]; if (o) takeOffer({ ...o, force: true, gm: true }); } break;
    case 'check': if (gm) party.checks.push(m); break;
    case 'reveal':
      if (m.to !== me) return;
      save();
      if (m.level === 'none') { delete party.reveals[m.target]; toast(`The GM: you can’t tell how ${m.s?.n || 'they'} is doing.`); }
      else { party.reveals[m.target] = { level: m.level, s: m.s, at: Date.now() }; toast(`The GM showed you how ${m.s?.n || 'they'} is doing.`); }
      break;
    case 'gm': if (m.target === me && !gm) gmChange(m); return;
    default: return;
  }
  partyRender();
}
// A shared buff goes on my sheet as an effect of my own, marked with where it came from.
function takeOffer(o) {
  const c = master();
  party.offers = party.offers.filter((x) => x.key !== o.key);
  if (!c.buffs.some((b) => b.party?.key === o.key)) {
    c.buffs.push({ id: R.uid(), preset: 'custom', name: o.n, active: true, rounds: '', trackerId: '', cl: '', durRounds: '',
      effects: (o.fx || []).map((e) => ({ ...e })), notes: `From ${o.by}.${o.note ? ' ' + o.note : ''}`, party: { key: o.key, by: o.by } });
  }
  partySend({ t: 'took', key: o.key, ok: true });
  touched(); partyRender();
  if (o.gm) toast(`${o.n} from ${o.by}, added by the GM.`); else if (o.force) toast(`${o.n} added by ${o.by}.`);
}
function endShared(key) {
  party.offers = party.offers.filter((x) => x.key !== key);
  const c = master(), b = (c.buffs || []).find((x) => x.party?.key === key);
  if (!b) return;
  c.buffs = c.buffs.filter((x) => x !== b); touched();
  toast(`${b.name} ended (${b.party.by}).`);
}
function shareBuff(b, ids) {
  const c = master(), p = R.PRESETS[b.preset];
  const key = `${partyMe()}:${b.id}:${Date.now().toString(36)}`;
  if (b.shared) partySend({ t: 'end', key: b.shared });
  partySend({ t: 'offer', to: ids, key, n: b.name || 'Effect', fx: (b.effects || []).map((e) => ({ ...e })), note: b.notes && !b.fromClass ? b.notes : (p?.note || ''), by: c.name || 'An ally' });
  party.pending[key] = { key, to: ids, open: [...ids], n: b.name };
  b.shared = key; party.share = null; save();
  toast(`${b.name} sent to ${ids.length === 1 ? party.members[ids[0]]?.n || '1 player' : ids.length + ' players'}.`);
}
// The GM's change to my sheet: damage (temp HP first, like the HP drawer), healing, or a condition.
function gmChange(m) {
  const c = master(), hp = c.hp, n = Math.max(0, Math.floor(R.num(m.n)));
  if (m.op === 'damage') { const t = Math.min(R.num(hp.temp), n); hp.temp = R.num(hp.temp) - t; hp.damage = R.num(hp.damage) + n - t; toast(`The GM: ${n} damage.`); }
  else if (m.op === 'heal') { hp.damage = Math.max(0, R.num(hp.damage) - n); hp.nonlethal = Math.max(0, R.num(hp.nonlethal) - n); toast(`The GM: healed ${n} HP.`); }
  else if (m.op === 'cond' && R.CONDITIONS[m.k]) { (c.conditions = c.conditions || {})[m.k] = true; toast(`The GM: you’re ${R.CONDITIONS[m.k].name.toLowerCase()}.`); }
  else if (m.op === 'uncond' && R.CONDITIONS[m.k]) { if (c.conditions) delete c.conditions[m.k]; toast(`The GM: no longer ${R.CONDITIONS[m.k].name.toLowerCase()}.`); }
  else return;
  touched(); partyRender();
}
function partyCheck(target) {
  const c = master(), d = c === char() ? D : R.compute(c), sk = d.skills.find((s) => s.key === 'heal');
  const d20 = rollDie(), total = d20 + (sk ? sk.total : 0);
  partySend({ t: 'check', target, skill: 'Heal', d20, total });
  toast(`Heal ${total} (rolled ${d20}). Asked the GM.`);
}
const condNames = (keys) => (keys || []).map((k) => R.CONDITIONS[k]?.name || k);
// Buffs offered to me, on every tab, until I answer.
function partyOffers() {
  if (!inParty() || !party.offers.length) return '';
  return party.offers.map((o) => `<section class="card party-offer">
    ${head(`${o.n} from ${o.by}`, 'sparkle')}<p class="small-note" style="margin:0 0 8px">${esc([R.describeEffects(o.fx || []), o.note].filter(Boolean).join('. '))}</p>
    <div class="btn-row"><button class="btn primary" data-act="party-take" data-key="${esc(o.key)}">Accept</button><button class="btn" data-act="party-skip" data-key="${esc(o.key)}">Not now</button></div></section>`).join('');
}
// After switching on a buff that can be shared: who gets it.
function partyShareCard(c) {
  const b = party.share && master().buffs.find((x) => x.id === party.share), list = partyPlayers();
  if (!b || !list.length) return '';
  const to = party.shareTo || new Set(list.map(([id]) => id));
  const all = list.every(([id]) => to.has(id));
  return `<section class="card party-offer">${head(`${b.name || 'Effect'} is on`, 'sparkle')}<p class="small-note" style="margin:0 0 8px">Share it with the party?</p>
    <div class="chips"><button class="chip" data-act="party-to" data-id="*" aria-pressed="${all}">${all ? '✓ ' : ''}Everyone</button>${list.map(([id, m]) =>
      `<button class="chip" data-act="party-to" data-id="${esc(id)}" aria-pressed="${to.has(id)}">${to.has(id) ? '✓ ' : ''}${esc(m.n)}</button>`).join('')}</div>
    <div class="btn-row gap-top"><button class="btn primary" data-act="party-send" ${to.size ? '' : 'disabled'}>Send to ${to.size}</button><button class="btn" data-act="party-mine">Just me</button></div>
    <p class="small-note" style="margin:8px 0 0">Ending it takes it off everyone.</p></section>`;
}
// The player's party card: who's here, and what I've learned about each of them.
function partyCard() {
  const code = store.settings.party.code, list = Object.entries(party.members);
  const rows = list.map(([id, m]) => {
    if (m.role === 'gm') return `<div class="on-row"><span class="grow"><b>GM</b><small>Running the game</small></span><span class="tag">● here</span></div>`;
    const r = party.reveals[id];
    let tag;
    if (!r) tag = `<span class="tag">? Unknown</span><button class="btn small" data-act="party-check" data-id="${esc(id)}">Check on</button>`;
    else if (r.level === 'exact') tag = `<span class="tag cls">HP ${r.s.hp} / ${r.s.max}${r.s.cond?.length ? ' · ' + esc(condNames(r.s.cond).join(', ')) : ''}</span>`;
    else { const st = Party.hpState(r.s.hp, r.s.max); tag = `<span class="tag ${st.k === 'unhurt' ? 'cls' : 'warn'}">${st.mark} ${st.t}</span>`; }
    if (r) tag += `<button class="link" data-act="party-check" data-id="${esc(id)}">Check again</button>`;
    return `<div class="on-row"><span class="grow"><b>${esc(m.n)}</b><small>${esc([m.s?.cls, r ? `checked ${Party.ago(r.at)}${r.level === 'exact' ? ' · GM showed exact' : ''}` : ''].filter(Boolean).join(' · '))}</small></span>${tag}</div>`;
  }).join('');
  return `<section class="card">
    <div class="card-head">${head('Party', 'people')}<span class="tag">Code ${esc(code)} · ${list.length + 1} here</span></div>
    <p class="small-note" style="margin:0 0 4px">You see what you’ve checked on. The GM decides how much.</p>
    ${rows || '<p class="hint">No one else yet. Give the others the code; they join from Menu → Party.</p>'}</section>`;
}
// The GM's table: checks waiting for an answer, then a row per player with their numbers and the GM's controls.
function gmCard() {
  const code = store.settings.party.code, list = partyPlayers().filter(([, m]) => m.s);
  const checks = party.checks.map((ch, i) => {
    const who = party.members[ch.from]?.n || 'Someone', t = party.members[ch.target];
    return `<div class="party-ask"><b>${esc(who)} checks on ${esc(t?.n || 'someone')}</b><small>${esc(ch.skill)} ${ch.total} (rolled ${ch.d20})${t?.s ? ` · ${esc(t.n)} is at ${t.s.hp} / ${t.s.max} HP` : ''}</small>
      <div class="btn-row"><button class="btn small primary" data-act="gm-reveal" data-i="${i}" data-level="status">Show status</button>
      <button class="btn small" data-act="gm-reveal" data-i="${i}" data-level="exact">Show exact</button><button class="btn small" data-act="gm-reveal" data-i="${i}" data-level="none">Nothing</button></div></div>`;
  }).join('');
  const spells = Object.entries(R.PRESETS).filter(([, p]) => p.group === 'Spells');
  const rows = list.map(([id, m]) => {
    const s = m.s, st = Party.hpState(s.hp, s.max), waits = Object.values(party.pending).filter((p) => p.open?.includes(id) && !p.force);
    return `<div class="party-gm">
      <div class="party-top"><b>${esc(s.n)}</b><span class="tag ${st.k === 'unhurt' ? 'cls' : 'warn'}">${st.mark} ${s.hp} / ${s.max} HP${s.temp ? ` · +${s.temp}` : ''}</span></div>
      <small class="muted">${esc(s.cls)}</small>
      <div class="party-stats"><span>AC <b>${s.ac}</b></span><span>Touch <b>${s.touch}</b></span><span>Flat <b>${s.flat}</b></span><span>Init <b>${signed(s.init)}</b></span>
        <span>Fort <b>${signed(s.fort)}</b></span><span>Ref <b>${signed(s.ref)}</b></span><span>Will <b>${signed(s.will)}</b></span><span>Perc <b>${signed(s.per)}</b></span></div>
      ${s.cond.length || s.buffs.length ? `<div class="chips">${s.cond.map((k) => `<button class="chip" data-act="gm-uncond" data-id="${esc(id)}" data-k="${esc(k)}" title="Remove">${esc(R.CONDITIONS[k]?.name || k)} ×</button>`).join('')}${s.buffs.map((n) => `<span class="tag cls">${esc(n)}</span>`).join(' ')}</div>` : ''}
      ${waits.map((p) => `<div class="party-wait"><small>Waiting: ${esc(p.n)}${p.by ? ` from ${esc(p.by)}` : ''}</small><button class="btn small" data-act="gm-force" data-id="${esc(id)}" data-key="${esc(p.key)}">Add it now</button></div>`).join('')}
      <div class="party-ctl"><input type="number" inputmode="numeric" min="0" class="gm-n" data-id="${esc(id)}" placeholder="HP" aria-label="HP for ${esc(s.n)}">
        <button class="btn small" data-act="gm-hp" data-op="damage" data-id="${esc(id)}">Damage</button><button class="btn small" data-act="gm-hp" data-op="heal" data-id="${esc(id)}">Heal</button></div>
      <div class="party-ctl"><select class="gm-cond" data-id="${esc(id)}" aria-label="Add a condition"><option value="">Add condition…</option>${Object.entries(R.CONDITIONS).filter(([k]) => !s.cond.includes(k)).map(([k, d]) => `<option value="${k}">${esc(d.name)}</option>`).join('')}</select>
        <select class="gm-buff" data-id="${esc(id)}" aria-label="Add a buff"><option value="">Add buff…</option>${spells.map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join('')}</select></div>
    </div>`;
  }).join('');
  return `<section class="card">
    <div class="card-head">${head('Table', 'people')}<span class="tag">Code ${esc(code)} · ${list.length} player${list.length === 1 ? '' : 's'}</span></div>
    ${checks}${rows || '<p class="hint">No players yet. They join from Menu → Party with the code above.</p>'}</section>`;
}
function partyMenu() {
  const p = store.settings.party;
  if (!Party.RELAY && !devHost && !p) return '';   // until the party server runs, only the test server shows it
  if (p) return `<section class="card">${head('Party', 'people')}
    <p>In party <b>${esc(p.code)}</b> as ${p.role === 'gm' ? 'the GM' : 'a player'}${p.role === 'gm' ? '' : ` (${esc(master().name || 'Unnamed')})`}.</p>
    <p class="hint">${p.role === 'gm' ? 'Your table is on the Combat tab.' : 'Your party is on the Combat tab. Buffs you share and checks you make go to the others.'}</p>
    <div class="btn-row"><button class="btn" data-act="party-leave">Leave the party</button></div></section>`;
  return `<section class="card">${head('Party', 'people')}
    <p class="hint" style="margin-top:0">Link the phones at your table: share buffs, check on each other, and let the GM see the party. Only those numbers are sent, never whole characters.</p>
    <label class="field"><span>Party code</span><input id="party-code" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="KX4P"></label>
    <div class="btn-row gap-top"><button class="btn primary" data-act="party-join">Join</button><button class="btn" data-act="party-new">Start a party</button><button class="btn" data-act="party-gm">Run a game (GM)</button></div>
    ${Party.RELAY ? '' : '<p class="hint">Test mode: links the tabs of this browser on this device only, until the party server is set up.</p>'}</section>`;
}
// Clicks for the party (from the view's click handler). True when handled.
function partyAct(act, b) {
  const c = master();
  switch (act) {
    case 'party-join': { const code = Party.cleanCode($('#party-code')?.value); if (code.length < 4) { toast('Enter the 4-letter code from your GM.'); $('#party-code')?.focus(); return true; } partyJoin(code, 'player'); toast(`Joined party ${code}.`); render(); return true; }
    case 'party-new': case 'party-gm': { const code = Party.newCode(); partyJoin(code, act === 'party-gm' ? 'gm' : 'player'); toast(`Party ${code} started. Give the others this code.`); render(); return true; }
    case 'party-leave': partyLeave(); toast('Left the party.'); render(); return true;
    case 'party-take': { const o = party.offers.find((x) => x.key === b.dataset.key); if (o) takeOffer(o); return true; }
    case 'party-skip': party.offers = party.offers.filter((x) => x.key !== b.dataset.key); partySend({ t: 'took', key: b.dataset.key, ok: false }); render(); return true;
    case 'party-share': party.share = b.dataset.id; party.shareTo = null; render(); return true;
    case 'party-to': {
      const list = partyPlayers().map(([id]) => id), to = party.shareTo || new Set(list), id = b.dataset.id;
      if (id === '*') party.shareTo = list.every((x) => to.has(x)) ? new Set() : new Set(list);
      else { if (to.has(id)) to.delete(id); else to.add(id); party.shareTo = to; }
      render(); return true;
    }
    case 'party-send': { const x = c.buffs.find((y) => y.id === party.share), to = [...(party.shareTo || new Set(partyPlayers().map(([id]) => id)))]; if (x && to.length) shareBuff(x, to); render(); return true; }
    case 'party-mine': party.share = null; render(); return true;
    case 'party-check': partyCheck(b.dataset.id); return true;
    case 'gm-reveal': {
      const ch = party.checks[+b.dataset.i]; if (!ch) return true;
      party.checks.splice(+b.dataset.i, 1);
      partySend({ t: 'reveal', to: ch.from, target: ch.target, level: b.dataset.level, s: party.members[ch.target]?.s || { n: party.members[ch.target]?.n } });
      render(); return true;
    }
    case 'gm-hp': {
      const el = $(`.gm-n[data-id="${CSS.escape(b.dataset.id)}"]`), n = Math.floor(R.num(el?.value));
      if (!(n > 0)) { el?.focus(); return true; }
      partySend({ t: 'gm', target: b.dataset.id, op: b.dataset.op, n }); el.value = '';
      toast(`${b.dataset.op === 'damage' ? `${n} damage to` : `Healed ${n} HP for`} ${party.members[b.dataset.id]?.n || 'them'}.`); return true;
    }
    case 'gm-uncond': partySend({ t: 'gm', target: b.dataset.id, op: 'uncond', k: b.dataset.k }); return true;
    case 'gm-force': { partySend({ t: 'force', key: b.dataset.key, to: b.dataset.id }); const p = party.pending[b.dataset.key]; if (p) p.open = p.open.filter((x) => x !== b.dataset.id); render(); return true; }
    default: return false;
  }
}
// The GM's two lists: a condition or a spell for one player, sent as soon as it's picked.
function partyChange(el) {
  if (!el.classList.contains('gm-cond') && !el.classList.contains('gm-buff')) return false;
  const id = el.dataset.id, k = el.value; el.value = '';
  if (!k) return true;
  if (el.classList.contains('gm-cond')) partySend({ t: 'gm', target: id, op: 'cond', k });
  else { const p = R.PRESETS[k]; partySend({ t: 'offer', to: [id], key: `gm:${k}:${Date.now().toString(36)}`, n: p.name, fx: p.effects.map((e) => ({ ...e })), note: p.note || '', by: 'the GM', force: true }); toast(`${p.name} added for ${party.members[id]?.n || 'them'}.`); }
  return true;
}
view.addEventListener('focusout', () => { if (party.dirty) { party.dirty = false; setTimeout(render, 0); } });

let swReg = null;
const devHost = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw');
if ('serviceWorker' in navigator && !devHost) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return; reloading = true; saveNow(); location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    swReg = reg;
    const offer = () => { if (ui.upd === 'checking') return; ui.upd = 'ready'; toast('A new version is ready.', 'Update now', () => reg.waiting?.postMessage('skipWaiting')); };
    // An update downloaded last time: apply it straight away, before anything is touched.
    if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage('skipWaiting');
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch((e) => console.warn('Service worker failed', e));
}
// About → Check for updates (0.89.5): the button itself answers. It lights up as "Update available" (tap to update) or greys out
// as "You're on the newest version". ui.upd: '' (not checked), 'checking', 'ready', 'latest' or 'error'.
function updateButton() {
  if (ui.upd === 'ready') return '<button class="btn small primary upd-ready" data-act="apply-update">Update available</button>';
  if (ui.upd === 'latest') return `<button class="btn small" disabled>You’re on the newest version (${APP_VERSION})</button>`;
  if (ui.upd === 'checking') return '<button class="btn small" disabled>Checking…</button>';
  return '<button class="btn small" data-act="check-update">Check for updates</button>';
}
const setUpd = (s) => { ui.upd = s; if (store.settings.tab === 'settings') render(); };
async function checkUpdate() {
  setUpd('checking');
  // Without a service worker (the test server, or a browser without offline mode), compare with the version the site serves.
  if (!swReg) {
    try {
      const v = /VERSION = '([^']+)'/.exec(await (await fetch('sw.js', { cache: 'no-store' })).text())?.[1];
      setUpd(v && v !== APP_VERSION ? 'ready' : 'latest');
    } catch { setUpd('error'); }
    return;
  }
  try { await swReg.update(); } catch { setUpd('error'); return; }
  // A new version found now downloads in the background; wait for it to finish before answering.
  const w = swReg.installing;
  if (w) await new Promise((done) => { const f = () => { if (w.state !== 'installing') { w.removeEventListener('statechange', f); done(); } }; w.addEventListener('statechange', f); f(); });
  setUpd(swReg.waiting ? 'ready' : 'latest');
}
function applyUpdate() {
  saveNow();
  if (swReg?.waiting) swReg.waiting.postMessage('skipWaiting');   // the new version takes over and the page reloads (controllerchange)
  else location.reload();
}

applyTheme();
applyFont();
applyTextSize();
applyWake();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
render();
// The loading screen (in index.html) stays at least half a second from page start so its mark can rise, then fades.
{ const sp = document.getElementById('splash');
  if (sp) setTimeout(() => { sp.classList.add('gone'); setTimeout(() => sp.remove(), 350); }, Math.max(0, 550 - performance.now())); }
receiveLink();
if (store.settings.party?.code) partyJoin(store.settings.party.code, store.settings.party.role);
refreshArchetypes();
refreshRaces();

view.addEventListener('contextmenu', (e) => {
  const tipped = e.target.closest('[data-tip]');
  if (tipped) { e.preventDefault(); toast(tipped.dataset.tip.replace(/\n/g, '. ')); return; }
  const b = e.target.closest('[data-act="act-do"]');
  if (!b) return;
  e.preventDefault();
  const key = b.dataset.key;
  if (key.startsWith('own:')) { ui.actEdit = key.slice(4); render(); } else hideAction(key);
});
