// rules.js: the rules math. Pure functions, no DOM, so tests.html can check it.
// Mechanics follow the open (OGL) first-edition rules. All text here is our own wording.

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_NAMES = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution',
  int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
};

// mod = size bonus/penalty to AC and attacks; special = to CMB/CMD;
// carry = carrying-capacity multiplier for two-legged creatures, carryQuad for four-legged.
export const SIZES = [
  { key: 'F', name: 'Fine',        mod: 8,  special: -8, fly: 8,  stealth: 16,  carry: 0.125, carryQuad: 0.25 },
  { key: 'D', name: 'Diminutive',  mod: 4,  special: -4, fly: 6,  stealth: 12,  carry: 0.25,  carryQuad: 0.5 },
  { key: 'T', name: 'Tiny',        mod: 2,  special: -2, fly: 4,  stealth: 8,   carry: 0.5,   carryQuad: 0.75 },
  { key: 'S', name: 'Small',       mod: 1,  special: -1, fly: 2,  stealth: 4,   carry: 0.75,  carryQuad: 1 },
  { key: 'M', name: 'Medium',      mod: 0,  special: 0,  fly: 0,  stealth: 0,   carry: 1,     carryQuad: 1.5 },
  { key: 'L', name: 'Large',       mod: -1, special: 1,  fly: -2, stealth: -4,  carry: 2,     carryQuad: 3 },
  { key: 'H', name: 'Huge',        mod: -2, special: 2,  fly: -4, stealth: -8,  carry: 4,     carryQuad: 6 },
  { key: 'G', name: 'Gargantuan',  mod: -4, special: 4,  fly: -6, stealth: -12, carry: 8,     carryQuad: 12 },
  { key: 'C', name: 'Colossal',    mod: -8, special: 8,  fly: -8, stealth: -16, carry: 16,    carryQuad: 24 },
];
export const sizeOf = (key) => SIZES.find((s) => s.key === key) || SIZES[4];

// Bonus types. Bonuses of the same type don't add up (only the biggest counts),
// except the ones in ALWAYS_STACK. Penalties (negative values) always add up.
export const BONUS_TYPES = [
  'untyped', 'alchemical', 'armor', 'circumstance', 'competence', 'deflection', 'dodge',
  'enhancement', 'inherent', 'insight', 'luck', 'morale', 'natural', 'profane', 'racial',
  'resistance', 'sacred', 'shield', 'size', 'trait',
];
const ALWAYS_STACK = new Set(['base', 'untyped', 'dodge', 'circumstance']);

// Armor-class bonus types that also count toward CMD.
const CMD_FROM_AC = new Set(['circumstance', 'deflection', 'dodge', 'insight', 'luck', 'morale', 'profane', 'sacred']);
// Armor-class bonus types that touch attacks ignore.
const NOT_TOUCH = new Set(['armor', 'shield', 'natural', 'enhancement']);

