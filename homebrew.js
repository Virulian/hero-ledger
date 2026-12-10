// Homebrew: the player's own entries for the rules lists (feats, gear, weapons, spells, traits, companions, familiars).
// Each is stored in the same shape as the built-in list entries, so the lists, pickers and rules treat it the same way,
// plus hb (its id) and src ['Homebrew']. Everything coming in (the editor, a saved store, an imported file) goes
// through cleanEntry(), which keeps only known fields with the right types.
import * as R from './rules.js';

export const HB_LISTS = { feats: 'Feat', items: 'Gear or magic item', weapons: 'Weapon', spells: 'Spell', traits: 'Trait',
  animals: 'Animal companion', familiars: 'Familiar' };
export const HB_PLURAL = { feats: 'feats', items: 'items', weapons: 'weapons', spells: 'spells', traits: 'traits',
  animals: 'companions', familiars: 'familiars' };
export const emptyHomebrew = () => Object.fromEntries(Object.keys(HB_LISTS).map((k) => [k, []]));

const SIZE_LIST = [['F', 'Fine'], ['D', 'Diminutive'], ['T', 'Tiny'], ['S', 'Small'], ['M', 'Medium'], ['L', 'Large'], ['H', 'Huge'], ['G', 'Gargantuan']];
const FEAT_TYPES = ['General', 'Combat', 'Critical', 'Metamagic', 'Item Creation', 'Teamwork', 'Style', 'Performance'];
const ITEM_KINDS = [['gear', 'Gear'], ['consumable', 'Used up (potion, scroll…)'], ['ammo', 'Ammunition'], ['armor', 'Armor'], ['shield', 'Shield'],
  ['wondrous', 'Wondrous item'], ['ring', 'Ring'], ['rod', 'Rod'], ['staff', 'Staff']];
const SLOTS = [['', 'No slot'], ...R.TAGS.filter(([k]) => k !== 'armor' && k !== 'ring')];
const armorish = (e) => e.k === 'armor' || e.k === 'shield';
const grows = (e) => !!e.advLv;

