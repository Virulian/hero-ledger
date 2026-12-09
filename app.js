// app.js: the UI. Rules math lives in rules.js.
import * as R from './rules.js';

const APP_VERSION = '0.2.0';
const KEY = 'heroLedger.v1';
const { ABILITIES, ABILITY_NAMES, signed } = R;

// ---------- Storage ----------
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.characters) && s.characters.length) {
      s.characters = s.characters.map(R.normalize);
      s.settings = { theme: 'auto', tab: 'sheet', open: {}, ...(s.settings || {}) };
      if (!s.characters.some((c) => c.id === s.activeId)) s.activeId = s.characters[0].id;
      return s;
    }
  } catch (e) { console.warn('Load failed', e); }
  const c = R.newCharacter('New hero');
  return { schema: 1, activeId: c.id, characters: [c], settings: { theme: 'auto', tab: 'sheet', open: { identity: true, classes: true, abilities: true } } };
}
let store = loadStore();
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

const char = () => store.characters.find((c) => c.id === store.activeId);
let D, DL;
// Recompute every number, plus how much buffs and conditions moved each one.
function recalc() { D = R.compute(char()); DL = R.effectDeltas(char(), D); }
recalc();
const ui = { skillEdit: false, skillFilter: 'all', fxEdit: null, library: false };