export const SKILLS = [
  { key: 'acrobatics',      name: 'Acrobatics',            ability: 'dex', acp: true },
  { key: 'appraise',        name: 'Appraise',              ability: 'int' },
  { key: 'bluff',           name: 'Bluff',                 ability: 'cha' },
  { key: 'climb',           name: 'Climb',                 ability: 'str', acp: true },
  { key: 'craft',           name: 'Craft',                 ability: 'int', multi: true },
  { key: 'diplomacy',       name: 'Diplomacy',             ability: 'cha' },
  { key: 'disable',         name: 'Disable Device',        ability: 'dex', acp: true, trained: true },
  { key: 'disguise',        name: 'Disguise',              ability: 'cha' },
  { key: 'escape',          name: 'Escape Artist',         ability: 'dex', acp: true },
  { key: 'fly',             name: 'Fly',                   ability: 'dex', acp: true },
  { key: 'handle',          name: 'Handle Animal',         ability: 'cha', trained: true },
  { key: 'heal',            name: 'Heal',                  ability: 'wis' },
  { key: 'intimidate',      name: 'Intimidate',            ability: 'cha' },
  { key: 'k_arcana',        name: 'Knowledge (arcana)',      ability: 'int', trained: true },
  { key: 'k_dungeoneering', name: 'Knowledge (dungeoneering)', ability: 'int', trained: true },
  { key: 'k_engineering',   name: 'Knowledge (engineering)', ability: 'int', trained: true },
  { key: 'k_geography',     name: 'Knowledge (geography)',   ability: 'int', trained: true },
  { key: 'k_history',       name: 'Knowledge (history)',     ability: 'int', trained: true },
  { key: 'k_local',         name: 'Knowledge (local)',       ability: 'int', trained: true },
  { key: 'k_nature',        name: 'Knowledge (nature)',      ability: 'int', trained: true },
  { key: 'k_nobility',      name: 'Knowledge (nobility)',    ability: 'int', trained: true },
  { key: 'k_planes',        name: 'Knowledge (planes)',      ability: 'int', trained: true },
  { key: 'k_religion',      name: 'Knowledge (religion)',    ability: 'int', trained: true },
  { key: 'linguistics',     name: 'Linguistics',           ability: 'int', trained: true },
  { key: 'perception',      name: 'Perception',            ability: 'wis' },
  { key: 'perform',         name: 'Perform',               ability: 'cha', multi: true },
  { key: 'profession',      name: 'Profession',            ability: 'wis', multi: true, trained: true },
  { key: 'ride',            name: 'Ride',                  ability: 'dex', acp: true },
  { key: 'sense',           name: 'Sense Motive',          ability: 'wis' },
  { key: 'sleight',         name: 'Sleight of Hand',       ability: 'dex', acp: true, trained: true },
  { key: 'spellcraft',      name: 'Spellcraft',            ability: 'int', trained: true },
  { key: 'stealth',         name: 'Stealth',               ability: 'dex', acp: true },
  { key: 'survival',        name: 'Survival',              ability: 'wis' },
  { key: 'swim',            name: 'Swim',                  ability: 'str', acp: true },
  { key: 'umd',             name: 'Use Magic Device',      ability: 'cha', trained: true },
];
export const skillDef = (key) => SKILLS.find((s) => s.key === key);