// The editor's fields per list: [key, label, kind, options or placeholder, shown-when]. Kinds: text, area, num, select,
// chips (several of a list), fx (bonus lines), ab (six scores), attacks ("bite 1d6, 2 claws 1d4"), levels
// ("wizard 2, cleric 3"), abtext ("Str +2, Con +2").
export const FIELDS = {
  feats: [['t', 'Type', 'chips', FEAT_TYPES], ['s', 'What it does', 'area', 'A line for the list and your sheet'],
    ['pre', 'Prerequisites', 'text', 'e.g. Dex 13, Dodge'], ['fx', 'Bonuses it always gives', 'fx']],
  items: [['k', 'Kind', 'select', ITEM_KINDS], ['slot', 'Worn on', 'select', SLOTS, (e) => !armorish(e) && e.k !== 'ring'], ['s', 'What it does', 'area', 'A line for the list and your sheet'],
    ['cost', 'Price', 'text', 'e.g. 2,000 gp'], ['wt', 'Weight (lb)', 'num'], ['cl', 'Caster level', 'num'],
    ['cat', 'Armor type', 'select', [['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']], (e) => e.k === 'armor'],
    ['ac', 'Armor or shield bonus', 'num', '', armorish], ['maxDex', 'Max Dex (empty for none)', 'num', '', armorish],
    ['acp', 'Check penalty (as a positive number)', 'num', '', armorish], ['asf', 'Spell failure %', 'num', '', armorish],
    ['fx', 'Bonuses while worn', 'fx']],
  weapons: [['p', 'Proficiency', 'select', [['simple', 'Simple'], ['martial', 'Martial'], ['exotic', 'Exotic'], ['firearm', 'Firearm']]],
    ['c', 'Kind', 'select', [['light', 'Light'], ['one', 'One-handed'], ['two', 'Two-handed'], ['ranged', 'Ranged']]],
    ['dM', 'Damage (Medium)', 'text', 'e.g. 1d8'], ['dS', 'Damage (Small)', 'text', 'e.g. 1d6'], ['crit', 'Critical', 'text', 'e.g. 19-20/×2'],
    ['type', 'Damage type', 'text', 'B, P or S'], ['range', 'Range (ft)', 'text', 'for thrown or ranged weapons'], ['wt', 'Weight (lb)', 'text'],
    ['cost', 'Price', 'text', 'e.g. 15 gp'], ['sp', 'Special', 'text', 'e.g. reach, trip'], ['g', 'Weapon groups', 'text', 'e.g. Blades, heavy'],
    ['s', 'Notes', 'area', 'Anything else it does']],
  spells: [['lv', 'Classes and levels', 'levels', 'e.g. wizard 2, cleric 3'], ['sch', 'School', 'text', 'e.g. evocation'],
    ['s', 'What it does', 'area', 'A line for the list'], ['ct', 'Casting time', 'text', 'e.g. 1 standard action'], ['comp', 'Components', 'text', 'e.g. V, S'],
    ['rng', 'Range', 'text', 'e.g. close (25 ft. + 5 ft./2 levels)'], ['area', 'Target or area', 'text', 'e.g. target: one creature'],
    ['dur', 'Duration', 'text', 'e.g. 1 round/level'], ['sv', 'Saving throw', 'text', 'e.g. Will negates'], ['sr', 'Spell resistance', 'text', 'yes or no']],
  traits: [['c', 'Category', 'select', Object.entries(R.TRAIT_CATS)], ['s', 'What it does', 'area', 'A line for the list and your sheet'],
    ['req', 'Requirement', 'text', 'e.g. Elf, or a deity'], ['fx', 'Bonuses it always gives', 'fx']],
  animals: [['type', 'Type', 'select', [['animal', 'Animal'], ['vermin', 'Vermin'], ['plant', 'Plant']]], ['size', 'Size', 'select', SIZE_LIST],
    ['spd', 'Speed (ft)', 'num'], ['speed2', 'Other speeds', 'text', 'e.g. climb 20 ft, swim 30 ft'], ['nat', 'Natural armor', 'num'],
    ['atk', 'Attacks', 'attacks', 'e.g. bite 1d6, 2 claws 1d4 (add “secondary” after one that is)'], ['ab', 'Ability scores', 'ab'],
    ['sq', 'Special qualities', 'text', 'e.g. low-light vision, scent'], ['sa', 'Special attacks', 'text', 'e.g. trip'],
    ['advLv', 'Grows at level', 'select', [['', 'Never'], ['4', '4th'], ['7', '7th']]], ['advSize', 'New size', 'select', SIZE_LIST, grows],
    ['advNat', 'Extra natural armor', 'num', '', grows], ['advAb', 'Ability changes', 'abtext', 'e.g. Str +2, Con +2', grows],
    ['advAtk', 'New attacks (empty keeps the old ones)', 'attacks', 'e.g. bite 1d8', grows]],
  familiars: [['bonus', 'What its master gets', 'text', 'e.g. +3 on Stealth checks'], ['fx', 'Counted for the master', 'fx'],
    ['size', 'Size', 'select', SIZE_LIST], ['ctype', 'Creature type', 'text', 'e.g. animal'], ['spd', 'Speed (ft)', 'num'],
    ['speed2', 'Other speeds', 'text', 'e.g. fly 40 ft (average)'], ['nat', 'Natural armor', 'num'], ['atk', 'Attacks', 'attacks', 'e.g. bite 1d3'],
    ['ab', 'Ability scores', 'ab'], ['senses', 'Senses', 'text', 'e.g. low-light vision'], ['sq', 'Special qualities', 'text']],
};
// Which lists keep their bonuses as {target, type, value} objects (the rest use [target, value, type]).
const FX_OBJECTS = { items: true, feats: true };

const str = (v) => (v === undefined || v === null ? '' : String(v)).trim();
const numOr = (v, d = 0) => { const n = Number(String(v ?? '').replace(/[^\d.+-]/g, '')); return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : d; };
const pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
const TARGET_KEYS = new Set([...R.TARGETS.map(([k]) => k), ...R.SKILLS.map((s) => 'skill.' + s.key)]);