function touched() {
  char().updated = Date.now();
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
// A small ▲/▼ badge when buffs or conditions changed a number (shape and colour both say which way).
const mark = (k) => {
  const v = DL[k];
  return v ? `<span class="fx-mark ${v > 0 ? 'up' : 'down'}" title="${v > 0 ? 'Raised' : 'Lowered'} by active effects">${v > 0 ? '▲' : '▼'}${Math.abs(v)}</span>` : '';
};
const markKey = (k) => (k.startsWith('abilities.') ? 'ab.' + k.slice(10) : k.startsWith('saves.') ? 'save.' + k.slice(6) : k);
const sizeName = (k) => R.sizeOf(k).name;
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
function renderTop() {
  const c = char(), hp = D.hp;
  const low = hp.status !== 'ok' || hp.current <= hp.max / 4;
  $('#top').innerHTML = `
    <div class="who"><div class="name">${esc(c.name || 'Unnamed hero')}</div>
      <div class="line">${esc(classLine(c))}${c.classes.filter((x) => R.num(x.level) > 0).length > 1 ? ` · level ${D.level}` : ''}${D.size.key !== 'M' ? ` · ${D.size.name}` : ''}</div></div>
    <button class="hp-chip ${low ? 'low' : ''}" data-act="hp" aria-label="Hit points, tap to change">
      <small>HP</small>${hp.current}${hp.temp ? `<span class="muted">+${hp.temp}</span>` : ''} / ${hp.max}</button>`;
}

// ---------- Sheet tab ----------
const STATUS_TEXT = {
  ok: 'Up and fighting', staggered: 'Staggered (nonlethal = HP)', unconscious: 'Unconscious (nonlethal)',
  disabled: 'Disabled (0 HP)', dying: 'Dying', dead: 'Dead',
};
const tile = (key, label, value, cls = '', sub = '') => {
  const isAb = key.startsWith('abilities.');
  const m = mark(markKey(key));
  return `<button class="stat ${cls}" data-show="${key}"><span class="lbl">${label}</span>${!isAb ? m : ''}<span class="big">${value}</span>${sub !== '' ? `<span class="sm">${sub}${isAb ? ' ' + m : ''}</span>` : ''}</button>`;
};

function viewSheet() {
  const c = char(), hp = D.hp;
  const pct = hp.max > 0 ? Math.max(0, Math.min(100, (hp.current / hp.max) * 100)) : 0;
  const tempPct = hp.max > 0 ? Math.min(100 - pct, (hp.temp / hp.max) * 100) : 0;
  const low = hp.status !== 'ok' || hp.current <= hp.max / 4;
  const attacks = D.attacks.length
    ? D.attacks.map((a) => `
      <div class="atk">
        <button data-show="attacks.#${a.id}.hit"><div class="n">${esc(a.name)}</div>
          <div class="meta">${a.kind === 'ranged' ? 'Ranged' : 'Melee'} · crit ${esc(a.crit)}${a.notes ? ' · ' + esc(a.notes) : ''}</div></button>
        <button data-show="attacks.#${a.id}.dmg" style="text-align:right"><div class="hit">${mark('hit.' + a.id)}${iters(a.attacks)}</div>
          <div class="meta">${mark('dmg.' + a.id)}${esc(a.damageText)} dmg</div></button>
      </div>`).join('')
    : `<p class="hint">No weapons yet. Add them on the <button class="link" data-tab-go="build" data-open="attacks">Build tab</button>.</p>`;

  const strip = D.effects.length
    ? `<button class="fx-strip" data-tab-go="effects"><span class="grow"><b>Active:</b> ${esc(D.effects.map((e) => e.name).join(', '))}</span><span class="go">Manage ›</span></button>`
    : '';
  return `${strip}
  <section class="card">
    <div class="hp-head">
      <div class="hp-num">${hp.current}<small class="muted"> / ${hp.max}</small>${mark('hp')}</div>
      <span class="hp-status ${low ? 'warn' : ''}">${STATUS_TEXT[hp.status]}</span>
    </div>
    <div class="bar" role="img" aria-label="${hp.current} of ${hp.max} hit points">
      <span class="fill ${low ? 'low' : ''}" style="width:${pct}%"></span><span class="temp" style="width:${tempPct}%"></span></div>
    <div class="pills">
      <span class="pill">Temp <b>${hp.temp}</b></span>
      <span class="pill">Nonlethal <b>${hp.nonlethal}</b></span>
      <span class="pill">Damage taken <b>${R.num(c.hp.damage)}</b></span>
    </div>
    <div class="btn-row gap-top">
      <button class="btn primary" data-act="hp">Damage / heal</button>
      <button class="btn ghost" data-show="hp">How max HP adds up</button>
    </div>
  </section>

  <section class="card">
    <h2>Abilities</h2>
    <div class="grid g3">
      ${ABILITIES.map((a) => tile('abilities.' + a, a.toUpperCase(), signed(D.abilities[a].mod), '', D.abilities[a].score)).join('')}
    </div>
  </section>

  <section class="card">
    <h2>Defense</h2>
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
    <h2>Offense</h2>
    <div class="grid g4">
      ${tile('init', 'Init', signed(D.init.total), 'mini')}${tile('bab', 'BAB', signed(D.bab.total), 'mini')}
      ${tile('cmb', 'CMB', signed(D.cmb.total), 'mini')}${tile('speed', 'Speed', D.speed.total, 'mini', 'ft')}
    </div>
    <div class="grid g2 gap-top">
      ${tile('melee', 'Melee', signed(D.melee.total), 'mini')}${tile('ranged', 'Ranged', signed(D.ranged.total), 'mini')}
    </div>
    <div class="gap-top">${attacks}</div>
  </section>

  <section class="card">
    <h2>Carrying capacity</h2>
    <div class="grid g3">
      <div class="stat mini"><span class="lbl">Light</span><span class="big">${D.carry.light}</span><span class="sm">lb or less</span></div>
      <div class="stat mini"><span class="lbl">Medium</span><span class="big">${D.carry.medium}</span><span class="sm">lb or less</span></div>
      <div class="stat mini"><span class="lbl">Heavy</span><span class="big">${D.carry.heavy}</span><span class="sm">lb or less</span></div>
    </div>
    <p class="hint">Gear weight and load effects arrive with the inventory update.</p>
  </section>`;
}

// ---------- Skills tab ----------
function viewSkills() {
  const c = char();
  const over = D.ranks.used > D.ranks.available;
  const filters = [['all', 'All'], ['class', 'Class skills'], ['usable', 'Usable']];
  let rows = D.skills;
  if (ui.skillFilter === 'class') rows = rows.filter((s) => s.cs);
  if (ui.skillFilter === 'usable') rows = rows.filter((s) => !s.unusable);

  const body = ui.skillEdit
    ? rows.map((s) => {
      const e = c.skills.find((x) => x.id === s.id);
      const def = R.skillDef(s.key);
      const fromClass = R.isClassSkill({ ...e, cs: false }, c.classes);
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
        ${def.multi ? `<button class="link" data-act="skill-add" data-key="${s.key}">+ Add another ${def.name}</button>` : ''}
      </div>`;
    }).join('')
    : rows.map((s) => `
      <button class="sk ${s.unusable ? 'off' : ''}" data-show="skills.#${s.id}">
        <span class="nm"><div>${esc(s.name)}</div><small>${s.ability.toUpperCase()}${s.acp ? ' · armor penalty' : ''}${s.ranks ? ` · ${s.ranks} rank${s.ranks > 1 ? 's' : ''}` : ''}</small></span>
        ${s.cs ? '<span class="tag cls">class</span>' : ''}
        ${s.overMax ? '<span class="tag warn">over max</span>' : ''}
        ${s.unusable ? '' : mark('skill.' + s.id)}<span class="tot">${s.unusable ? 'trained only' : signed(s.total)}</span>
      </button>`).join('');

  return `
  <div class="toolbar">
    ${filters.map(([k, t]) => `<button class="chip" data-act="skill-filter" data-f="${k}" aria-pressed="${ui.skillFilter === k}">${t}</button>`).join('')}
  </div>
  <div class="toolbar">
    <button class="btn small ${ui.skillEdit ? 'primary' : ''}" data-act="skill-edit">${ui.skillEdit ? 'Done editing' : 'Edit ranks'}</button>
    <span class="ranks-meter ${over ? 'over' : ''}">Ranks <b data-out="ranks.used" data-fmt="plain">${D.ranks.used}</b> of <b>${D.ranks.available}</b></span>
  </div>
  <section class="card skills">${body || '<p class="hint">Nothing matches this filter.</p>'}</section>
  <p class="hint">Rank budget = (class ranks + Int modifier, at least 1) per level, plus extra ranks set on the Build tab.
  A class skill with at least 1 rank gets +3. Tap any skill to see how it adds up.</p>`;
}

// ---------- Effects tab ----------
const TARGET_LIST = [...R.TARGETS, ...R.SKILLS.map((s) => ['skill.' + s.key, s.name])];
const TYPE_LIST = R.BONUS_TYPES.map((t) => [t, R.typeLabel(t)]);
const fxCtx = () => ({ bab: D.bab.total, acrobaticsRanks: R.num(char().skills.find((s) => s.key === 'acrobatics')?.ranks) });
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
    <div class="grid gap-top">${textIn(p('notes'), 'Notes', 'caster level, duration, reminders')}</div>
    <p class="hint">Bonuses of the same type don't add up (only the biggest counts), except dodge, circumstance and untyped. Use a minus number for a penalty.</p>
    <div class="btn-row gap-top"><button class="btn small primary" data-act="fx-edit" data-id="${b.id}">Done</button>
      <button class="btn small alt" data-act="fx-del" data-id="${b.id}">Delete</button></div>
  </div>`;
}

function viewEffects() {
  const c = char();
  const conds = c.conditions || {};
  const active = D.effects.length
    ? `<section class="card">
        <div class="card-head"><h2>Active now</h2><button class="link" data-act="fx-clear">Turn all off</button></div>
        ${D.effects.map((a) => `<div class="fx-active">
          <div class="nm">${esc(a.name)}${a.kind === 'condition' ? ' <span class="tag warn">condition</span>' : ''}</div>
          <div class="sum">${esc(a.summary || 'No numbers change; see the note.')}</div>
          ${a.note ? `<div class="note">${esc(a.note)}</div>` : ''}</div>`).join('')}
      </section>`
    : `<p class="hint fx-empty">Nothing is active. Tap a buff or a condition to switch it on; every number on the sheet updates right away and gets a ▲ or ▼ mark.</p>`;

  const rows = c.buffs.map((b) => {
    const name = b.name || 'Effect';
    const sum = R.describeEffects(buffEffects(b)) || 'no number changes yet';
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

  return `${active}
  <section class="card">
    <h2>Buffs &amp; combat options</h2>
    ${rows || '<p class="hint" style="margin-top:0">No buffs saved yet. Add the spells and abilities you use often; they stay here, ready to switch on.</p>'}
    <div class="btn-row gap-top">
      <button class="btn ${ui.library ? 'primary' : ''}" data-act="fx-library" aria-expanded="${ui.library}">+ Add from list</button>
      <button class="btn" data-act="fx-custom">+ Make your own</button>
    </div>
    ${library}
  </section>

  <section class="card">
    <h2>Conditions</h2>
    <div class="cond-grid">
      ${Object.entries(R.CONDITIONS).map(([k, d]) => `<button class="cond" data-act="cond" data-k="${k}" aria-pressed="${!!conds[k]}"
        title="${esc(R.describeEffects(d.effects) || d.note)}">${conds[k] ? '<span aria-hidden="true">✓ </span>' : ''}${esc(d.name)}</button>`).join('')}
    </div>
    <p class="hint">Switched-on conditions show what they change under Active now. Worse fear levels replace milder ones (frightened covers shaken), and exhausted covers fatigued.</p>
  </section>`;
}

// ---------- Build tab ----------
const sec = (id, title, body) =>
  `<details class="sec" data-sec="${id}" ${store.settings.open[id] ? 'open' : ''}><summary>${title}</summary><div class="body">${body}</div></details>`;

const PRESET_LIST = [...Object.entries(R.CLASSES).map(([k, v]) => [k, v.name]).sort((a, b) => a[1].localeCompare(b[1])), ['custom', 'Custom / other']];
const BAB_LIST = [['full', 'Full (+1 per level)'], ['3/4', 'Three-quarter'], ['1/2', 'Half']];
const SAVE_LIST = [['good', 'Good'], ['poor', 'Poor']];
const AB_LIST = ABILITIES.map((a) => [a, ABILITY_NAMES[a]]);

function viewBuild() {
  const c = char();
  const identity = `
    <div class="grid">${textIn('name', 'Character name')}</div>
    <div class="grid g2 gap-top">${textIn('race', 'Race', 'e.g. Half-elf')}${textIn('alignment', 'Alignment', 'e.g. NG')}</div>
    <div class="grid g2 gap-top">${textIn('deity', 'Deity')}${textIn('player', 'Player')}</div>
    <div class="grid g2 gap-top">${selectIn('size', 'Size', { list: R.SIZES.map((s) => [s.key, s.name]) })}
      <div class="field" style="justify-content:end">${checkIn('quadruped', 'Four-legged')}</div></div>`;

  const classes = c.classes.map((cl) => `
    <div class="sub-card">
      <div class="head">
        ${selectIn(`classes.#${cl.id}.preset`, 'Class', { list: PRESET_LIST })}
        <div class="field" style="max-width:84px">${numIn(`classes.#${cl.id}.level`, 'Level', { min: 0 })}</div>
        ${c.classes.length > 1 ? `<button class="x" data-act="class-remove" data-id="${cl.id}" aria-label="Remove class">×</button>` : ''}
      </div>
      ${cl.preset === 'custom' ? `
        <div class="grid g2 gap-top">${textIn(`classes.#${cl.id}.name`, 'Class name')}
          ${selectIn(`classes.#${cl.id}.hd`, 'Hit die', { list: [[6, 'd6'], [8, 'd8'], [10, 'd10'], [12, 'd12']], kind: 'num' })}</div>
        <div class="grid g2 gap-top">${selectIn(`classes.#${cl.id}.bab`, 'Base attack', { list: BAB_LIST })}
          ${numIn(`classes.#${cl.id}.ranks`, 'Skill ranks / level', { min: 0 })}</div>
        <div class="grid g3 gap-top">${selectIn(`classes.#${cl.id}.fort`, 'Fort', { list: SAVE_LIST })}
          ${selectIn(`classes.#${cl.id}.ref`, 'Reflex', { list: SAVE_LIST })}${selectIn(`classes.#${cl.id}.will`, 'Will', { list: SAVE_LIST })}</div>
        <p class="hint">Tick this class's class skills yourself on the Skills tab (Edit ranks).</p>`
      : `<p class="calc">d${cl.hd} · ${BAB_LIST.find((b) => b[0] === cl.bab)[1].toLowerCase()} BAB · good saves: ${['fort', 'ref', 'will'].filter((s) => cl[s] === 'good').map((s) => ({ fort: 'Fort', ref: 'Reflex', will: 'Will' }[s])).join(', ') || 'none'} · ${cl.ranks} + Int ranks/level</p>`}
    </div>`).join('') + `<button class="btn small" data-act="class-add">+ Add a class</button>
    <p class="calc">BAB <b>${out('bab.total', 'signed')}</b> · Fort <b>${out('saves.fort.total', 'signed')}</b> · Ref <b>${out('saves.ref.total', 'signed')}</b> · Will <b>${out('saves.will.total', 'signed')}</b></p>`;

  const abilities = `<div class="ab-row ab-head"><span></span><span>Score</span><span>Item bonus</span><span>Mod</span></div>` +
    ABILITIES.map((a) => `
    <div class="ab-row">
      <div class="key">${a.toUpperCase()}</div>
      ${numIn(`abilities.${a}.base`, `${ABILITY_NAMES[a]} score`, { min: 0, bare: true })}
      ${numIn(`abilities.${a}.enh`, `${ABILITY_NAMES[a]} item bonus`, { min: 0, placeholder: '0', bare: true })}
      <div class="res"><b>${out(`abilities.${a}.mod`, 'signed')}</b><small>score ${out(`abilities.${a}.score`)}</small></div>
    </div>`).join('') +
    `<p class="hint">Score = your permanent score (racial and level-up increases included). Item bonus = an enhancement item such as a belt or headband. Spells, rage and conditions go on the Effects tab instead.</p>`;

  const hp = `
    <div class="grid g2">${numIn('hp.rolled', 'Hit dice total', { min: 0 })}${numIn('hp.misc', 'Favored class, Toughness, other')}</div>
    <p class="hint">Hit dice total = what you rolled (or took) for every level, before Con. The app adds Con × level for you.</p>
    <p class="calc">Max HP <b>${out('hp.max')}</b></p>`;

  const defense = `
    <div class="grid g3">${numIn('defense.armor', 'Armor')}${numIn('defense.shield', 'Shield')}${numIn('defense.natural', 'Natural')}</div>
    <div class="grid g3 gap-top">${numIn('defense.deflection', 'Deflection')}${numIn('defense.dodge', 'Dodge')}${numIn('defense.misc', 'Other')}</div>
    <div class="grid g2 gap-top">${numIn('defense.maxDex', 'Max Dex (blank = none)', { optional: true, placeholder: 'none' })}${numIn('defense.acp', 'Armor check penalty', { min: 0, placeholder: '0' })}</div>
    <p class="hint">Enter armor and shield bonuses including their enhancement. The armor check penalty is entered as a positive number and subtracted from Str and Dex skills. These fields will move to the Gear tab once inventory arrives.</p>
    <p class="calc">AC <b>${out('ac.total')}</b> · touch <b>${out('touch.total')}</b> · flat-footed <b>${out('flat.total')}</b> · CMD <b>${out('cmd.total')}</b></p>`;

  const other = `
    <div class="grid g3">${numIn('misc.init', 'Initiative')}${numIn('speed.base', 'Base speed', { min: 0 })}${numIn('extraRanks', 'Extra skill ranks')}</div>
    <div class="grid g3 gap-top">${numIn('misc.fort', 'Fort other')}${numIn('misc.ref', 'Reflex other')}${numIn('misc.will', 'Will other')}</div>
    <div class="grid g3 gap-top">${numIn('misc.resistance', 'Resistance (all saves)', { min: 0 })}${numIn('misc.cmb', 'CMB other')}${numIn('misc.cmd', 'CMD other')}</div>
    <div class="gap-top">${checkIn('cmbUsesDex', 'CMB uses Dex (Agile Maneuvers)')}</div>
    <p class="hint">Extra skill ranks covers favored-class ranks, a human's bonus rank, and the like. Tiny and smaller creatures use Dex for CMB automatically.</p>`;

  const attacks = c.attacks.map((w) => {
    const a = D.attacks.find((x) => x.id === w.id);
    const p = (f) => `attacks.#${w.id}.${f}`;
    return `<div class="sub-card">
      <div class="head">${textIn(p('name'), 'Weapon', 'e.g. Longsword')}
        <button class="x" data-act="attack-remove" data-id="${w.id}" aria-label="Remove weapon">×</button></div>
      <div class="grid g3 gap-top">
        ${selectIn(p('kind'), 'Type', { list: [['melee', 'Melee'], ['ranged', 'Ranged']] })}
        ${selectIn(p('ability'), 'Hit with', { list: AB_LIST.map(([k]) => [k, k.toUpperCase()]) })}
        ${numIn(p('enh'), 'Enhancement', { min: 0, placeholder: '0' })}
      </div>
      <div class="grid g3 gap-top">
        ${textIn(p('dice'), 'Damage dice', '1d8')}
        ${selectIn(p('dmgAbility'), 'Damage adds', { list: [['str', 'STR'], ['dex', 'DEX'], ['none', 'Nothing']] })}
        ${selectIn(p('dmgMult'), '×', { list: [[1, '×1'], [1.5, '×1½ (two hands)'], [0.5, '×½ (off hand)']], kind: 'num' })}
      </div>
      <div class="grid g3 gap-top">
        ${numIn(p('misc'), 'Attack other')}${numIn(p('dmgMisc'), 'Damage other')}${textIn(p('crit'), 'Critical', '19-20/×2')}
      </div>
      <div class="grid gap-top">${textIn(p('notes'), 'Notes', 'range, special, etc.')}</div>
      <div class="btn-row gap-top" style="gap:16px">${checkIn(p('mw'), 'Masterwork')}${checkIn(p('proficient'), 'Proficient')}</div>
      <p class="calc">To hit <b data-out="attacks.#${w.id}.attacks" data-fmt="iters">${iters(a.attacks)}</b> · damage <b data-out="attacks.#${w.id}.damageText" data-fmt="plain">${esc(a.damageText)}</b></p>
    </div>`;
  }).join('') + `<button class="btn small" data-act="attack-add">+ Add a weapon</button>
    <p class="hint">Enhancement adds to attack and damage; masterwork gives +1 to attack only, and they don't stack. Extra attacks from a high BAB are listed automatically.</p>`;

  const notes = `<label class="field"><span>Notes</span><textarea data-path="notes" data-kind="text" rows="5">${esc(c.notes)}</textarea></label>`;

  return sec('identity', 'Identity', identity) + sec('classes', 'Classes & levels', classes) +
    sec('abilities', 'Ability scores', abilities) + sec('hp', 'Hit points', hp) +
    sec('defense', 'Armor class', defense) + sec('attacks', 'Weapons & attacks', attacks) +
    sec('other', 'Other bonuses', other) + sec('notes', 'Notes', notes);
}

// ---------- Menu tab ----------
function viewMenu() {
  const theme = store.settings.theme;
  const chars = [...store.characters].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  return `
  <section class="card">
    <h2>Characters</h2>
    ${chars.map((c) => {
      const d = c.id === store.activeId ? D : R.compute(c);
      return `<button class="list-btn" data-act="switch" data-id="${c.id}">
        <span class="grow"><div>${esc(c.name || 'Unnamed')}</div><small>${esc(classLine(c))} · HP ${d.hp.current}/${d.hp.max}</small></span>
        ${c.id === store.activeId ? '<span class="tag cls">open</span>' : ''}</button>`;
    }).join('')}
    <div class="btn-row gap-top">
      <button class="btn" data-act="char-new">New</button>
      <button class="btn" data-act="char-dup">Duplicate</button>
      <button class="btn alt" data-act="char-del">Delete</button>
    </div>
  </section>

  <section class="card">
    <h2>Backup</h2>
    <p class="hint" style="margin-top:0">Characters live on this device only. Export a backup file now and then, and import it to move a character to another device.</p>
    <div class="btn-row gap-top">
      <button class="btn" data-act="export-one">Export this character</button>
      <button class="btn" data-act="export-all">Export all</button>
    </div>
    <div class="btn-row gap-top">
      <button class="btn primary" data-act="import">Import a backup</button>
      <input type="file" id="import-file" accept=".json,application/json" hidden>
    </div>
  </section>

  <section class="card">
    <h2>Look</h2>
    <div class="toolbar" style="margin:0">
      ${[['auto', 'Match phone'], ['dark', 'Dark'], ['light', 'Light']].map(([k, t]) =>
        `<button class="chip" data-act="theme" data-theme="${k}" aria-pressed="${theme === k}">${t}</button>`).join('')}
    </div>
  </section>

  <section class="card">
    <h2>About</h2>
    <p class="legal" style="margin-top:0">Hero Ledger ${APP_VERSION}. A character sheet for first-edition d20 fantasy play. Game mechanics follow the Open Game Content
    published under the Open Game License v1.0a; all wording and design here are original. See <a href="OGL.txt" target="_blank" rel="noopener">OGL.txt</a>.</p>
    <div class="btn-row"><button class="btn small" data-act="check-update">Check for updates</button></div>
  </section>`;
}

// ---------- Rendering ----------
const VIEWS = { sheet: viewSheet, effects: viewEffects, skills: viewSkills, build: viewBuild, menu: viewMenu };
function render() {
  const tab = VIEWS[store.settings.tab] ? store.settings.tab : 'sheet';
  renderTop();
  $('#view').innerHTML = VIEWS[tab]();
  document.querySelectorAll('#tabs button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (drawerState) renderDrawer();
}
function refreshOutputs() {
  document.querySelectorAll('[data-out]').forEach((el) => {
    const v = getPath(D, el.dataset.out);
    if (v === undefined) return;
    el.textContent = el.dataset.fmt === 'signed' ? signed(v) : el.dataset.fmt === 'iters' ? iters(v) : v;
  });
  const meter = $('.ranks-meter');
  if (meter) meter.classList.toggle('over', D.ranks.used > D.ranks.available);
  renderTop();
}
function goTab(tab, openSec) {
  store.settings.tab = tab;
  if (openSec) store.settings.open[openSec] = true;
  save(); render(); scrollTo(0, 0);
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

function renderDrawer() {
  const dr = $('#drawer');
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
  const where = (key.startsWith('skills.') ? 'Change ranks on the Skills tab (Edit ranks); other numbers on the Build tab.' : 'Change the inputs on the Build tab.')
    + ' Buffs and conditions are on the Effects tab.';
  dr.innerHTML = `<div class="grab"></div><h3>${esc(titleFor(key))}</h3>
    <div class="total">${isAbility ? `${s.score} <small class="muted">(${signed(s.mod)})</small>` : key.endsWith('.dmg') ? esc(getPath(D, key.replace(/\.dmg$/, '')).damageText) : key.endsWith('.hit') ? iters(getPath(D, key.replace(/\.hit$/, '')).attacks) : fmt(s.total)}</div>
    <ul class="parts">${parts || '<li><span>Nothing adds to this yet.</span></li>'}</ul>
    <p class="hint">${where}</p>
    <div class="btn-row gap-top"><button class="btn ghost" data-act="close">Close</button></div>`;
}
function openDrawer(state) {
  drawerState = state;
  $('#scrim').hidden = false; $('#drawer').hidden = false;
  renderDrawer();
  if (state.type === 'hp') setTimeout(() => $('#hp-amt')?.focus(), 50);
}
function closeDrawer() {
  drawerState = null;
  $('#scrim').hidden = true; $('#drawer').hidden = true;
}
$('#scrim').addEventListener('click', closeDrawer);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawerState) closeDrawer(); });

$('#drawer').addEventListener('click', (e) => {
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
$('#top').addEventListener('click', (e) => { if (e.target.closest('[data-act="hp"]')) openDrawer({ type: 'hp' }); });

function readInput(el) {
  const k = el.dataset.kind;
  if (k === 'bool') return el.checked;
  if (k === 'text') return el.value;
  if (k === 'optnum') return el.value === '' ? '' : Number(el.value);
  return el.value === '' ? '' : Number(el.value);
}
const view = $('#view');
view.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.path || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  setPath(char(), el.dataset.path, readInput(el));
  touched(); refreshOutputs();
});
view.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'import-file') { importFile(el.files[0]); el.value = ''; return; }
  if (!el.dataset.path || !(el.tagName === 'SELECT' || el.type === 'checkbox')) return;
  const path = el.dataset.path;
  setPath(char(), path, readInput(el));
  const m = path.match(/^classes\.#(\w+)\.preset$/);
  if (m) { // a new preset replaces the class's numbers but keeps its level
    const cl = char().classes.find((x) => x.id === m[1]);
    Object.assign(cl, { ...R.newClass(cl.preset), id: cl.id, level: cl.level });
  }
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
}, true);

view.addEventListener('click', (e) => {
  const show = e.target.closest('[data-show]');
  if (show) { openDrawer({ type: 'stat', key: show.dataset.show }); return; }
  const go = e.target.closest('[data-tab-go]');
  if (go) { goTab(go.dataset.tabGo, go.dataset.open); return; }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const c = char();
  const act = b.dataset.act;
  switch (act) {
    case 'hp': openDrawer({ type: 'hp' }); return;
    case 'skill-filter': ui.skillFilter = b.dataset.f; render(); return;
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
    case 'class-remove': c.classes = c.classes.filter((x) => x.id !== b.dataset.id); break;
    case 'attack-add':
      c.attacks.push({ id: R.uid(), name: '', kind: 'melee', ability: 'str', enh: 0, mw: false, proficient: true, misc: 0,
        dice: '1d8', dmgAbility: 'str', dmgMult: 1, dmgMisc: 0, crit: '20/×2', notes: '' });
      break;
    case 'attack-remove':
      if (!confirm('Remove this weapon?')) return;
      c.attacks = c.attacks.filter((x) => x.id !== b.dataset.id); break;
    case 'switch': store.activeId = b.dataset.id; recalc(); save(); goTab('sheet'); return;
    case 'char-new': {
      const n = R.newCharacter('New hero');
      store.characters.push(n); store.activeId = n.id; recalc();
      store.settings.open = { identity: true, classes: true, abilities: true };
      save(); goTab('build'); return;
    }
    case 'char-dup': {
      const copy = R.normalize(JSON.parse(JSON.stringify(c)));
      copy.id = R.uid(); copy.name = (c.name || 'Hero') + ' (copy)'; copy.updated = Date.now();
      store.characters.push(copy); store.activeId = copy.id; recalc(); save(); render(); toast('Duplicated.'); return;
    }
    case 'char-del': {
      if (!confirm(`Delete ${c.name || 'this character'} from this device? This can't be undone unless you have a backup file.`)) return;
      store.characters = store.characters.filter((x) => x.id !== c.id);
      if (!store.characters.length) store.characters.push(R.newCharacter('New hero'));
      store.activeId = store.characters[0].id; recalc(); saveNow(); render(); toast('Deleted.'); return;
    }
    case 'export-one': exportJson([c], (c.name || 'character').replace(/[^\w-]+/g, '_')); return;
    case 'export-all': exportJson(store.characters, 'all-characters'); return;
    case 'import': $('#import-file').click(); return;
    case 'theme': store.settings.theme = b.dataset.theme; applyTheme(); save(); render(); return;
    case 'check-update': checkUpdate(); return;
    case 'fx-toggle': { const x = c.buffs.find((y) => y.id === b.dataset.id); x.active = !x.active; break; }
    case 'fx-edit': ui.fxEdit = ui.fxEdit === b.dataset.id ? null : b.dataset.id; render(); return;
    case 'fx-del': {
      const x = c.buffs.find((y) => y.id === b.dataset.id);
      if (!confirm(`Delete ${x.name || 'this effect'}?`)) return;
      c.buffs = c.buffs.filter((y) => y.id !== x.id); ui.fxEdit = null; break;
    }
    case 'fx-line-add': c.buffs.find((y) => y.id === b.dataset.id).effects.push({ target: 'attack', type: 'untyped', value: 1 }); break;
    case 'fx-line-del': c.buffs.find((y) => y.id === b.dataset.id).effects.splice(Number(b.dataset.i), 1); break;
    case 'fx-library': ui.library = !ui.library; render(); return;
    case 'fx-add': {
      const x = R.buffFromPreset(b.dataset.key);
      c.buffs.push(x); ui.library = false; touched(); render(); toast(`${x.name} added and switched on.`); return;
    }
    case 'fx-custom': { const x = R.buffFromPreset('custom'); c.buffs.push(x); ui.fxEdit = x.id; ui.library = false; break; }
    case 'cond': {
      c.conditions = c.conditions || {};
      if (c.conditions[b.dataset.k]) delete c.conditions[b.dataset.k]; else c.conditions[b.dataset.k] = true;
      break;
    }
    case 'fx-clear': {
      const before = { conditions: { ...c.conditions }, on: c.buffs.filter((y) => y.active).map((y) => y.id) };
      c.conditions = {}; c.buffs.forEach((y) => { y.active = false; });
      touched(); render();
      toast('Everything switched off.', 'Undo', () => {
        c.conditions = before.conditions; c.buffs.forEach((y) => { y.active = before.on.includes(y.id); });
        touched(); render();
      });
      return;
    }
    default: return;
  }
  touched(); render();
});
$('#drawer').addEventListener('click', (e) => { if (e.target.closest('[data-act="close"]')) closeDrawer(); });

// ---------- Backup ----------
async function exportJson(chars, base) {
  const data = { app: 'hero-ledger', schema: 1, exported: new Date().toISOString(), characters: chars };
  const date = new Date().toISOString().slice(0, 10);
  const file = new File([JSON.stringify(data, null, 2)], `${base}-${date}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], title: file.name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`Saved ${file.name}`);
}
async function importFile(f) {
  if (!f) return;
  let data;
  try { data = JSON.parse(await f.text()); } catch { toast('That file isn’t a readable backup.'); return; }
  const list = Array.isArray(data?.characters) ? data.characters : data?.abilities ? [data] : null;
  if (!list || !list.length) { toast('No characters found in that file.'); return; }
  let added = 0, replaced = 0, firstId = null;
  for (const raw of list) {
    const c = R.normalize(raw);
    const i = store.characters.findIndex((x) => x.id === c.id);
    if (i >= 0) {
      if (confirm(`${c.name} is already on this device. Replace it with the copy from the file?\n(Cancel keeps both.)`)) {
        store.characters[i] = c; replaced++; firstId ??= c.id; continue;
      }
      c.id = R.uid(); c.name += ' (imported)';
    }
    store.characters.push(c); added++; firstId ??= c.id;
  }
  store.activeId = firstId;
  recalc(); saveNow(); render();
  toast(`Imported: ${added} added, ${replaced} replaced.`);
}

// ---------- Theme, toast, updates ----------
function applyTheme() {
  const t = store.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#12141a' : '#f3f1ec';
}
let toastTimer;
function toast(msg, actionLabel, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
  t.hidden = false;
  if (actionLabel) t.querySelector('button').onclick = () => { t.hidden = true; action(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, actionLabel ? 15000 : 3500);
}

let swReg = null;
const devHost = ['localhost', '127.0.0.1'].includes(location.hostname) && !location.search.includes('sw');
if ('serviceWorker' in navigator && !devHost) {
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return; reloading = true; saveNow(); location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    swReg = reg;
    const offer = () => toast('A new version is ready.', 'Update now', () => reg.waiting?.postMessage('skipWaiting'));
    // An update downloaded last time: apply it straight away, before anything is touched.
    if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage('skipWaiting');
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch((e) => console.warn('Service worker failed', e));
}
async function checkUpdate() {
  if (!swReg) { toast(devHost ? 'Updates are off on the test server.' : 'Offline mode isn’t set up in this browser.'); return; }
  try { await swReg.update(); } catch { toast('Couldn’t reach the site. Try again with a connection.'); return; }
  if (!swReg.installing && !swReg.waiting) toast(`You're on the latest version (${APP_VERSION}).`);
}

applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
render();