// Class presets: hit die, BAB progression, good/poor saves, skill ranks per level, class skills.
// 'knowledge' in a skill list means every Knowledge skill.
const K = (...subs) => subs.map((s) => 'k_' + s);
export const CLASSES = {
  barbarian:  { name: 'Barbarian',  hd: 12, bab: 'full', fort: 'good', ref: 'poor', will: 'poor', ranks: 4,
    skills: ['acrobatics', 'climb', 'craft', 'handle', 'intimidate', ...K('nature'), 'perception', 'ride', 'survival', 'swim'] },
  bard:       { name: 'Bard',       hd: 8,  bab: '3/4',  fort: 'poor', ref: 'good', will: 'good', ranks: 6,
    skills: ['acrobatics', 'appraise', 'bluff', 'climb', 'craft', 'diplomacy', 'disguise', 'escape', 'intimidate', 'knowledge', 'linguistics', 'perception', 'perform', 'profession', 'sense', 'sleight', 'spellcraft', 'stealth', 'umd'] },
  cleric:     { name: 'Cleric',     hd: 8,  bab: '3/4',  fort: 'good', ref: 'poor', will: 'good', ranks: 2,
    skills: ['appraise', 'craft', 'diplomacy', 'heal', ...K('arcana', 'history', 'nobility', 'planes', 'religion'), 'linguistics', 'profession', 'sense', 'spellcraft'] },
  druid:      { name: 'Druid',      hd: 8,  bab: '3/4',  fort: 'good', ref: 'poor', will: 'good', ranks: 4,
    skills: ['climb', 'craft', 'fly', 'handle', 'heal', ...K('geography', 'nature'), 'perception', 'profession', 'ride', 'spellcraft', 'survival', 'swim'] },
  fighter:    { name: 'Fighter',    hd: 10, bab: 'full', fort: 'good', ref: 'poor', will: 'poor', ranks: 2,
    skills: ['climb', 'craft', 'handle', 'intimidate', ...K('dungeoneering', 'engineering'), 'profession', 'ride', 'survival', 'swim'] },
  monk:       { name: 'Monk',       hd: 8,  bab: '3/4',  fort: 'good', ref: 'good', will: 'good', ranks: 4,
    skills: ['acrobatics', 'climb', 'craft', 'escape', 'intimidate', ...K('history', 'religion'), 'perception', 'perform', 'profession', 'ride', 'sense', 'stealth', 'swim'] },
  paladin:    { name: 'Paladin',    hd: 10, bab: 'full', fort: 'good', ref: 'poor', will: 'good', ranks: 2,
    skills: ['craft', 'diplomacy', 'handle', 'heal', ...K('nobility', 'religion'), 'profession', 'ride', 'sense', 'spellcraft'] },
  ranger:     { name: 'Ranger',     hd: 10, bab: 'full', fort: 'good', ref: 'good', will: 'poor', ranks: 6,
    skills: ['climb', 'craft', 'handle', 'heal', 'intimidate', ...K('dungeoneering', 'geography', 'nature'), 'perception', 'profession', 'ride', 'spellcraft', 'stealth', 'survival', 'swim'] },
  rogue:      { name: 'Rogue',      hd: 8,  bab: '3/4',  fort: 'poor', ref: 'good', will: 'poor', ranks: 8,
    skills: ['acrobatics', 'appraise', 'bluff', 'climb', 'craft', 'diplomacy', 'disable', 'disguise', 'escape', 'intimidate', ...K('dungeoneering', 'local'), 'linguistics', 'perception', 'perform', 'profession', 'sense', 'sleight', 'stealth', 'swim', 'umd'] },
  sorcerer:   { name: 'Sorcerer',   hd: 6,  bab: '1/2',  fort: 'poor', ref: 'poor', will: 'good', ranks: 2,
    skills: ['appraise', 'bluff', 'craft', 'fly', 'intimidate', ...K('arcana'), 'profession', 'spellcraft', 'umd'] },
  wizard:     { name: 'Wizard',     hd: 6,  bab: '1/2',  fort: 'poor', ref: 'poor', will: 'good', ranks: 2,
    skills: ['appraise', 'craft', 'fly', 'knowledge', 'linguistics', 'profession', 'spellcraft'] },
  alchemist:  { name: 'Alchemist',  hd: 8,  bab: '3/4',  fort: 'good', ref: 'good', will: 'poor', ranks: 4,
    skills: ['appraise', 'craft', 'disable', 'fly', 'heal', ...K('arcana', 'nature'), 'perception', 'profession', 'sleight', 'spellcraft', 'survival', 'umd'] },
  cavalier:   { name: 'Cavalier',   hd: 10, bab: 'full', fort: 'good', ref: 'poor', will: 'poor', ranks: 4,
    skills: ['bluff', 'climb', 'craft', 'diplomacy', 'handle', 'intimidate', 'profession', 'ride', 'sense', 'swim'] },
  gunslinger: { name: 'Gunslinger', hd: 10, bab: 'full', fort: 'good', ref: 'good', will: 'poor', ranks: 4,
    skills: ['acrobatics', 'bluff', 'climb', 'craft', 'handle', 'heal', 'intimidate', ...K('engineering', 'local'), 'perception', 'profession', 'ride', 'sleight', 'survival', 'swim'] },
  inquisitor: { name: 'Inquisitor', hd: 8,  bab: '3/4',  fort: 'good', ref: 'poor', will: 'good', ranks: 6,
    skills: ['bluff', 'climb', 'craft', 'diplomacy', 'disguise', 'heal', 'intimidate', ...K('dungeoneering', 'nature', 'planes', 'religion'), 'perception', 'profession', 'ride', 'sense', 'spellcraft', 'stealth', 'survival', 'swim'] },
  magus:      { name: 'Magus',      hd: 8,  bab: '3/4',  fort: 'good', ref: 'poor', will: 'good', ranks: 2,
    skills: ['climb', 'craft', 'fly', 'intimidate', ...K('arcana', 'dungeoneering', 'planes'), 'profession', 'ride', 'spellcraft', 'swim', 'umd'] },
  oracle:     { name: 'Oracle',     hd: 8,  bab: '3/4',  fort: 'poor', ref: 'poor', will: 'good', ranks: 4,
    skills: ['craft', 'diplomacy', 'heal', ...K('history', 'planes', 'religion'), 'profession', 'sense', 'spellcraft'] },
  summoner:   { name: 'Summoner',   hd: 8,  bab: '3/4',  fort: 'poor', ref: 'poor', will: 'good', ranks: 2,
    skills: ['craft', 'fly', 'handle', 'knowledge', 'linguistics', 'profession', 'ride', 'spellcraft', 'umd'] },
  witch:      { name: 'Witch',      hd: 6,  bab: '1/2',  fort: 'poor', ref: 'poor', will: 'good', ranks: 2,
    skills: ['craft', 'fly', 'heal', 'intimidate', ...K('arcana', 'history', 'nature', 'planes'), 'profession', 'spellcraft', 'umd'] },
};