// Bonus lines: the editor's rows ({target, type, value}) from either stored shape, and back.
export function fxRows(fx) {
  return (Array.isArray(fx) ? fx : []).map((x) => (Array.isArray(x) ? { target: x[0], value: x[1], type: x[2] } : x))
    .filter((x) => x && TARGET_KEYS.has(x.target)).map((x) => ({ target: x.target, type: R.BONUS_TYPES.includes(x.type) ? x.type : 'untyped', value: numOr(x.value) }))
    .filter((x) => x.value);
}
const fxStore = (list, rows) => (FX_OBJECTS[list] ? rows : rows.map((x) => [x.target, x.value, x.type]));

// "bite 1d6, 2 claws 1d4 secondary" ↔ [{ n, count, dice, extra, sec }].
const SINGULAR = { hooves: 'hoof', teeth: 'tooth' };
export function parseAttacks(text) {
  return str(text).split(/[,;]/).map((part) => {
    const m = part.trim().match(/^(\d+)?\s*([a-z][a-z' -]*?)\s*(\d+d\d+(?:\s*[+-]\s*\d+)?)?\s*(secondary|\*)?\s*$/i);
    if (!m || !m[2]) return null;
    const count = Number(m[1]) || 1, raw = m[2].trim().toLowerCase();
    const n = count > 1 ? SINGULAR[raw] || raw.replace(/(ss|us)$/, '$1').replace(/([^s])s$/, '$1') : raw;
    return { n, count, dice: (m[3] || '').replace(/\s+/g, ''), extra: '', ...(m[4] ? { sec: true } : {}) };
  }).filter(Boolean);
}
const PLURAL = { hoof: 'hooves', tooth: 'teeth' };
export const attacksText = (atk) => (atk || []).map((a) => [a.count > 1 ? a.count : '', a.count > 1 ? PLURAL[a.n] || (/s$/.test(a.n) ? a.n : a.n + 's') : a.n,
  a.dice, a.sec ? 'secondary' : ''].filter(Boolean).join(' ')).join(', ');
// "wizard 2, cleric 3" ↔ { wizard: 2, cleric: 3 } (class names as the spell list keys them: lowercase, letters only).
export function parseLevels(text) {
  const out = {};
  for (const part of str(text).split(/[,;]/)) {
    const m = part.trim().match(/^([a-z][a-z' -]*?)\s*(\d)$/i);
    if (m) out[m[1].toLowerCase().replace(/[^a-z]/g, '')] = Number(m[2]);
  }
  return out;
}
export const levelsText = (lv) => Object.entries(lv || {}).map(([k, v]) => `${k} ${v}`).join(', ');
// "Str +2, Con −2" ↔ { str: 2, con: -2 }.
export function parseAbText(text) {
  const out = {};
  for (const part of str(text).split(/[,;]/)) {
    const m = part.trim().replace(/−/g, '-').match(/^(str|dex|con|int|wis|cha)\w*\s*([+-]?\s*\d+)$/i);
    if (m) out[m[1].toLowerCase()] = Number(m[2].replace(/\s/g, ''));
  }
  return out;
}
export const abChangeText = (ab) => Object.entries(ab || {}).filter(([, v]) => v).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)} ${v > 0 ? '+' : '−'}${Math.abs(v)}`).join(', ');
const cleanAb = (ab, d = 10) => Object.fromEntries(R.ABILITIES.map((a) => [a, Math.max(0, Math.round(numOr(ab?.[a], d)))]));
const cleanAtk = (atk) => (Array.isArray(atk) ? atk : []).filter((a) => a && str(a.n)).map((a) => ({ n: str(a.n).toLowerCase(), count: Math.max(1, Math.round(numOr(a.count, 1))),
  dice: str(a.dice), extra: str(a.extra), ...(a.sec ? { sec: true } : {}) }));
const speedText = (spd, other) => [`${spd} ft`, str(other)].filter((x) => x && x !== '0 ft').join(', ');
const otherSpeeds = (e) => str(e.speed).replace(new RegExp(`^${numOr(e.spd)} ft,?\\s*`), '');

// A clean entry for a list from anything: the editor's form, a stored entry or an imported one. null without a name.
export function cleanEntry(list, raw) {
  if (!HB_LISTS[list] || !raw || typeof raw !== 'object') return null;
  const n = str(raw.n).slice(0, 80);
  if (!n) return null;
  const base = { n, s: str(raw.s).slice(0, 400), src: ['Homebrew'], hb: str(raw.hb).replace(/[^\w-]/g, '').slice(0, 16) || R.uid() };
  const fx = fxStore(list, fxRows(raw.fx));
  if (list === 'feats') return { ...base, t: (Array.isArray(raw.t) ? raw.t : []).map(str).filter((t) => FEAT_TYPES.includes(t)), pre: str(raw.pre), fx };
  if (list === 'items') {
    const k = pick(raw.k, ITEM_KINDS, 'gear'), e = { ...base, k, cost: str(raw.cost), wt: Math.max(0, numOr(raw.wt)), fx };
    if (raw.cl !== undefined && str(raw.cl) !== '') e.cl = Math.max(0, numOr(raw.cl));
    if (!armorish(e)) { const slot = pick(str(raw.slot), SLOTS, ''); if (slot) e.slot = slot; }
    if (armorish(e)) Object.assign(e, { cat: k === 'armor' ? pick(raw.cat, FIELDS.items[6][3], 'light') : '', ac: Math.max(0, numOr(raw.ac)),
      maxDex: str(raw.maxDex) === '' ? '' : Math.max(0, numOr(raw.maxDex)), acp: Math.abs(numOr(raw.acp)), asf: Math.max(0, numOr(raw.asf)) });
    return e;
  }
  if (list === 'weapons') {
    const e = { ...base, p: pick(raw.p, FIELDS.weapons[0][3], 'simple'), c: pick(raw.c, FIELDS.weapons[1][3], 'one') };
    for (const k of ['dM', 'dS', 'crit', 'type', 'range', 'wt', 'cost', 'sp', 'g']) e[k] = str(raw[k]);
    if (!e.dS) e.dS = e.dM;
    if (e.p === 'firearm') e.c = 'ranged';
    return e;
  }
  if (list === 'spells') {
    const lv = typeof raw.lv === 'string' ? parseLevels(raw.lv) : Object.fromEntries(Object.entries(raw.lv || {})
      .filter(([k, v]) => /^[a-z]+$/.test(k) && Number.isInteger(Number(v)) && v >= 0 && v <= 9).map(([k, v]) => [k, Number(v)]));
    const e = { ...base, lv: Object.keys(lv).length ? lv : { wizard: 1 }, u: '' };
    for (const k of ['sch', 'ct', 'comp', 'rng', 'area', 'dur', 'sv', 'sr']) e[k] = str(raw[k]);
    e.sch = e.sch.toLowerCase();
    return e;
  }
  if (list === 'traits') return { ...base, c: pick(raw.c, Object.entries(R.TRAIT_CATS), 'combat'), req: str(raw.req), u: '', fx };
  // Companions and familiars: what syncPet() reads.
  const spd = Math.max(0, Math.round(numOr(raw.spd, 30)));
  const pet = { ...base, size: pick(raw.size, SIZE_LIST, list === 'familiars' ? 'T' : 'M'), spd,
    speed: speedText(spd, raw.speed2 !== undefined ? raw.speed2 : otherSpeeds(raw)), nat: Math.max(0, numOr(raw.nat)),
    atk: cleanAtk(typeof raw.atk === 'string' ? parseAttacks(raw.atk) : raw.atk), ab: cleanAb(raw.ab) };
  if (list === 'animals') {
    const e = { ...pet, type: pick(raw.type, FIELDS.animals[0][3], 'animal'), sq: str(raw.sq), sa: str(raw.sa) };
    const a = raw.adv && typeof raw.adv === 'object' ? raw.adv : raw.advLv ? { lv: raw.advLv, size: raw.advSize, nat: raw.advNat,
      ab: typeof raw.advAb === 'string' ? parseAbText(raw.advAb) : raw.advAb, atk: typeof raw.advAtk === 'string' ? parseAttacks(raw.advAtk) : raw.advAtk } : null;
    const lv = a ? Number(a.lv) : 0;
    if (lv === 4 || lv === 7) {
      const atk = cleanAtk(a.atk), ab = Object.fromEntries(Object.entries(a.ab || {}).filter(([k, v]) => R.ABILITIES.includes(k) && numOr(v)).map(([k, v]) => [k, numOr(v)]));
      e.adv = { lv, size: pick(a.size, SIZE_LIST, e.size), nat: numOr(a.nat), ab, ...(atk.length ? { atk } : {}) };
    }
    return e;
  }
  return { ...pet, mon: '', bonus: str(raw.bonus), ctype: str(raw.ctype).toLowerCase() || 'animal', hd: 1, feats: [], skills: {}, racial: {},
    senses: str(raw.senses), sq: str(raw.sq), ...(fx.length ? { fx } : {}) };
}
// The editor's starting values for an entry (or a new one): text versions of the parsed fields.
export function formOf(list, e) {
  const f = { ...(e || {}) };
  if (!e) Object.assign(f, { n: '', s: '' }, { items: { k: 'wondrous' }, weapons: { p: 'martial', c: 'one' }, traits: { c: 'combat' },
    animals: { type: 'animal', size: 'M', spd: 40, ab: cleanAb({}) }, familiars: { size: 'T', spd: 30, ctype: 'animal', ab: cleanAb({}) } }[list] || {});
  f.fx = fxRows(f.fx);
  if (list === 'spells') f.lv = levelsText(f.lv);
  if (list === 'animals' || list === 'familiars') { f.atk = attacksText(f.atk); f.speed2 = e ? otherSpeeds(e) : ''; }
  if (list === 'animals' && e?.adv) Object.assign(f, { advLv: String(e.adv.lv), advSize: e.adv.size, advNat: e.adv.nat || '', advAb: abChangeText(e.adv.ab), advAtk: attacksText(e.adv.atk) });
  return f;
}
// A saved store's homebrew, cleaned (bad entries dropped).
export function cleanAll(hb) {
  const out = emptyHomebrew();
  for (const k of Object.keys(out)) out[k] = (Array.isArray(hb?.[k]) ? hb[k] : []).map((e) => cleanEntry(k, e)).filter(Boolean);
  return out;
}
export const countOf = (hb) => Object.keys(HB_LISTS).reduce((t, k) => t + (hb?.[k]?.length || 0), 0);
export function summary(hb) {
  const parts = Object.keys(HB_LISTS).filter((k) => hb?.[k]?.length).map((k) => `${hb[k].length} ${hb[k].length === 1 ? HB_LISTS[k].toLowerCase().replace(/^gear or magic /, '') : HB_PLURAL[k]}`);
  return parts.join(', ');
}
// Merge entries from a file: the same entry (by id) or the same name in the same list is replaced, the rest added.
export function merge(cur, incoming) {
  const out = cleanAll(cur), inc = cleanAll(incoming);
  let added = 0, replaced = 0;
  for (const k of Object.keys(out)) for (const e of inc[k]) {
    const i = out[k].findIndex((x) => x.hb === e.hb || x.n.toLowerCase() === e.n.toLowerCase());
    if (i >= 0) { out[k][i] = { ...e, hb: out[k][i].hb }; replaced++; } else { out[k].push(e); added++; }
  }
  return { hb: out, added, replaced };
}
export const fileData = (hb) => ({ app: 'hero-ledger', kind: 'homebrew', schema: 1, exported: new Date().toISOString(), homebrew: cleanAll(hb) });
// What a homebrew entry does that the app counts, as a short line (or '').
export const countsText = (list, e) => R.describeEffects(fxRows(e.fx));