export const mod = (score) => Math.floor((score - 10) / 2);
export const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const signed = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);

export function babFor(prog, level) {
  if (prog === 'full') return level;
  if (prog === '3/4') return Math.floor((level * 3) / 4);
  return Math.floor(level / 2);
}
export const saveFor = (prog, level) => (prog === 'good' ? 2 + Math.floor(level / 2) : Math.floor(level / 3));

// Heavy-load limits (lbs) for Strength 1-29, Medium two-legged creature.
const HEAVY = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 150, 175, 200, 230, 260, 300, 350,
  400, 460, 520, 600, 700, 800, 920, 1040, 1200, 1400];
export function carrying(str, sizeKey = 'M', quadruped = false) {
  let s = Math.max(0, Math.floor(str)), mult = 1;
  while (s > 29) { s -= 10; mult *= 4; }
  const size = sizeOf(sizeKey);
  const heavy = HEAVY[s] * mult * (quadruped ? size.carryQuad : size.carry);
  return { light: Math.floor(heavy / 3), medium: Math.floor((heavy * 2) / 3), heavy };
}

// Combine a list of modifiers into a total with a readable breakdown.
// Each mod: { label, value, type }. Returns { total, parts: [{label, value, type, applied}] }.
export function combine(mods) {
  const parts = mods
    .filter((m) => m.keep || num(m.value) !== 0)
    .map((m) => ({ label: m.label, value: num(m.value), type: m.type || 'untyped', applied: true }));
  const best = {};
  parts.forEach((p, i) => {
    if (p.value < 0 || ALWAYS_STACK.has(p.type)) return;
    if (best[p.type] === undefined || p.value > parts[best[p.type]].value) best[p.type] = i;
  });
  parts.forEach((p, i) => {
    if (p.value > 0 && !ALWAYS_STACK.has(p.type) && best[p.type] !== i) p.applied = false;
  });
  const total = parts.reduce((t, p) => t + (p.applied ? p.value : 0), 0);
  return { total, parts };
}
const base = (label, value) => ({ label, value, type: 'base', keep: true });
const fixed = (label, value) => ({ label, value, type: 'base' });

// Every modifier on the character, as { target, type, value, label }.
// Targets: ability keys, ac, attack, attack.melee, attack.ranged, damage, damage.melee,
// damage.ranged, save, save.fort/ref/will, skill, skill.<key>, init, cmb, cmd, hp, speed.
export function collectMods(c) {
  const out = [];
  const add = (target, type, value, label) => { if (num(value)) out.push({ target, type, value: num(value), label }); };
  for (const a of ABILITIES) add(a, 'enhancement', c.abilities[a].enh, 'Item (enhancement)');
  const d = c.defense;
  add('ac', 'armor', d.armor, 'Armor');
  add('ac', 'shield', d.shield, 'Shield');
  add('ac', 'natural', d.natural, 'Natural armor');
  add('ac', 'deflection', d.deflection, 'Deflection');
  add('ac', 'dodge', d.dodge, 'Dodge');
  add('ac', 'untyped', d.misc, 'Other');
  add('init', 'untyped', c.misc.init, 'Other');
  add('save.fort', 'untyped', c.misc.fort, 'Other');
  add('save.ref', 'untyped', c.misc.ref, 'Other');
  add('save.will', 'untyped', c.misc.will, 'Other');
  add('save', 'resistance', c.misc.resistance, 'Resistance (cloak etc.)');
  add('cmb', 'untyped', c.misc.cmb, 'Other');
  add('cmd', 'untyped', c.misc.cmd, 'Other');
  for (const b of c.buffs || []) {
    if (!b.active) continue;
    for (const e of b.effects || []) add(e.target, e.type || 'untyped', e.value, b.name || 'Buff');
  }
  return out;
}

export function isClassSkill(entry, classes) {
  if (entry.cs) return true;
  return classes.some((cl) => {
    const p = CLASSES[cl.preset];
    if (!p) return false;
    return p.skills.includes(entry.key) || (entry.key.startsWith('k_') && p.skills.includes('knowledge'));
  });
}

// Work out every number on the sheet.
export function compute(c) {
  const mods = collectMods(c);
  const pick = (...targets) => mods.filter((m) => targets.includes(m.target));
  const size = sizeOf(c.size);
  const classes = c.classes.filter((cl) => num(cl.level) > 0);
  const level = classes.reduce((t, cl) => t + num(cl.level), 0);
  const D = { level, size };

  // Abilities
  D.abilities = {};
  for (const a of ABILITIES) {
    const r = combine([base('Base score', num(c.abilities[a].base)), ...pick(a)]);
    D.abilities[a] = { score: r.total, mod: mod(r.total), total: mod(r.total), parts: r.parts };
  }
  const M = (a) => D.abilities[a].mod;

  // BAB and base saves
  D.bab = combine(classes.length
    ? classes.map((cl) => base(`${cl.name || 'Class'} ${cl.level}`, babFor(cl.bab, num(cl.level))))
    : [base('No class levels', 0)]);
  const baseSave = (s) => classes.map((cl) => base(`${cl.name || 'Class'} ${cl.level}`, saveFor(cl[s], num(cl.level))));

  // Hit points
  const conHp = M('con') * level;
  const hp = combine([
    base('Hit dice (rolled)', num(c.hp.rolled)),
    fixed(`Con ${signed(M('con'))} × ${level} levels`, conHp),
    fixed('Favored class, feats, other', num(c.hp.misc)),
    ...pick('hp'),
  ]);
  const max = Math.max(level, hp.total);
  const current = max - num(c.hp.damage);
  const nonlethal = num(c.hp.nonlethal);
  let status = 'ok';
  if (current <= -D.abilities.con.score) status = 'dead';
  else if (current < 0) status = 'dying';
  else if (current === 0) status = 'disabled';
  else if (nonlethal > current) status = 'unconscious';
  else if (nonlethal === current) status = 'staggered';
  D.hp = { max, current, temp: num(c.hp.temp), nonlethal, status, total: max, parts: hp.parts };

  // Armor class
  const maxDex = c.defense.maxDex === '' || c.defense.maxDex == null ? null : num(c.defense.maxDex);
  const dexAC = maxDex == null ? M('dex') : Math.min(M('dex'), maxDex);
  const dexLabel = maxDex != null && M('dex') > maxDex ? `Dex (capped at ${signed(maxDex)})` : 'Dex';
  const acMods = pick('ac');
  D.ac = combine([base('Base', 10), fixed(dexLabel, dexAC), { label: 'Size', value: size.mod, type: 'base' }, ...acMods]);
  D.touch = combine([base('Base', 10), fixed(dexLabel, dexAC), { label: 'Size', value: size.mod, type: 'base' },
    ...acMods.filter((m) => !NOT_TOUCH.has(m.type))]);
  D.flat = combine([base('Base', 10), fixed('Dex (only a penalty counts)', Math.min(0, dexAC)), { label: 'Size', value: size.mod, type: 'base' },
    ...acMods.filter((m) => m.type !== 'dodge')]);

  // Combat maneuvers
  const cmbAbility = c.cmbUsesDex || size.special <= -2 ? 'dex' : 'str';
  D.cmb = combine([base('BAB', D.bab.total), fixed(cmbAbility === 'dex' ? 'Dex' : 'Str', M(cmbAbility)),
    fixed('Size', size.special), ...pick('cmb')]);
  const cmdAc = acMods.filter((m) => m.value < 0 || CMD_FROM_AC.has(m.type));
  D.cmd = combine([base('Base', 10), base('BAB', D.bab.total), fixed('Str', M('str')), fixed('Dex', M('dex')),
    fixed('Size', size.special), ...cmdAc, ...pick('cmd')]);
  D.cmdFlat = combine([base('Base', 10), base('BAB', D.bab.total), fixed('Str', M('str')),
    fixed('Dex (only a penalty counts)', Math.min(0, M('dex'))), fixed('Size', size.special),
    ...cmdAc.filter((m) => m.type !== 'dodge'), ...pick('cmd')]);

  // Saves and initiative
  const saveAb = { fort: 'con', ref: 'dex', will: 'wis' };
  D.saves = {};
  for (const s of ['fort', 'ref', 'will']) {
    D.saves[s] = combine([...baseSave(s), fixed(saveAb[s].toUpperCase().slice(0, 1) + saveAb[s].slice(1), M(saveAb[s])),
      ...pick('save', 'save.' + s)]);
    if (!classes.length) D.saves[s].parts.unshift({ label: 'No class levels', value: 0, type: 'base', applied: true });
  }
  D.init = combine([fixed('Dex', M('dex')), ...pick('init')]);
  if (!D.init.parts.length) D.init.parts.push({ label: 'Dex', value: 0, type: 'base', applied: true });

  // Speed
  D.speed = combine([base('Base speed', num(c.speed.base)), ...pick('speed')]);

  // Attacks
  const iter = (bonus) => {
    const n = D.bab.total >= 16 ? 4 : D.bab.total >= 11 ? 3 : D.bab.total >= 6 ? 2 : 1;
    return Array.from({ length: n }, (_, i) => bonus - 5 * i);
  };
  const generic = (kind) => combine([base('BAB', D.bab.total), fixed(kind === 'melee' ? 'Str' : 'Dex', M(kind === 'melee' ? 'str' : 'dex')),
    fixed('Size', size.mod), ...pick('attack', 'attack.' + kind)]);
  D.melee = generic('melee');
  D.ranged = generic('ranged');
  D.attacks = (c.attacks || []).map((w) => {
    const kind = w.kind === 'ranged' ? 'ranged' : 'melee';
    const ab = w.ability || (kind === 'melee' ? 'str' : 'dex');
    const enh = num(w.enh);
    const hit = combine([
      base('BAB', D.bab.total),
      fixed(ab.toUpperCase().slice(0, 1) + ab.slice(1), M(ab)),
      fixed('Size', size.mod),
      { label: enh ? `Weapon +${enh}` : 'Masterwork', value: Math.max(enh, w.mw ? 1 : 0), type: 'enhancement' },
      fixed('Not proficient', w.proficient === false ? -4 : 0),
      { label: 'Weapon other', value: num(w.misc), type: 'untyped' },
      ...pick('attack', 'attack.' + kind),
    ]);
    const dmgAb = w.dmgAbility === 'none' ? null : (w.dmgAbility || (kind === 'melee' ? 'str' : null));
    const mult = w.dmgMult === undefined || w.dmgMult === '' ? 1 : num(w.dmgMult);
    let abDmg = 0;
    if (dmgAb) abDmg = M(dmgAb) < 0 ? M(dmgAb) : Math.floor(M(dmgAb) * mult);
    const dmg = combine([
      fixed(dmgAb ? `${dmgAb.toUpperCase().slice(0, 1) + dmgAb.slice(1)}${mult !== 1 ? ' ×' + mult : ''}` : '', abDmg),
      { label: `Weapon +${enh}`, value: enh, type: 'enhancement' },
      { label: 'Weapon other', value: num(w.dmgMisc), type: 'untyped' },
      ...pick('damage', 'damage.' + kind),
    ]);
    const dice = (w.dice || '').trim();
    return {
      id: w.id, name: w.name || 'Weapon', kind, hit, dmg, attacks: iter(hit.total),
      damageText: dice ? dice + (dmg.total ? ' ' + signed(dmg.total) : '') : signed(dmg.total),
      crit: w.crit || '20/×2', notes: w.notes || '',
    };
  });

  // Skills
  const acp = Math.min(0, -Math.abs(num(c.defense.acp)));
  D.skills = c.skills.map((e) => {
    const def = skillDef(e.key);
    const cs = isClassSkill(e, classes);
    const ranks = num(e.ranks);
    const r = combine([
      base('Ranks', ranks),
      fixed(def.ability.toUpperCase().slice(0, 1) + def.ability.slice(1), M(def.ability)),
      fixed('Trained class skill', cs && ranks > 0 ? 3 : 0),
      fixed('Armor check penalty', def.acp ? acp : 0),
      fixed('Size', e.key === 'fly' ? size.fly : e.key === 'stealth' ? size.stealth : 0),
      { label: 'Other', value: num(e.misc), type: 'untyped' },
      ...pick('skill', 'skill.' + e.key),
    ]);
    const name = def.multi ? `${def.name}${e.sub ? ' (' + e.sub + ')' : ''}` : def.name;
    return { id: e.id, key: e.key, name, ability: def.ability, cs, ranks, trained: !!def.trained,
      unusable: !!def.trained && ranks === 0, acp: !!def.acp, overMax: ranks > level, total: r.total, parts: r.parts };
  });
  const intForRanks = mod(num(c.abilities.int.base) + num(c.abilities.int.enh));
  const available = classes.reduce((t, cl) => t + Math.max(1, num(cl.ranks) + intForRanks) * num(cl.level), 0)
    + num(c.extraRanks);
  D.ranks = { used: c.skills.reduce((t, e) => t + num(e.ranks), 0), available };

  D.carry = carrying(D.abilities.str.score, c.size, !!c.quadruped);
  return D;
}

// ---------- New characters ----------
export const uid = () => Math.random().toString(36).slice(2, 10);

export function newSkills() {
  return SKILLS.map((s) => ({ id: uid(), key: s.key, sub: '', ranks: 0, cs: false, misc: 0 }));
}

export function newClass(preset = 'fighter') {
  const p = CLASSES[preset];
  return p
    ? { id: uid(), preset, name: p.name, level: 1, hd: p.hd, bab: p.bab, fort: p.fort, ref: p.ref, will: p.will, ranks: p.ranks }
    : { id: uid(), preset: 'custom', name: 'Custom', level: 1, hd: 8, bab: '3/4', fort: 'poor', ref: 'poor', will: 'poor', ranks: 2 };
}

export function newCharacter(name = 'New hero') {
  const abilities = {};
  for (const a of ABILITIES) abilities[a] = { base: 10, enh: 0 };
  return {
    schema: 1, id: uid(), name, player: '', race: '', alignment: '', deity: '', size: 'M',
    quadruped: false, cmbUsesDex: false, notes: '',
    classes: [newClass('fighter')],
    abilities,
    hp: { rolled: 10, misc: 0, damage: 0, nonlethal: 0, temp: 0 },
    speed: { base: 30 },
    defense: { armor: 0, shield: 0, natural: 0, deflection: 0, dodge: 0, misc: 0, maxDex: '', acp: 0 },
    misc: { init: 0, fort: 0, ref: 0, will: 0, resistance: 0, cmb: 0, cmd: 0 },
    extraRanks: 0,
    skills: newSkills(),
    attacks: [],
    buffs: [],
    updated: Date.now(),
  };
}

// Fill in anything missing from an older or hand-edited save.
export function normalize(c) {
  const fresh = newCharacter(c.name || 'Hero');
  const out = { ...fresh, ...c };
  for (const k of ['hp', 'speed', 'defense', 'misc']) out[k] = { ...fresh[k], ...(c[k] || {}) };
  out.abilities = {};
  for (const a of ABILITIES) out.abilities[a] = { ...fresh.abilities[a], ...((c.abilities || {})[a] || {}) };
  out.classes = Array.isArray(c.classes) ? c.classes.map((cl) => ({ ...newClass(cl.preset), ...cl, id: cl.id || uid() })) : fresh.classes;
  out.skills = Array.isArray(c.skills) && c.skills.length
    ? c.skills.filter((s) => skillDef(s.key)).map((s) => ({ id: uid(), sub: '', ranks: 0, cs: false, misc: 0, ...s }))
    : fresh.skills;
  for (const def of SKILLS) if (!out.skills.some((s) => s.key === def.key)) out.skills.push({ id: uid(), key: def.key, sub: '', ranks: 0, cs: false, misc: 0 });
  out.attacks = Array.isArray(c.attacks) ? c.attacks.map((w) => ({ id: uid(), proficient: true, ...w })) : [];
  out.buffs = Array.isArray(c.buffs) ? c.buffs : [];
  out.id = c.id || uid();
  return out;
}
