// rules.js: the rules math. Pure functions, no DOM, so tests.html can check it.
// Mechanics follow the open (OGL) first-edition rules. All text here is our own wording.
import CLASS_LIST from './data/classes.js';
import EIDOLON from './data/eidolon.js';
import PET_TABLES from './data/pet_tables.js';
import FEAT_FX from './data/feat_fx.js';
import CHOICE_FX from './data/choice_fx.js';
import ALLY_FX from './data/ally_fx.js';
import WEAPON_LIST from './data/weapons.js';
import DEITY_LIST from './data/deities.js';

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

// The books the lists come from (Pathfinder Unchained from 0.85). A character can switch any off but the Core Rulebook
// (c.booksOff), and the lists then leave out what only those books print. Homebrew, and reprints with one of their books still on, stay.
export const BOOKS = ['Core', 'APG', 'ACG', 'UC', 'UM', 'UE', 'UCa', 'UI', 'UW', 'ARG', 'PU', 'HH'];
export const entryBooks = (e) => [...new Set((Array.isArray(e?.src) ? e.src : e?.src ? [e.src] : []).map((x) => String(x).split(' ')[0]).filter(Boolean))];
export function fromOffBook(c, e) {
  const off = c?.booksOff || [];
  if (!off.length || !e || e.hb) return false;
  const b = entryBooks(e);
  return b.length > 0 && b.every((x) => off.includes(x));
}

// Bonus types. Bonuses of the same type don't add up (only the biggest counts),
// except the ones in ALWAYS_STACK. Penalties (negative values) always add up.
export const BONUS_TYPES = [
  'untyped', 'alchemical', 'armor', 'circumstance', 'competence', 'deflection', 'dodge',
  'enhancement', 'naturalEnh', 'inherent', 'insight', 'luck', 'morale', 'natural', 'profane', 'racial',
  'resistance', 'sacred', 'shield', 'size', 'trait', 'cover',
];
export const typeLabel = (t) => (t === 'naturalEnh' ? 'natural armor enhancement' : t);
const ALWAYS_STACK = new Set(['base', 'untyped', 'dodge', 'circumstance']);

// Armor-class bonus types that also count toward CMD.
const CMD_FROM_AC = new Set(['circumstance', 'deflection', 'dodge', 'insight', 'luck', 'morale', 'profane', 'sacred']);
// Armor-class bonus types that touch attacks ignore.
const NOT_TOUCH = new Set(['armor', 'shield', 'natural', 'naturalEnh', 'enhancement']);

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

// Classes from the class list (data/classes.js, built by tools/build_classes.py): hit die, BAB progression, good/poor saves,
// skill ranks per level, class skills (Knowledge skills as k_*), and the list entry (level table, spells, features) as list.
export const CLASSES = Object.fromEntries(CLASS_LIST.map((e) => [e.k, { name: e.n, hd: e.hd, bab: e.bab, fort: e.fort, ref: e.ref, will: e.will,
  ranks: e.ranks, skills: e.skills, list: e }]));
// Weapon proficiencies by class: groups (simple, martial, firearm) and named weapons.
const WP = {
  barbarian: ['simple martial'], fighter: ['simple martial'], paladin: ['simple martial'], ranger: ['simple martial'],
  cavalier: ['simple martial'], magus: ['simple martial'], gunslinger: ['simple martial firearm'],
  sorcerer: ['simple'], oracle: ['simple'], summoner: ['simple'], witch: ['simple'], cleric: ['simple', 'your deity’s favored weapon'],
  alchemist: ['simple', 'bomb'],
  bard: ['simple', 'longsword, rapier, sap, short sword, shortbow, whip'],
  rogue: ['simple', 'hand crossbow, rapier, sap, shortbow, short sword'],
  inquisitor: ['simple', 'hand crossbow, longbow, repeating crossbow, shortbow, your deity’s favored weapon'],
  druid: ['', 'club, dagger, dart, quarterstaff, scimitar, scythe, sickle, shortspear, sling, spear'],
  monk: ['', 'club, heavy crossbow, light crossbow, dagger, handaxe, javelin, kama, nunchaku, quarterstaff, sai, shortspear, short sword, shuriken, siangham, sling, spear'],
  wizard: ['', 'club, dagger, heavy crossbow, light crossbow, quarterstaff'],
  antipaladin: ['simple martial'], bloodrager: ['simple martial'], hunter: ['simple martial'], skald: ['simple martial'], slayer: ['simple martial'],
  swashbuckler: ['simple martial'], vigilante: ['simple martial'], samurai: ['simple martial', 'katana, naginata, wakizashi'],
  warpriest: ['simple martial', 'your deity’s favored weapon'], arcanist: ['simple'], shaman: ['simple'],
  brawler: ['simple', 'handaxe, short sword, close weapons (fighter group)'],
  investigator: ['simple', 'hand crossbow, rapier, sap, shortbow, short sword, sword cane'],
  ninja: ['simple', 'kama, katana, kusarigama, nunchaku, sai, shortbow, short sword, shuriken, siangham, wakizashi'],
  shifter: ['', 'club, dagger, dart, quarterstaff, scimitar, scythe, sickle, shortspear, sling, spear'],
};
for (const [k, [groups, names = '']] of Object.entries(WP)) CLASSES[k].weapons = { groups: groups ? groups.split(' ') : [], names };
for (const e of CLASS_LIST) if (e.pr) CLASSES[e.k].weapons = { groups: e.wp?.groups || [], names: e.wp?.names || '' };
// Pathfinder Unchained classes (0.85) are their own list entries ('monk (unchained)'); where the rules name a class
// (weapon lists, counter presets, prestige stacking, archetypes) they count as the class they rework.
export const baseClass = (k) => String(k || '').replace(/ \(unchained\)$/, '');
export const isUnchained = (k) => / \(unchained\)$/.test(String(k || ''));
for (const e of CLASS_LIST) if (isUnchained(e.k) && CLASSES[baseClass(e.k)]?.weapons) CLASSES[e.k].weapons = CLASSES[baseClass(e.k)].weapons;

export const mod = (score) => Math.floor((score - 10) / 2);
export const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const signed = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);

export function babFor(prog, level) {
  if (prog === 'full') return level;
  if (prog === '3/4') return Math.floor((level * 3) / 4);
  return Math.floor(level / 2);
}
// Prestige classes have their own save table: +1 at 1st on a good save, +0 on a poor one.
export const saveFor = (prog, level, prestige = false) => (prestige
  ? Math.floor((level + 1) / (prog === 'good' ? 2 : 3))
  : prog === 'good' ? 2 + Math.floor(level / 2) : Math.floor(level / 3));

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

// ---------- Gear ----------
// Armor numbers are the open-rules table values: AC bonus, max Dex, check penalty (as a positive
// number), arcane spell failure %, weight in lb for a Medium wearer.
const armor = (name, cat, ac, maxDex, acp, asf, weight) => ({ name, kind: cat === 'shield' ? 'shield' : 'armor', cat: cat === 'shield' ? '' : cat, ac, maxDex, acp, asf, weight, qty: 1 });
const item = (name, weight, kind = 'item', qty = 1) => ({ name, kind, weight, qty });
// Common magic items from the open rules: slot, weight in lb, and what they do in our own words.
// Their bonuses aren't added to the sheet automatically; enter them on the Build tab or as an effect.
const magic = (name, fits, weight, notes) => ({ name, kind: 'item', weight, qty: 1, fits: [fits], notes });
export const GEAR_PRESETS = {
  'Light armor': [armor('Padded armor', 'light', 1, 8, 0, 5, 10), armor('Leather armor', 'light', 2, 6, 0, 10, 15),
    armor('Studded leather', 'light', 3, 5, 1, 15, 20), armor('Chain shirt', 'light', 4, 4, 2, 20, 25)],
  'Medium armor': [armor('Hide armor', 'medium', 4, 4, 3, 20, 25), armor('Scale mail', 'medium', 5, 3, 4, 25, 30),
    armor('Chainmail', 'medium', 6, 2, 5, 30, 40), armor('Breastplate', 'medium', 6, 3, 4, 25, 30)],
  'Heavy armor': [armor('Splint mail', 'heavy', 7, 0, 7, 40, 45), armor('Banded mail', 'heavy', 7, 1, 6, 35, 35),
    armor('Half-plate', 'heavy', 8, 0, 7, 40, 50), armor('Full plate', 'heavy', 9, 1, 6, 35, 50)],
  Shields: [armor('Buckler', 'shield', 1, '', 1, 5, 5), armor('Light wooden shield', 'shield', 1, '', 1, 5, 5),
    armor('Light steel shield', 'shield', 1, '', 1, 5, 6), armor('Heavy wooden shield', 'shield', 2, '', 2, 15, 10),
    armor('Heavy steel shield', 'shield', 2, '', 2, 15, 15), armor('Tower shield', 'shield', 4, 2, 10, 50, 45)],
  Ammunition: [item('Arrows', 0.15, 'ammo', 20), item('Crossbow bolts', 0.1, 'ammo', 10), item('Sling bullets', 0.5, 'ammo', 10),
    item('Blowgun darts', 0.02, 'ammo', 10)],
  'Adventuring gear': [item('Backpack', 2), item('Bedroll', 5), item('Blanket', 3), { ...item('Belt pouch', 0.5), fits: [] }, item('Flint and steel', 0),
    item('Rope, hemp (50 ft)', 10), item('Rope, silk (50 ft)', 5), item('Grappling hook', 4), item('Crowbar', 5), item('Torch', 1, 'consumable', 5),
    item('Lantern, hooded', 2), item('Oil flask', 1, 'consumable', 2), item('Trail rations (days)', 1, 'consumable', 5), item('Waterskin', 4),
    item('Healer’s kit (uses)', 0.1, 'consumable', 10), item('Thieves’ tools', 1), item('Spell component pouch', 2),
    item('Holy symbol, wooden', 0), item('Potion', 0, 'consumable'), item('Tent', 20)],
  'Wondrous items': [
    magic('Hat of disguise', 'head', 0, 'Disguise self at will, changing how you look.'),
    magic('Helm of comprehend languages and read magic', 'head', 3, 'Understand spoken and written languages, and read magic, at will.'),
    magic('Headband of alluring charisma +2', 'headband', 1, '+2 enhancement to Cha.'),
    magic('Headband of inspired wisdom +2', 'headband', 1, '+2 enhancement to Wis.'),
    magic('Headband of vast intelligence +2', 'headband', 1, '+2 enhancement to Int, with ranks in one skill.'),
    magic('Goggles of night', 'eyes', 0, 'Darkvision 60 ft.'),
    magic('Eyes of the eagle', 'eyes', 0, '+5 competence on Perception.'),
    magic('Amulet of natural armor +1', 'neck', 0, '+1 enhancement to natural armor.'),
    magic('Amulet of mighty fists +1', 'neck', 0, '+1 enhancement on unarmed strikes and natural attacks.'),
    magic('Brooch of shielding', 'neck', 0, 'Absorbs magic missile damage, up to 101 points.'),
    magic('Cloak of resistance +1', 'shoulders', 1, '+1 resistance on all saves.'),
    magic('Cloak of resistance +2', 'shoulders', 1, '+2 resistance on all saves.'),
    magic('Cloak of resistance +3', 'shoulders', 1, '+3 resistance on all saves.'),
    magic('Cloak of elvenkind', 'shoulders', 1, '+5 competence on Stealth with the hood up.'),
    magic('Monk’s robe', 'body', 1, 'Monk abilities work as if you were five levels higher.'),
    magic('Vest of escape', 'chest', 0, '+4 competence on Disable Device (locks) and +6 on Escape Artist.'),
    magic('Belt of giant strength +2', 'belt', 1, '+2 enhancement to Str.'),
    magic('Belt of incredible dexterity +2', 'belt', 1, '+2 enhancement to Dex.'),
    magic('Belt of mighty constitution +2', 'belt', 1, '+2 enhancement to Con.'),
    magic('Bracers of armor +1', 'wrists', 1, '+1 armor bonus (doesn’t stack with worn armor).'),
    magic('Bracers of armor +2', 'wrists', 1, '+2 armor bonus (doesn’t stack with worn armor).'),
    magic('Gloves of swimming and climbing', 'hands', 0, '+5 competence on Swim and Climb.'),
    magic('Glove of storing', 'hands', 0, 'Stores one held item until you call it back.'),
    magic('Ring of protection +1', 'ring', 0, '+1 deflection to AC.'),
    magic('Ring of protection +2', 'ring', 0, '+2 deflection to AC.'),
    magic('Ring of feather falling', 'ring', 0, 'Feather fall when you fall more than 5 ft.'),
    magic('Ring of sustenance', 'ring', 0, 'No need to eat or drink; 2 hours of sleep is enough.'),
    magic('Boots of elvenkind', 'feet', 1, '+5 competence on Acrobatics.'),
    magic('Boots of striding and springing', 'feet', 1, '+10 ft. speed and +5 competence on Acrobatics jumps.'),
    magic('Slippers of spider climbing', 'feet', 0.5, 'Walk on walls and ceilings at 20 ft.'),
    magic('Wand (track charges on the Daily tab)', 'held', 0, 'Up to 50 charges. Add a counter on the Daily tab.'),
  ],
};
export const GEAR_KINDS = [['item', 'Item'], ['armor', 'Armor (worn on the body)'], ['shield', 'Shield'], ['ammo', 'Ammunition'], ['consumable', 'Uses up (torches, rations…)']];
export function newGear(preset = {}) {
  const g = { id: uid(), name: 'New item', kind: 'item', qty: 1, weight: 0, carried: true, worn: false, slot: '', notes: '',
    cat: 'light', ac: 0, enh: 0, maxDex: '', acp: 0, asf: 0, mw: false, fits: [], fitsAuto: true, effects: [], on: false, props: [], material: '',
    ...JSON.parse(JSON.stringify(preset)) };
  if (Array.isArray(preset.fits)) g.fitsAuto = false; else g.fits = guessFits(g);
  return g;
}
// A gear item from a list entry (data/items.js): armor numbers, slot, weight, bonuses and summary come along.
const ENTRY_KIND = { armor: 'armor', shield: 'shield', ammo: 'ammo', consumable: 'consumable', poison: 'consumable', cursed: 'item', artifact: 'item' };
// Poisons (0.69): a list entry's pz {t type, sv save, dc, on onset, fr frequency, fx effect, fx2 secondary effect, cure}.
const fxWord = (s) => String(s || '').replace(/^(\d+(?:d\d+)?)\s+(Str|Dex|Con|Int|Wis|Cha)$/i, '$1 $2 damage');
export function poisonSay(pz) {
  if (!pz) return '';
  const n = num(/^(\d+)/.exec(pz.cure || '')?.[1]);
  return [[fxWord(pz.fx), pz.fx2 ? `then ${fxWord(pz.fx2)} on each later failed save` : ''].filter(Boolean).join(', '),
    [pz.fr, pz.on ? `starting after ${pz.on}` : ''].filter(Boolean).join(', '),
    n > 1 ? `${n} saves in a row cure it` : n ? 'one save cures it' : ''].filter(Boolean).join('; ');
}
export const poisonLine = (pz) => [pz.t, pz.dc ? `${pz.sv || 'Fort'} DC ${pz.dc}` : '', poisonSay(pz)].filter(Boolean).join(' · ');
// Poison Use (alchemist, assassin, ninja and others): no chance of poisoning yourself.
export const poisonUse = (c) => (c.classes || []).some((cl) => classFeatures(cl).some((f) => featureKey(f.n) === 'poison use'));
// Poisons that can go on a weapon: injury and contact ones you carry, with a dose left.
export const weaponPoisons = (c) => (c.gear || []).filter((g) => g.poison && ['injury', 'contact'].includes(g.poison.t) && num(g.qty) > 0 && g.carried !== false);
export function gearFromEntry(e) {
  const kind = ENTRY_KIND[e.k] || 'item';
  const fits = e.k === 'armor' ? ['armor'] : e.k === 'shield' || e.k === 'rod' || e.k === 'staff' ? ['held'] : e.slot ? [e.slot === 'held' ? 'held' : e.slot] : null;
  const g = newGear({ name: e.n, kind, weight: num(e.wt), qty: num(e.qty) || 1, notes: e.s || (e.pz ? poisonLine(e.pz) : ''), base: e.n,
    ...(e.pz ? { poison: { n: e.n, ...e.pz } } : {}),
    // A cursed item (0.71): what it looked like and what it does; with no slot, its penalties count while you carry it.
    ...(e.k === 'cursed' ? { curse: { looks: e.looks || '', s: e.s || '' }, on: !e.slot } : {}),
    // An artifact (0.72): minor or major, and how it can be destroyed; with no slot, its bonuses count while you carry it.
    ...(e.art ? { art: { g: e.art, kill: e.kill || '' } } : {}), ...(e.k === 'artifact' ? { on: !e.slot } : {}),
    ...(kind === 'armor' || kind === 'shield' ? { cat: e.cat || '', ac: num(e.ac), maxDex: e.maxDex === '' || e.maxDex == null ? '' : num(e.maxDex), acp: num(e.acp), asf: num(e.asf) } : {}),
    ...(fits ? { fits } : {}), effects: (e.fx || []).map((x) => ({ ...x })),
    enh: num(e.enh), mw: !!e.mw, props: (e.props || []).map(newProp), material: MATERIALS[e.mat] ? e.mat : '' });
  if (kind === 'armor' && !g.cat) g.cat = 'light';
  return g;
}

// ---------- Magic arms: special abilities and materials ----------
// A special ability is copied onto the weapon or armor when added, so the sheet doesn't need the list:
// { n name, b bonus it costs (+1..+5), gp flat price, dmg extra damage text, keen, fx bonuses while worn, s summary, u page }.
export const MATERIALS = {
  '': { name: 'Ordinary', for: ['weapon', 'armor', 'shield'] },
  adamantine: { name: 'Adamantine', for: ['weapon', 'armor', 'shield'], mw: true,
    note: { weapon: 'Ignores hardness under 20; gets past DR/adamantine', armor: 'DR 1/— (light), 2/— (medium), 3/— (heavy)', shield: 'Hardness 20' } },
  coldIron: { name: 'Cold iron', for: ['weapon'], note: { weapon: 'Gets past DR/cold iron (fey, demons)' } },
  silver: { name: 'Alchemical silver', for: ['weapon'], dmg: -1, note: { weapon: '−1 damage; gets past DR/silver (devils, lycanthropes)' } },
  darkwood: { name: 'Darkwood', for: ['weapon', 'shield'], mw: true, half: true, acp: 2, note: { weapon: 'Half weight', shield: 'Half weight; check penalty 2 lower' } },
  mithral: { name: 'Mithral', for: ['weapon', 'armor', 'shield'], mw: true, half: true, acp: 3, maxDex: 2, asf: 10, lighter: true,
    note: { weapon: 'Half weight; counts as silver', armor: 'Half weight; counts one category lighter except for proficiency', shield: 'Half weight' } },
  dragonhide: { name: 'Dragonhide', for: ['armor', 'shield'], mw: true, note: { armor: 'No metal (druids can wear it)', shield: 'No metal' } },
};
const LIGHTER = { heavy: 'medium', medium: 'light', light: 'light' };
const material = (x) => MATERIALS[x.material] || MATERIALS[''];
// Armor and shield numbers after material and magic: what the sheet uses.
export function armorNumbers(g) {
  const m = material(g), magic = num(g.enh) > 0 || (g.props || []).length > 0;
  const maxDex = g.maxDex === '' || g.maxDex == null ? '' : num(g.maxDex) + (m.maxDex || 0);
  // Masterwork takes 1 off the check penalty; mithral (3) and darkwood (2) already include it.
  const acpCut = m.acp || (g.mw || m.mw || magic ? 1 : 0);
  return { ac: num(g.ac) + num(g.enh), maxDex, acp: Math.max(0, num(g.acp) - acpCut), asf: Math.max(0, num(g.asf) - (m.asf || 0)),
    cat: m.lighter && g.kind === 'armor' ? LIGHTER[g.cat] || g.cat : g.cat, weight: m.half ? num(g.weight) / 2 : num(g.weight) };
}
export const itemWeight = (x) => (material(x).half ? num(x.weight) / 2 : num(x.weight));
// Armor, shields and weapons are made for their owner's size, and the lists give Medium weights: a Small suit of armor
// or weapon weighs half, a Large one twice (Tiny armor a tenth, Huge armor five times; weapons halve or double each size).
const ARMOR_WEIGHT = { F: 0.1, D: 0.1, T: 0.1, S: 0.5, M: 1, L: 2, H: 5, G: 8, C: 12 };
const WEAPON_WEIGHT = { F: 0.125, D: 0.125, T: 0.25, S: 0.5, M: 1, L: 2, H: 4, G: 8, C: 16 };
export const sizeWeightMult = (x, sizeKey = 'M') => ((x.kind === 'armor' || x.kind === 'shield' ? ARMOR_WEIGHT
  : x.kind === 'melee' || x.kind === 'ranged' ? WEAPON_WEIGHT : {})[sizeKey] ?? 1);
export const sizedWeight = (x, sizeKey = 'M') => itemWeight(x) * sizeWeightMult(x, sizeKey);
// The bonus a weapon or armor counts as for price and the +10 limit.
export const bonusTotal = (x) => num(x.enh) + (x.props || []).reduce((t, p) => t + num(p.b), 0);
// Price of the magic and material on top of the plain item (weapons ×2,000 per bonus squared, armor ×1,000).
export function magicPrice(x, isWeapon) {
  const t = bonusTotal(x), m = material(x);
  return (t > 0 ? t * t * (isWeapon ? 2000 : 1000) : 0) + (x.props || []).reduce((s, p) => s + num(p.gp), 0)
    + (t > 0 || m.mw || x.mw ? (isWeapon ? 300 : 150) : 0);
}
export function magicWarnings(x) {
  const out = [], t = bonusTotal(x);
  if ((x.props || []).some((p) => num(p.b) > 0) && num(x.enh) < 1) out.push('Special abilities need at least a +1 enhancement bonus');
  if (t > 10) out.push(`Adds up to +${t}; the most is +10`);
  if (num(x.enh) > 5) out.push('Enhancement goes up to +5');
  return out;
}
export const materialNote = (x, kind) => material(x).note?.[kind] || '';
// Keen doubles the threat range: 20 -> 19-20, 19-20 -> 17-20, 18-20 -> 15-20.
export function keenCrit(crit) {
  const m = String(crit || '20/×2').match(/^(\d+)(?:-20)?\/(.*)$/);
  if (!m) return crit;
  const lo = 21 - 2 * (21 - Number(m[1]));
  return `${lo}-20/${m[2]}`;
}
export function newProp(e) {
  const p = { n: e.n, b: num(e.b), gp: num(e.gp) };
  for (const k of ['dmg', 's', 'u']) if (e[k]) p[k] = e[k];
  if (e.keen) p.keen = true;
  if (e.fx && e.fx.length) p.fx = e.fx.map((x) => ({ ...x }));
  return p;
}
// Names of things from the books are in title case ("Brass Knuckles"); small words stay lower except first ("Bag of
// Holding", "Bec de Corbin"), and so do units ("Canvas (sq. yd.)"). The item and weapon lists were converted with these rules.
const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'vs', 'with', 'nor',
  'per', 'than', 'via', 'de', 'du', 'des', 'la', 'le', 'en', 'y']);
const KEEP_LOWER = new Set(['sq', 'yd', 'mi', 'ft', 'lb', 'lbs', 'gp', 'sp', 'cp', 'oz', 'x']);
const capPart = (p, first) => (!p || !/^\p{Ll}/u.test(p) || KEEP_LOWER.has(p) || (!first && SMALL_WORDS.has(p)) ? p : p[0].toUpperCase() + p.slice(1));
export function titleCase(name) {
  let first = true;
  return String(name ?? '').split(' ').map((tok) => {
    const [, pre, word, post] = tok.match(/^([(\["“]*)(.*?)([)\]"”,:;.!?]*)$/s);
    if (pre) first = true;
    const out = pre + word.split(/([-/])/).map((x, i) => (i % 2 ? x : capPart(x, i === 0 && first))).join('') + post;
    first = post.endsWith(':');
    return out;
  }).join(' ');
}
const cleanProps = (a) => (Array.isArray(a) ? a.filter((p) => p && typeof p.n === 'string').map((p) => newProp({ ...p, n: titleCase(p.n) })) : []);

// ---------- Worn slots ----------
// Where gear is worn or held. 'both' means held in both hands (a two-handed weapon). Armor and shields
// count toward AC only while they're in a slot; slot and worn always change together.
export const SLOTS = [['head', 'Head'], ['headband', 'Headband'], ['eyes', 'Eyes'], ['neck', 'Neck'], ['shoulders', 'Shoulders'],
  ['armor', 'Armor'], ['body', 'Body'], ['chest', 'Chest'], ['belt', 'Belt'],
  ['wrists', 'Wrists'], ['hands', 'Hands'], ['ring1', 'Ring'], ['ring2', 'Ring'], ['feet', 'Feet'],
  ['right', 'Right hand'], ['left', 'Left hand']];
export const SLOT_NAMES = { ...Object.fromEntries(SLOTS), both: 'Both hands' };
export const HAND_SLOTS = ['right', 'left', 'both'];
const covers = (slot) => (slot === 'both' ? ['right', 'left'] : slot ? [slot] : []);
const isGearThing = (t) => 'qty' in t;
// Everything in each slot: { thing, kind: 'gear' | 'weapon' }.
export function slotContents(c) {
  const out = Object.fromEntries(SLOTS.map(([k]) => [k, []]));
  for (const g of c.gear || []) for (const k of covers(g.slot)) out[k]?.push({ thing: g, kind: 'gear' });
  for (const w of c.attacks || []) for (const k of covers(w.slot)) out[k]?.push({ thing: w, kind: 'weapon' });
  return out;
}
export function unequip(t) { t.slot = ''; if (isGearThing(t)) t.worn = false; }
// Put something in a slot. 'swap' takes off whatever is there; 'add' keeps it too (outside the usual
// one-item-per-slot rule). Returns the things taken off.
export function equip(c, t, slot, mode = 'swap') {
  const off = mode === 'swap' ? slotOccupants(c, slot, t) : [];
  off.forEach(unequip);
  t.slot = slot;
  if (isGearThing(t)) t.worn = true;
  return off;
}
// Who else is in the slot(s) something would go into.
export function slotOccupants(c, slot, except) {
  const cont = slotContents(c), out = [];
  for (const k of covers(slot)) for (const { thing } of cont[k]) if (thing !== except && !out.includes(thing)) out.push(thing);
  return out;
}
// Slots holding more than one thing, which the usual rules don't allow.
export const slotClashes = (c) => Object.entries(slotContents(c)).filter(([, l]) => l.length > 1).map(([k]) => k);
// ---------- Slot tags ----------
// Which slots an item is normally worn in. The two ring slots share 'ring'; 'held' is either hand.
export const TAGS = [['head', 'Head'], ['headband', 'Headband'], ['eyes', 'Eyes'], ['neck', 'Neck'], ['shoulders', 'Shoulders'],
  ['armor', 'Armor'], ['body', 'Body'], ['chest', 'Chest'], ['belt', 'Belt'], ['wrists', 'Wrists'], ['hands', 'Hands'],
  ['ring', 'Ring'], ['feet', 'Feet'], ['held', 'Held']];
export const TAG_NAMES = Object.fromEntries(TAGS);
export const slotTag = (slot) => (slot === 'ring1' || slot === 'ring2' ? 'ring' : HAND_SLOTS.includes(slot) ? 'held' : slot || '');
// Guesses from the item's name, checked in this order.
const NAME_GUESSES = [
  ['headband', /\bheadbands?\b/], ['head', /\b(hats?|helms?|helmets?|circlets?|crowns?|caps?|masks?|hoods?)\b/],
  ['eyes', /\b(goggles|lenses|lens|spectacles|monocle|eyes of)\b/], ['neck', /\b(amulets?|necklaces?|periapts?|medallions?|brooch|scarab|torcs?|pendants?|collars?)\b/],
  ['shoulders', /\b(cloaks?|capes?|mantles?|shawls?|wings of)\b/], ['body', /\b(robes?|vestments)\b/], ['chest', /\b(vests?|shirts?|tunics?)\b/],
  ['belt', /\b(belts?|girdles?|sashes|sash)\b/], ['wrists', /\b(bracers|bracelets?|armbands?|vambraces)\b/], ['hands', /\b(gloves?|gauntlets?)\b/],
  ['ring', /\brings?\b/], ['feet', /\b(boots|slippers|shoes|sandals)\b/],
  ['held', /\b(wands?|staff|staves|rods?|horns?|torch|torches|lanterns?|lute|drum|flute|harp|lyre|orb)\b/],
];
// Tags from an item's kind and name, plus the slot it's in now.
export function guessFits(g) {
  const out = new Set();
  if (g.kind === 'armor') out.add('armor');
  else if (g.kind === 'shield') out.add('held');
  else if (g.kind !== 'ammo') {
    const name = String(g.name || '').toLowerCase();
    for (const [tag, re] of NAME_GUESSES) if (re.test(name)) out.add(tag);
  }
  if (slotTag(g.slot)) out.add(slotTag(g.slot));
  return TAGS.map(([k]) => k).filter((k) => out.has(k));
}
// Is this normally worn in that slot? Weapons always fit a hand.
export function fitsSlot(t, slot) {
  if (!('qty' in t)) return HAND_SLOTS.includes(slot);
  return (t.fits || []).includes(slotTag(slot));
}
// Slots holding something not normally worn there.
export const slotMisfits = (c) => Object.entries(slotContents(c)).filter(([k, l]) => l.some(({ thing }) => !fitsSlot(thing, k))).map(([k]) => k);

// Where something goes when worn with one tap; two-handed weapons take both hands.
export const defaultSlot = (t) => (t.kind === 'armor' ? 'armor' : t.kind === 'shield' ? 'left'
  : t.kind === 'melee' || t.kind === 'ranged' ? (num(t.dmgMult) === 1.5 ? 'both' : 'right') : '');

const CAT_RANK = { '': 0, light: 1, medium: 2, heavy: 3 };
// Speed when slowed by medium/heavy armor or load: 30 -> 20, 20 -> 15, 40 -> 30...
export const slowedSpeed = (base) => base - 5 * Math.floor(base / 15);
const round1 = (n) => Math.round(n * 100) / 100;

// Armor, shields and load. strScore and sizeKey are the current (buffed) values; weights go by the character's own size.
export function gearStats(c, strScore, sizeKey) {
  const gear = c.gear || [], own = sizeOf(c.size).key;
  const worn = gear.filter((g) => g.worn && (g.kind === 'armor' || g.kind === 'shield'));
  const mods = [];
  let maxDex = null, maxDexBy = '', acp = 0, asf = 0, cat = '';
  for (const g of worn) {
    const A = armorNumbers(g);
    if (A.ac) mods.push({ target: 'ac', type: g.kind === 'shield' ? 'shield' : 'armor', value: A.ac, label: g.name || (g.kind === 'shield' ? 'Shield' : 'Armor') });
    if (A.maxDex !== '' && (maxDex === null || A.maxDex < maxDex)) { maxDex = A.maxDex; maxDexBy = g.name; }
    acp += A.acp;
    asf += A.asf;
    if (g.kind === 'armor' && CAT_RANK[A.cat] > CAT_RANK[cat]) cat = A.cat;
  }
  const items = gear.filter((g) => g.carried !== false).reduce((t, g) => t + num(g.qty) * sizedWeight(g, own), 0);
  const weapons = (c.attacks || []).filter((w) => w.carried !== false && !w.natural).reduce((t, w) => t + sizedWeight(w, own), 0);
  const coins = coinWeight(c.money);
  const weight = round1(items + weapons + coins);
  const cap = carrying(strScore, sizeKey, !!c.quadruped);
  const load = weight <= cap.light ? 'light' : weight <= cap.medium ? 'medium' : weight <= cap.heavy ? 'heavy' : 'over';
  const loadMaxDex = { light: null, medium: 3, heavy: 1, over: 0 }[load];
  const loadAcp = { light: 0, medium: 3, heavy: 6, over: 6 }[load];
  return { mods, worn, armorMaxDex: maxDex, maxDexBy, armorAcp: acp, asf, cat, weight, parts: { items: round1(items), weapons: round1(weapons), coins },
    cap, load, loadMaxDex, loadAcp, slowed: cat === 'medium' || cat === 'heavy' || load !== 'light',
    run: cat === 'heavy' || load === 'heavy' || load === 'over' ? 3 : 4 };
}

// Bonuses from magic items: they count while the item is worn or held in a slot,
// or, for items with no slot (an ioun stone, say), while it's switched on.
export const itemActive = (g) => !!g.slot || (!(g.fits || []).length && !!g.on);
export function itemMods(c) {
  const out = [];
  for (const g of c.gear || []) {
    if (!itemActive(g)) continue;
    for (const e of g.effects || []) if (num(e.value) && e.target) out.push({ target: e.target, type: e.type || 'untyped', value: num(e.value), label: g.name || 'Item' });
    for (const p of g.props || []) for (const e of p.fx || []) out.push({ target: e.target, type: e.type || 'untyped', value: num(e.value), label: `${g.name || 'Item'} (${p.n.toLowerCase()})` });
  }
  return out;
}

// ---------- Money ----------
export const COINS = { pp: 1000, gp: 100, sp: 10, cp: 1 }; // value in copper
const COIN_KEYS = ['pp', 'gp', 'sp', 'cp'];
export const coinTotalCp = (m = {}) => COIN_KEYS.reduce((t, k) => t + num(m[k]) * COINS[k], 0);
export const worthGp = (m) => coinTotalCp(m) / 100;
export const coinWeight = (m = {}) => round1(COIN_KEYS.reduce((t, k) => t + num(m[k]), 0) / 50); // 50 coins to the pound
// Pay `amount` of `coin`, using that coin first, then smaller ones, then breaking bigger ones; change comes
// back in the biggest coins that fit. Returns the new purse, or null if you can't afford it.
export function spendCoins(money, coin, amount) {
  const m = Object.fromEntries(COIN_KEYS.map((k) => [k, Math.max(0, Math.floor(num((money || {})[k])))]));
  let left = Math.round(num(amount) * COINS[coin]);
  if (left <= 0) return m;
  if (coinTotalCp(m) < left) return null;
  const order = [coin, ...['cp', 'sp', 'gp', 'pp'].filter((k) => k !== coin)];
  for (const k of order) {
    if (left <= 0) break;
    const take = Math.min(m[k], Math.ceil(left / COINS[k]));
    m[k] -= take; left -= take * COINS[k];
  }
  let change = -left;
  for (const k of COIN_KEYS) { const n = Math.floor(change / COINS[k]); m[k] += n; change -= n * COINS[k]; }
  return m;
}
export function gainCoins(money, coin, amount) {
  const m = { pp: 0, gp: 0, sp: 0, cp: 0, ...(money || {}) };
  m[coin] = num(m[coin]) + Math.max(0, Math.floor(num(amount)));
  return m;
}

// ---------- Spellcasting ----------
// Defaults per casting class: key ability and whether spells are prepared or cast on the fly.
// Casting ability and style for each class that casts (from the list); alchemists and investigators prepare extracts,
// arcanists prepare a list each day and cast from it with slots, like a spontaneous caster.
export const CASTER_DEFAULTS = { ...Object.fromEntries(CLASS_LIST.filter((e) => e.cast?.ab).map((e) => [e.k, [e.cast.ab, e.cast.style]])),
  alchemist: ['int', 'prepared'], investigator: ['int', 'prepared'], arcanist: ['int', 'spontaneous'] };
export const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
// Extra spells per day from a high casting ability (none for level 0).
export const bonusSpells = (abilityMod, level) => (level > 0 && abilityMod >= level ? Math.floor((abilityMod - level) / 4) + 1 : 0);
const pad10 = (a, fill) => SPELL_LEVELS.map((i) => (Array.isArray(a) && a[i] !== undefined ? a[i] : fill));

export function newCaster(c, classId = '') {
  const cl = (c?.classes || []).find((x) => x.id === classId);
  const [ability, style] = CASTER_DEFAULTS[cl?.preset] || ['int', 'prepared'];
  return { id: uid(), name: cl ? cl.name : 'Spells', classId: cl ? cl.id : '', ability, style, cl: '',
    perDay: pad10([], ''), used: pad10([], 0), spells: [] };
}
export const newSpell = (level = 1, name = '') => ({ id: uid(), level, name, prepared: 1, cast: 0, notes: '' });

// ---------- Spell details ----------
// A spell added from the list (data/spells.js) keeps its details in d, so the sheet doesn't need the list:
// { sch school, ct casting time, comp components, rng range, area area/target/effect, dur duration, sv save, sr, s summary, u page }.
const SPELL_D = ['sch', 'ct', 'comp', 'rng', 'area', 'dur', 'sv', 'sr', 's', 'u'];
export function spellDetails(e) {
  const d = {};
  for (const k of SPELL_D) if (e[k]) d[k] = String(e[k]);
  return d;
}
// The spell list a caster uses: its class (preset or a typed name like "Skald"), when the list has that class.
export function spellClass(k, c, known = []) {
  const cls = (c.classes || []).find((x) => x.id === k.classId);
  for (const n of [cls?.preset, cls?.name, k.name]) {
    const key = String(n || '').toLowerCase().trim();
    if (key && known.includes(key)) return key;
  }
  return '';
}
// A spell from the list at the level the caster's class gets it (or its lowest level).
export function spellFromEntry(e, classKey = '') {
  const lv = e.lv || {};
  const level = classKey && lv[classKey] !== undefined ? lv[classKey] : Math.min(...Object.values(lv), 9);
  return { ...newSpell(Number.isFinite(level) ? level : 1, e.n), d: spellDetails(e) };
}
// Close, medium and long ranges in feet at this caster level.
export function spellRange(rng, cl) {
  const r = String(rng || ''), n = Math.max(1, num(cl));
  if (/^close\b/i.test(r)) return `${25 + 5 * Math.floor(n / 2)} ft (close)`;
  if (/^medium\b/i.test(r)) return `${100 + 10 * n} ft (medium)`;
  if (/^long\b/i.test(r)) return `${400 + 40 * n} ft (long)`;
  return r;
}
// "1 min./level" at caster level 6 -> "6 minutes"; "10 min./level (D)" -> "60 minutes (D)". Anything else as written.
const UNITS = { round: ['round', 'rounds'], rounds: ['round', 'rounds'], 'min.': ['minute', 'minutes'], minute: ['minute', 'minutes'], minutes: ['minute', 'minutes'],
  hour: ['hour', 'hours'], hours: ['hour', 'hours'], day: ['day', 'days'], days: ['day', 'days'], 'ft.': ['ft', 'ft'] };
export function spellDuration(dur, cl) {
  const d = String(dur || ''), n = Math.max(1, num(cl));
  const m = d.match(/^(\d+) (rounds?|min\.|minutes?|hours?|days?)\/(\d+ )?levels?(.*)$/i);
  if (!m) return d;
  const per = m[3] ? num(m[3]) : 1, total = num(m[1]) * Math.floor(n / per), u = UNITS[m[2].toLowerCase()];
  return `${total} ${total === 1 ? u[0] : u[1]}${m[4]}`.trim();
}
// Does the spell allow a save (so its DC matters)?
export const spellHasSave = (sv) => !!sv && !/^\s*(none|no)\b/i.test(sv);

// A class's spells per day (or spells known) at spell level L from its level table; null when it has none there.
function classTable(cls, key, L, c) {
  const e = CLASSES[cls?.preset]?.list, lvl = Math.min(20, c ? spellLevelOf(c, cls) : num(cls?.level));
  if (!e?.[key] || lvl < 1) return null;
  const v = e[key][lvl - 1]?.[L - (e[key + 'From'] ?? 1)];
  if (v === '' || v == null) return null;
  return key === 'spd' ? Math.max(0, num(v) + archSpd(cls)) : num(v);
}
export const tableSpells = (cls, L, c) => classTable(cls, 'spd', L, c);
export const tableKnown = (cls, L, c) => classTable(cls, 'known', L, c);
// ---------- Metamagic (0.81) ----------
// How many levels higher a slot each metamagic feat uses. Heighten Spell is its own: you pick the level, and that is
// the spell's real level (its DC goes up). Fleeting and Merciful cost nothing; Reach Spell is +1 per range step (one counted).
export const METAMAGIC = { Aquatic: 1, Bouncing: 1, Burning: 2, Concussive: 2, Conditional: 1, Contingent: 2, Dazing: 3, Disruptive: 1, Echoing: 3, Ectoplasmic: 1,
  Elemental: 1, Empower: 2, Enlarge: 1, Extend: 1, Flaring: 1, Fleeting: 0, Focused: 1, Heighten: 0, Intensified: 1, Lingering: 1,
  Maximize: 3, Merciful: 0, Persistent: 2, Piercing: 1, Quicken: 4, Reach: 1, Rime: 1, Selective: 1, Sickening: 2, Silent: 1, Still: 1,
  Studied: 2, Stylized: 1, Tenacious: 1, Thanatopic: 2, Threnodic: 2, Thundering: 2, Toppling: 1, Verdant: 2, Widen: 3 };
const mmKey = (n) => String(n || '').replace(/\s+spell$/i, '').trim().replace(/^\w/, (x) => x.toUpperCase());
export const isMetamagic = (n) => mmKey(n) in METAMAGIC;
export const mmAdj = (n) => METAMAGIC[mmKey(n)] ?? 0;
// "Empower Spell" → "Empowered" (Fireball becomes Empowered Fireball); adjectives like Silent stay as they are.
export const mmWord = (n) => { const w = mmKey(n); return /^(Empower|Enlarge|Extend|Heighten|Maximize|Quicken|Widen)$/.test(w) ? w + (w.endsWith('e') ? 'd' : 'ed') : w; };
export const metamagicFeats = (c) => [...new Set((c.feats || []).map((f) => f.name).filter(isMetamagic))];
// Magical Lineage: metamagic on the spell it names costs a level less.
export const lineageSpell = (c) => String((c.traits || []).find((t) => /^magical lineage$/i.test(t.n || t.name || ''))?.pick || '').trim().toLowerCase();
// A spell with metamagic on it: its own level, its real level (Heighten raises it) and the slot it uses.
// Feats the character no longer has stop counting.
export function spellSlot(c, sp) {
  const own = num(sp.level), mm = (sp.mm || []).filter((n) => hasFeat(c, n));
  const hi = mm.some((n) => mmKey(n) === 'Heighten');
  const real = hi ? Math.min(9, Math.max(own + 1, num(sp.heighten) || own + 1)) : own;
  let adj = mm.reduce((t, n) => t + mmAdj(n), 0);
  const lineage = adj > 0 && !!sp.name && lineageSpell(c) === String(sp.name).trim().toLowerCase();
  if (lineage) adj -= 1;
  return { own, real, slot: real + adj, mm, lineage, quick: mm.some((n) => mmKey(n) === 'Quicken') };
}
// Everything the spell list needs for one caster: caster level, DCs and slots per spell level.
// Spells per day come from the class table unless the player typed a number for that level.
export function casterStats(k, c, D) {
  const cls = (c.classes || []).find((x) => x.id === k.classId);
  const own = cls ? spellLevelOf(c, cls) : 0;
  const cl = k.cl !== '' && k.cl != null ? num(k.cl) : cls ? Math.max(own, Math.min(own + traitCasterBonus(c, cls), D.level)) : D.level;
  const ab = D.abilities[k.ability] || D.abilities.int;
  const levels = SPELL_LEVELS.map((L) => {
    const typed = k.perDay[L] !== '' && k.perDay[L] != null, table = tableSpells(cls, L, c);
    const has = typed || table !== null;
    // Prepared spells with metamagic sit with the slot they use (0.81); a spontaneous caster's known spells stay at their own level.
    const spells = (k.spells || []).filter((sp) => (k.style === 'prepared' ? spellSlot(c, sp).slot : num(sp.level)) === L);
    const bonus = has ? bonusSpells(ab.mod, L) : 0;
    const base = typed ? num(k.perDay[L]) : table ?? 0;
    const perDay = has ? base + bonus : 0;
    const prepared = spells.reduce((t, sp) => t + num(sp.prepared), 0);
    const used = L === 0 ? 0 : k.style === 'prepared' ? spells.reduce((t, sp) => t + Math.min(num(sp.cast), num(sp.prepared)), 0) : Math.min(perDay, num(k.used[L]));
    const left = k.style === 'prepared' ? Math.max(0, prepared - used) : Math.max(0, perDay - used);
    return { level: L, has, base, fromTable: !typed && table !== null, table, known: tableKnown(cls, L, c), bonus, perDay, used, left, prepared, overPrepared: k.style === 'prepared' && L > 0 && prepared > perDay,
      dc: 10 + L + ab.mod, tooLow: ab.score < 10 + L, spells };
  });
  return { cl, abilityMod: ab.mod, concentration: cl + ab.mod + (D.conc?.total || 0), levels };
}

// ---------- Daily uses ----------
// Max = base + ability modifier (permanent score, not buffs) + floor(level × per level).
export const TRACKER_PRESETS = {
  rage: { name: 'Rage (rounds)', base: 2, ability: 'con', perLevel: 2, cls: 'barbarian', note: 'Raising Con while raging doesn’t add rounds.' },
  performance: { name: 'Bardic performance (rounds)', base: 2, ability: 'cha', perLevel: 2, cls: 'bard' },
  channel: { name: 'Channel energy', base: 3, ability: 'cha', perLevel: 0, cls: 'cleric' },
  layOnHands: { name: 'Lay on hands', base: 0, ability: 'cha', perLevel: 0.5, cls: 'paladin' },
  smite: { name: 'Smite evil', base: 1, ability: '', perLevel: 0, cls: 'paladin', note: 'Add 1 more at 4th level and every 3 levels after.' },
  ki: { name: 'Ki pool', base: 0, ability: 'wis', perLevel: 0.5, cls: 'monk' },
  stunning: { name: 'Stunning Fist', base: 0, ability: '', perLevel: 1, cls: 'monk', note: 'Non-monks: 1 per 4 character levels; set "per level" to 0.25.' },
  grit: { name: 'Grit', base: 0, ability: 'wis', perLevel: 0, cls: 'gunslinger', reset: 'day' },
  bombs: { name: 'Bombs', base: 0, ability: 'int', perLevel: 1, cls: 'alchemist' },
  wand: { name: 'Wand charges', base: 50, ability: '', perLevel: 0, cls: '', reset: 'never' },
};
export function newTracker(c, key = '') {
  const p = TRACKER_PRESETS[key] || { name: 'New counter', base: 3, ability: '', perLevel: 0, cls: '' };
  const cls = p.cls ? (c?.classes || []).find((x) => baseClass(x.preset) === p.cls) : null;
  return { id: uid(), key: TRACKER_PRESETS[key] ? key : '', name: p.name, base: p.base, ability: p.ability, perLevel: p.perLevel, classId: cls ? cls.id : '',
    used: 0, reset: p.reset || 'day', notes: p.note || '' };
}
// ---------- Combat rounds ----------
// A buff's duration: { perLevel } or { fixed } rounds, from its preset or the "lasts" field; null if untimed.
export function buffDuration(b) {
  const p = PRESETS[b.preset];
  if (p?.dur) return p.dur;
  return num(b.durRounds) > 0 ? { fixed: num(b.durRounds) } : null;
}
export const durationRounds = (dur, cl) => (dur.fixed ? dur.fixed : dur.perLevel * Math.max(1, num(cl)));
// Plain words for a duration.
export function durationText(dur) {
  const unit = (n) => (n % 600 === 0 ? `${n / 600} hour` : n % 10 === 0 ? `${n / 10} minute` : `${n} round`);
  const plural = (s) => s.replace(/^(\d+) (\w+)$/, (m, n, u) => `${n} ${u}${n === '1' ? '' : 's'}`);
  return dur.fixed ? plural(unit(dur.fixed)) : `${plural(unit(dur.perLevel))} per caster level`;
}
export const trackerLeft = (t, c) => Math.max(0, trackerMax(t, c) - num(t.used));
export const isOneRound = (b) => !!PRESETS[b.preset]?.oneRound;
// The daily-use counter a preset spends from, if the character has one.
export function presetTracker(c, key) {
  const want = PRESETS[key]?.tracker && TRACKER_PRESETS[PRESETS[key].tracker]?.name;
  return want ? (c.trackers || []).find((t) => t.name === want) || null : null;
}
export function startCombat(c) { c.combat = { on: true, round: 1, used: {} }; }
// Move to the next round: timers count down, songs and rage spend their counter, one-round options end.
// Returns what changed, in words.
export function nextRound(c) {
  const out = [];
  c.combat = { on: true, round: num(c.combat?.round) + 1, used: {} };
  for (const b of c.buffs || []) {
    if (!b.active) continue;
    const name = b.name || 'Effect';
    if (isOneRound(b)) { b.active = false; b.rounds = ''; out.push(`${name} ended`); continue; }
    const t = b.trackerId && (c.trackers || []).find((x) => x.id === b.trackerId);
    if (t) {
      if (trackerLeft(t, c) > 0) t.used = num(t.used) + 1;
      else { b.active = false; b.rounds = ''; out.push(`${name} ended: no ${t.name} left`); continue; }
    }
    if (b.rounds !== '' && b.rounds != null) {
      b.rounds = num(b.rounds) - 1;
      if (b.rounds <= 0) { b.active = false; b.rounds = ''; out.push(`${name} ran out`); }
    }
  }
  const conds = c.conditions || (c.conditions = {});
  for (const [k, n] of Object.entries(c.condRounds || {})) {
    if (!conds[k]) { delete c.condRounds[k]; continue; }
    if (num(n) - 1 <= 0) { delete conds[k]; delete c.condRounds[k]; out.push(`no longer ${CONDITIONS[k]?.name.toLowerCase() || k}`); }
    else c.condRounds[k] = num(n) - 1;
  }
  return out;
}
// Is anything counting rounds right now?
export function timedEffects(c) {
  return [...(c.buffs || []).filter((b) => b.active && ((b.rounds !== '' && b.rounds != null) || b.trackerId || isOneRound(b))),
    ...Object.keys(c.condRounds || {}).filter((k) => (c.conditions || {})[k])];
}
// End the fight. keep = leave timed effects on (paused) for the next fight.
export function endCombat(c, keep) {
  const out = [];
  if (!keep) {
    for (const b of c.buffs || []) {
      if (b.active && ((b.rounds !== '' && b.rounds != null) || b.trackerId || isOneRound(b))) { b.active = false; out.push(b.name || 'Effect'); }
      if (!b.active) b.rounds = '';
    }
    for (const k of Object.keys(c.condRounds || {})) { if ((c.conditions || {})[k]) { delete c.conditions[k]; out.push(CONDITIONS[k]?.name || k); } }
    c.condRounds = {};
  }
  c.combat = { on: false, round: 0, used: {} };
  return out;
}

// ---------- Actions ----------
export const ACTION_TYPES = { standard: 'Standard', move: 'Move', full: 'Full-round', swift: 'Swift or immediate', free: 'Free' };
// A player's own action. shows: "" | "cmb" | "skill:<key>" | "attack:<id>".
export function newAction(fields = {}) {
  return { id: uid(), name: '', type: 'standard', note: '', buffId: '', trackerId: '', shows: '', ...fields };
}
// Can this kind of action still be taken this round? Outside a fight, always.
export function canAct(c, type) {
  if (!c.combat?.on) return true;
  const u = c.combat.used || {};
  if (type === 'standard') return !u.standard;
  if (type === 'move') return !u.move || !u.standard;          // a standard action can be traded for a second move
  if (type === 'full') return !u.standard && !u.move;
  if (type === 'swift') return !u.swift;
  return true;
}
// Actions show in this order on the Actions tab: the one that takes the whole turn first.
export const ACTION_ORDER = ['full', 'standard', 'move', 'swift', 'free'];
// Mark an action as taken. Returns a note when a standard action was traded for a move.
// took { key, name, undo } records which action it was (free actions aren't kept), so the Actions tab can show it and undo it.
export function spendAction(c, type, took) {
  if (!c.combat?.on) return '';
  const u = c.combat.used || (c.combat.used = {});
  let note = '';
  if (type === 'standard') u.standard = true;
  else if (type === 'move') { if (u.move) { u.standard = true; note = 'traded your standard action for a second move'; } else u.move = true; }
  else if (type === 'full') { u.standard = true; u.move = true; }
  else if (type === 'swift') u.swift = true;
  if (took && (type !== 'free' || took.key === 'step')) (c.combat.took ||= []).push({ id: uid(), key: took.key || '', name: took.name || 'Action', type, undo: took.undo || null });
  return note;
}
// The 5-foot step and real movement rule each other out for the round (you can still use a move action that doesn't move you).
export const MOVEMENT_KEYS = ['move', 'run', 'charge', 'withdraw'];
// Why an action can't be taken this round apart from its action type, or '' if it can.
export function actionBlock(c, key) {
  if (!c.combat?.on) return '';
  const took = (c.combat.took || []).map((x) => x.key);
  if (key === 'step') return took.includes('step') ? 'already taken this round' : took.some((k) => MOVEMENT_KEYS.includes(k)) ? 'not after moving this round' : '';
  if (MOVEMENT_KEYS.includes(key) && took.includes('step')) return 'not after a 5-foot step';
  return '';
}
// What an action can change, copied, so its own changes can be undone later.
export const actionState = (c) => JSON.parse(JSON.stringify({ trackers: c.trackers || [], buffs: c.buffs || [], casters: c.casters || [],
  attacks: c.attacks || [], conditions: c.conditions || {}, condRounds: c.condRounds || {} }));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byId = (l) => Array.isArray(l) && l.every((x) => x && typeof x === 'object' && 'id' in x);
// The parts that changed since actionState(): { was, now }, keeping only the list entries that changed.
export function actionChanges(before, c) {
  const after = actionState(c), out = { was: {}, now: {} };
  for (const k of Object.keys(after)) {
    const w = before[k], n = after[k];
    if (same(w, n)) continue;
    if (byId(w) && byId(n)) {
      out.was[k] = w.filter((x) => !same(x, n.find((y) => y.id === x.id)));
      out.now[k] = n.filter((y) => !same(y, w.find((x) => x.id === y.id)));
    } else { out.was[k] = w; out.now[k] = n; }
  }
  return out;
}
// Undo the change was → now on cur, leaving alone whatever has changed since: a counter goes back by the action's own step,
// a timer or switch goes back only if nothing else touched it, and a list entry the action added goes away.
function revert(cur, was, now) {
  if (same(cur, now)) return was;
  if (typeof cur === 'number' && typeof now === 'number') {
    if ((typeof was === 'number' || was === undefined) && cur >= now) return Math.max(0, cur - (now - num(was)));
    return was;
  }
  if (byId(cur) && byId(now) && (was === undefined || byId(was))) {
    const w = was || [];
    const out = cur.filter((x) => !(now.some((y) => y.id === x.id) && !w.some((z) => z.id === x.id)))
      .map((x) => { const a = w.find((z) => z.id === x.id), b = now.find((z) => z.id === x.id); return a && b ? revert(x, a, b) : x; });
    for (const a of w) if (!now.some((z) => z.id === a.id) && !out.some((x) => x.id === a.id)) out.push(a);
    return out;
  }
  if (cur && now && typeof cur === 'object' && typeof now === 'object' && !Array.isArray(cur)) {
    const w = was && typeof was === 'object' ? was : {}, out = { ...cur };
    for (const k of new Set([...Object.keys(w), ...Object.keys(now)])) {
      if (same(w[k], now[k])) continue;
      const v = revert(cur[k], w[k], now[k]);
      if (v === undefined) delete out[k]; else out[k] = v;
    }
    return out;
  }
  return cur;
}
// Take back one action from this round: what it changed goes back, and the round's used actions are worked out again.
export function undoTaken(c, id) {
  const list = c.combat?.took || [], e = list.find((x) => x.id === id);
  if (!e) return null;
  for (const k of Object.keys(e.undo?.now || {})) c[k] = revert(c[k], e.undo.was[k], e.undo.now[k]);
  c.combat.used = {};
  delete c.combat.took;
  for (const x of list) if (x !== e) { spendAction(c, x.type); (c.combat.took ||= []).push(x); }
  return e;
}
export function newAttack(fields = {}) {
  return { id: uid(), name: '', kind: 'melee', ability: 'str', enh: 0, mw: false, proficient: true, misc: 0,
    dice: '1d8', dmgAbility: 'str', dmgMult: 1, dmgMisc: 0, crit: '20/×2', notes: '', weight: '', ammoId: '', slot: '', props: [], material: '', ...fields };
}
// Something grabbed in a pinch: −4 to hit (not proficient), damage like a similar weapon.
export const improvisedWeapon = () => newAttack({ name: 'Improvised weapon', dice: '1d4', proficient: false,
  notes: 'Not proficient (−4). The GM may set damage like a similar real weapon.' });
// ---------- Weapon list ----------
// What the character is proficient with: worked out from the classes, unless the player set it by hand.
// Deities (0.70): the core gods, found by the name typed on the Build tab ("Sarenrae" or "Sarenrae, the Dawnflower").
export const DEITIES = DEITY_LIST;
export function deityOf(c) {
  const t = String(c?.deity || '').trim().toLowerCase();
  if (!t) return null;
  return DEITY_LIST.find((g) => { const n = g.n.toLowerCase(); return t === n || t.startsWith(n + ',') || t.startsWith(n + ' '); }) || null;
}
// "Mace" means either mace.
export const deityWeapon = (c) => { const g = deityOf(c); return !g ? '' : g.fw === 'mace' ? 'light mace, heavy mace' : g.fw; };
// The classes that serve a deity: their alignment must be within one step of it, and their domains or blessings are its.
export const DEITY_CLASSES = ['cleric', 'inquisitor', 'warpriest'];
export const deityClasses = (c) => (c.classes || []).filter((x) => num(x.level) > 0 && DEITY_CLASSES.includes(x.preset));
// [law–chaos, good–evil] as 1, 0, −1; null for anything else.
// The nine alignments, stored by their short form (0.89.1: Build picks from a list instead of free text).
export const ALIGNMENTS = [['LG', 'Lawful good'], ['NG', 'Neutral good'], ['CG', 'Chaotic good'], ['LN', 'Lawful neutral'], ['N', 'Neutral'],
  ['CN', 'Chaotic neutral'], ['LE', 'Lawful evil'], ['NE', 'Neutral evil'], ['CE', 'Chaotic evil']];
// Typed alignments ('Neutral Good', 'ng', 'True Neutral') become their short form; anything else is kept as typed.
export function alignKey(a) {
  const ax = alignAxes(a);
  if (!ax) return String(a || '').trim();
  return ax[0] === 0 && ax[1] === 0 ? 'N' : 'LNC'[1 - ax[0]] + 'GNE'[1 - ax[1]];
}
export function alignAxes(a) {
  const s = String(a || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (!s) return null;
  if (/^(n|tn|nn|neutral|true neutral)$/.test(s)) return [0, 0];
  const m = s.match(/^([lnc])([gne])$/);
  if (m) return [{ l: 1, n: 0, c: -1 }[m[1]], { g: 1, n: 0, e: -1 }[m[2]]];
  const w = s.split(' '), x = { lawful: 1, neutral: 0, chaotic: -1 }[w[0]], y = { good: 1, neutral: 0, evil: -1 }[w[1]];
  return w.length === 2 && x !== undefined && y !== undefined ? [x, y] : null;
}
export function deityFlags(c) {
  const g = deityOf(c), me = alignAxes(c.alignment), god = g && alignAxes(g.al), cl = deityClasses(c)[0];
  if (!cl || !me || !god || Math.abs(me[0] - god[0]) + Math.abs(me[1] - god[1]) <= 1) return [];
  return [`A ${(CLASSES[cl.preset]?.name || cl.preset).toLowerCase()} must be within one step of their deity’s alignment (${g.n}: ${g.al}); yours is ${String(c.alignment).trim()}`];
}
export function weaponProfs(c) {
  const w = c.weaponProf || {};
  if (w.auto === false) return { groups: w.groups || [], names: w.names || '', known: true };
  const groups = new Set(), names = [];
  let known = true;
  for (const cl of (c.classes || []).filter((x) => num(x.level) > 0)) {
    const p = CLASSES[cl.preset]?.weapons;
    if (!p) { known = false; continue; }
    const wp = archBits(cl, 'wp');
    (wp.length ? wp[wp.length - 1] : p.groups).forEach((g) => groups.add(g));
    const lost = new Set(archBits(cl, 'unprof').flat().map(weaponKey));
    if (p.names && !wp.length) names.push(p.names.split(',').filter((x) => !lost.has(weaponKey(x))).join(','));
    for (const x of archBits(cl, 'prof')) names.push(x.join(', '));
  }
  for (const t of [...raceTraits(c), ...(c.traits || [])]) if (t.prof.length) names.push(t.prof.join(', '));
  const fw = deityWeapon(c);
  return { groups: [...groups], names: names.join(', ').replace(/your deity’s favored weapon/g, fw || 'your deity’s favored weapon'), known };
}
// "Crossbow, light" and "light crossbow" are the same weapon.
const weaponKey = (n) => String(n).toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').sort().join(' ');
export function isProficient(c, e) {
  // Special weapons are race gear: claw blades for catfolk, tail attachments for kobolds with Tail Terror.
  if (e.p === 'special') return /^kobold tail/i.test(e.n) ? raceName(c) === 'kobold' && hasFeat(c, 'Tail Terror') : /claw blades/i.test(e.n) ? raceName(c) === 'catfolk' : false;
  const P = weaponProfs(c);
  if (P.groups.includes(e.p)) return true;
  return P.names.split(',').some((x) => x.trim() && weaponKey(x) === weaponKey(e.n));
}
const PROJECTILE = /bow|crossbow|blowgun|pistol|musket|rifle|blunderbuss|shotgun|harpoon|lasso|net/i;
// A list entry turned into an attack line. size: the character's size key (S uses small damage).
export function attackFromEntry(e, size = 'M', c = null) {
  const ranged = e.c === 'ranged' || e.p === 'firearm';
  const dmgAbility = !ranged ? 'str' : /sling/i.test(e.n) ? 'str' : PROJECTILE.test(e.n) ? 'none' : 'str';
  const crit = !e.crit ? '20/×2' : e.crit.includes('/') ? e.crit : '20/' + e.crit;
  const wt = /^\d+\/\d+$/.test(e.wt || '') ? e.wt.split('/').reduce((a, b) => a / b) : parseFloat(e.wt) || '';
  const [d1, d2] = String((size === 'S' || size === 'T' ? e.dS : e.dM) || e.dM || '').split('/');
  const notes = [e.range ? `Range ${e.range} ft` : '', e.type, d2 ? `Double weapon: other end ${d2}` : '', e.sp,
    /composite/i.test(e.n) ? 'Composite: add your Str bonus up to its rating with Damage other' : ''].filter(Boolean).join(' · ');
  return newAttack({ name: e.n, base: e.n, kind: ranged ? 'ranged' : 'melee', ability: ranged ? 'dex' : 'str',
    dice: /^\d+d\d+/.test(d1) ? d1 : '', dmgAbility, dmgMult: e.c === 'two' ? 1.5 : 1,
    crit, weight: wt, notes: [e.s, notes].filter(Boolean).join(' · '), proficient: c ? isProficient(c, e) : true,
    enh: num(e.enh), mw: !!e.mw, props: (e.props || []).map(newProp), material: MATERIALS[e.mat] ? e.mat : '', ...(e.base ? { base: e.base } : {}), ...(e.art ? { art: { g: e.art, kill: e.kill || '' } } : {}) });
}

export const heldWeapons = (c) => (c.attacks || []).filter((w) => HAND_SLOTS.includes(w.slot));
const signedStr = (n) => (n >= 0 ? '+' : '') + n;
// The actions every character has, worked out from the sheet. Each has a stable key so it can be hidden.
// do: what tapping it does — attack, buff (a preset to switch on), cast, tracker, draw, cond (switch a condition), none.
// How many times a natural attack row strikes in a full attack ("Claw ×4"), and the rows a full attack uses (0.61):
// every natural attack, each as often as it has, but not one that only works against a grappled foe (rake).
export const naturalCount = (w) => Math.max(1, num(w.count) || num(/×\s*(\d+)\s*$/.exec(w.name || '')?.[1]) || 1);
export const naturalFull = (c) => (c.attacks || []).filter((w) => w.natural && !w.grappleOnly && !/only against a foe it grapples/.test(w.notes || ''));
// Weapons and natural attacks in one full attack (0.62): the natural ones all count as secondary (−5, or −2 with Multiattack,
// and half Strength on damage), and a claw or slam needs a hand that isn't holding a weapon.
const HAND_NATURAL = /^(claws?|slams?)\b/i;
// Hands holding something (0.63): a weapon, a shield (not a buckler, strapped to the forearm), a torch or wand.
export function busyHands(c) {
  const S = slotContents(c);
  return ['right', 'left'].filter((k) => (S[k] || []).some(({ thing }) => !thing.natural && !/\bbuckler\b/i.test(thing.name || ''))).length;
}
// The natural attacks a full attack can make, each with how many strikes: a claw or slam only from a free hand.
// A creature with more arms (an eidolon's extra limbs) has as many hands as it has claws and slams.
export function naturalStrikes(c) {
  const arms = Math.max(2, naturalFull(c).filter((w) => HAND_NATURAL.test(w.name || '')).reduce((t, w) => t + naturalCount(w), 0));
  let free = Math.max(0, arms - busyHands(c));
  const out = [];
  for (const w of naturalFull(c)) {
    let n = naturalCount(w);
    if (HAND_NATURAL.test(w.name || '')) { n = Math.min(n, free); free -= n; }
    if (n > 0) out.push({ w, n });
  }
  return out;
}
export const mixedNatural = (c) => (heldWeapons(c).some((w) => !w.natural) ? naturalStrikes(c) : []);
// Two-weapon fighting (0.66): a melee weapon in each hand. −6 main hand and −10 off hand; a light off-hand weapon makes it
// −4/−8; the Two-Weapon Fighting feat takes off 2 and 6 more (−2/−2 with a light one). The off hand gets one attack, one more
// at −5 with Improved and another at −10 with Greater, and adds half Strength to damage (all of it with Double Slice).
const LIGHT_WEAPONS = new Set(WEAPON_LIST.filter((e) => e.c === 'light').map((e) => weaponKey(e.n)));
export const isLightWeapon = (w) => !!w && (w.light === true || LIGHT_WEAPONS.has(weaponKey(w.base || w.name || '')) || /\b(unarmed strike|light shield)\b/i.test(w.name || ''));
// A double weapon's other end (0.67), from the weapon list: its dice ("1d8/1d6") and crit ("×3/×4").
export function doubleEnd(w) {
  const e = WEAPON_LIST.find((x) => weaponKey(x.n) === weaponKey(w?.base || w?.name || ''));
  if (!e || !/\bdouble\b/i.test(e.sp || '') || !String(e.dM || '').includes('/')) return null;
  const [s1, s2] = String(e.dS || '').split('/'), [m1, m2] = String(e.dM).split('/');
  const small = w.dice && w.dice === s1 && w.dice !== m1;
  const cr = String(e.crit || '×2'), two = /^(.*?)×(\d)\/×(\d)$/.exec(cr);
  const crit = two ? `${two[1] ? two[1].replace(/\/$/, '') + '/' : '20/'}×${two[3]}` : cr.includes('/') ? cr : '20/' + cr;
  return { dice: (small ? s2 : m2) || m2, crit };
}
export function twoWeapons(c) {
  // A weapon in each hand: both melee, or both thrown (daggers, spears; not a bow or crossbow).
  const usable = (w) => w && !w.natural && !/\bbuckler\b/i.test(w.name || '') && (w.kind !== 'ranged' || !PROJECTILE.test(w.base || w.name || ''));
  let main = (c.attacks || []).find((w) => w.slot === 'right' && usable(w)), off = (c.attacks || []).find((w) => w.slot === 'left' && usable(w));
  if (main && off && (main.kind === 'ranged') !== (off.kind === 'ranged')) main = off = null;
  let light = off ? isLightWeapon(off) : false;
  // Or a double weapon in both hands, fighting with both ends: the other end counts as a light weapon.
  if (!main || !off) {
    const d = (c.attacks || []).find((w) => w.slot === 'both' && !w.natural && w.kind !== 'ranged' && doubleEnd(w));
    if (!d) return null;
    const end = doubleEnd(d);
    main = d; off = { ...d, id: d.id + '|off', name: `${d.name || 'Weapon'} (other end)`, dice: end.dice, crit: end.crit, slot: 'left', double: true }; light = true;
  }
  const feat = hasFeat(c, 'Two-Weapon Fighting');
  return { main, off, light, feat, pen: [-6 + (feat ? 2 : 0) + (light ? 2 : 0), -10 + (feat ? 6 : 0) + (light ? 2 : 0)],
    offCount: 1 + (hasFeat(c, 'Improved Two-Weapon Fighting') ? 1 : 0) + (hasFeat(c, 'Greater Two-Weapon Fighting') ? 1 : 0),
    doubleSlice: hasFeat(c, 'Double Slice') };
}
export function asTwoWeapon(c) {
  const T = twoWeapons(c);
  if (!T) return c;
  const offW = (w) => ({ ...w, twf: T.pen[1], offHand: T.offCount, dmgMult: T.doubleSlice ? 1 : 0.5 });
  const list = (c.attacks || []).map((w) => (w.id === T.main.id ? { ...w, twf: T.pen[0], ...(T.off.double ? { dmgMult: 1 } : {}) } : w.id === T.off.id ? offW(w) : w));
  return { ...c, attacks: T.off.double ? [...list, offW(T.off)] : list };
}
export const asSecondary = (c) => ({ ...c, attacks: (c.attacks || []).map((w) => (w.natural ? { ...w, sec: true, dmgMult: 0.5 } : w)) });
// ---------- Monks (0.88): unarmed strike, flurry of blows, ki ----------
// Monk levels from the original monk and the Unchained one, and which of their features are still there (an archetype that
// trades flurry or the unarmed strike away has already removed it from classFeatures).
export function monkInfo(c) {
  const ms = (c.classes || []).filter((cl) => baseClass(cl.preset) === 'monk' && num(cl.level) > 0);
  if (!ms.length) return null;
  const level = ms.reduce((t, cl) => t + num(cl.level), 0), uc = ms.filter((cl) => isUnchained(cl.preset)).reduce((t, cl) => t + num(cl.level), 0);
  const has = (re) => ms.some((cl) => classFeatures(cl).some((f) => !f.arch && re.test(f.n)));
  const unchained = uc * 2 > level;
  return { level, unchained, bab: ms.reduce((t, cl) => t + babFor(cl.bab, num(cl.level)), 0),
    // A zen archer's flurry is with a bow only: left to its text, like the other archetypes that change how flurry works.
    unarmed: has(/^unarmed strike/i), flurry: has(/^flurry of blows/i) && !ms.some((cl) => (cl.arch || []).some((a) => a.n === 'Zen Archer')), maneuver: has(/^maneuver training/i),
    ki: has(/^ki pool/i) && level >= (unchained ? 3 : 4) };
}
// The monk's unarmed damage by monk level (1st, 4th, 8th, 12th, 16th, 20th) and size.
const MONK_DICE = {
  F: ['1', '1d2', '1d3', '1d4', '1d6', '1d8'], D: ['1d2', '1d3', '1d4', '1d6', '1d8', '1d10'], T: ['1d3', '1d4', '1d6', '1d8', '1d10', '2d6'],
  S: ['1d4', '1d6', '1d8', '1d10', '2d6', '2d8'], M: ['1d6', '1d8', '1d10', '2d6', '2d8', '2d10'], L: ['1d8', '2d6', '2d8', '3d6', '3d8', '4d8'],
  H: ['2d6', '2d8', '3d6', '3d8', '4d8', '6d8'], G: ['2d8', '3d6', '3d8', '4d8', '6d8', '8d8'], C: ['3d6', '3d8', '4d8', '6d8', '8d8', '12d8'],
};
export const monkDice = (level, size = 'M') => (MONK_DICE[size] || MONK_DICE.M)[level >= 20 ? 5 : level >= 16 ? 4 : level >= 12 ? 3 : level >= 8 ? 2 : level >= 4 ? 1 : 0];
// What a monk's unarmed strikes count as against damage reduction (ki strike), while there's ki left.
export function kiStrike(M) {
  if (!M?.ki) return [];
  return ['magic', ...(M.level >= 7 ? ['cold iron', 'silver'] : []), ...(M.level >= 10 ? ['lawful'] : []), ...(M.level >= 16 ? ['adamantine'] : [])];
}
const listAnd = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
export const MONK_UNARMED = 'monk|unarmed';
export const isMonkWeapon = (w) => !!w && (w.fromClass === MONK_UNARMED || /\bmonk\b/i.test(WEAPON_LIST.find((e) => weaponKey(e.n) === weaponKey(w.base || w.name || ''))?.g || ''));
// The unarmed strike row a monk gets: always ready, no hand needed. A plain Unarmed Strike the player added is taken over.
function syncMonk(c) {
  const M = monkInfo(c), had = (c.attacks || []).find((w) => w.fromClass === MONK_UNARMED);
  if (!M?.unarmed) { if (had) c.attacks = c.attacks.filter((w) => w !== had); return; }
  const dice = monkDice(M.level, sizeOf(c.size).key);
  if (had) { had.dice = dice; return; }
  const mine = (c.attacks || []).find((w) => !w.fromClass && !w.natural && weaponKey(w.base || w.name || '') === weaponKey('Unarmed Strike'));
  if (mine) { Object.assign(mine, { fromClass: MONK_UNARMED, dice, slot: '', dmgMult: 1, proficient: true, notes: 'B' }); return; }
  (c.attacks ||= []).unshift(newAttack({ name: 'Unarmed strike', base: 'Unarmed Strike', dice, crit: '20/×2', notes: 'B', fromClass: MONK_UNARMED }));
}
// A monk's flurry of blows with one weapon (the unarmed strike, or a monk weapon in hand), from a worked-out sheet.
// Original monk: −2 on every attack, monk levels count as full base attack, and an extra attack at the highest bonus (one more
// at −5 from 8th and at −10 from 15th, as the two-weapon feats). Unchained: one extra attack at the highest bonus, two at 11th.
// ki: the bonus of the extra attack 1 ki point buys.
export function flurryOf(c, D, id) {
  const M = monkInfo(c), a = (D.attacks || []).find((x) => x.id === id);
  if (!M?.flurry || !a || a.kind === 'ranged') return null;
  let list, pen = 0;
  if (M.unchained) list = [...a.attacks, a.attacks[0], ...(M.level >= 11 ? [a.attacks[0]] : [])];
  else {
    const fbab = D.bab.total - M.bab + M.level, top = a.hit.total - D.bab.total + fbab - 2;
    pen = -2;
    const n = fbab >= 16 ? 4 : fbab >= 11 ? 3 : fbab >= 6 ? 2 : 1;
    list = [...Array.from({ length: n }, (_, i) => top - 5 * i), top, ...(M.level >= 8 ? [top - 5] : []), ...(M.level >= 15 ? [top - 10] : [])];
  }
  list.sort((x, y) => y - x);
  return { attacks: list, ki: M.ki ? list[0] : null, pen, unchained: M.unchained, level: M.level };
}
// The rows a flurry can use: the unarmed strike, then any monk weapon in hand.
export const flurryWeapons = (c) => (monkInfo(c)?.flurry ? [...(c.attacks || []).filter((w) => w.fromClass === MONK_UNARMED), ...heldWeapons(c).filter((w) => !w.natural && w.kind !== 'ranged' && isMonkWeapon(w))] : []);
export const kiTracker = (c) => (c.trackers || []).find((t) => /^ki pool/i.test(t.name || ''));
export function builtinActions(c, D) {
  const A = [];
  const add = (key, type, name, sub, act = { kind: 'none' }) => A.push({ key, type, name, sub, do: act, builtin: true });
  const natural = (c.attacks || []).filter((w) => w.natural || w.fromClass === MONK_UNARMED);   // bites, claws and a monk's fists are always ready
  const held = [...natural, ...heldWeapons(c)];
  const atk = (w) => (D.attacks || []).find((a) => a.id === w.id);
  for (const w of held) {
    const a = atk(w); if (!a) continue;
    add('attack:' + w.id, 'standard', `Attack: ${a.name}`, `${signedStr(a.attacks[0])}, ${a.damageText}${w.coated ? ` · poisoned (${w.coated.n})` : ''}`, { kind: 'attack', id: w.id });
  }
  // Vital Strike (0.60): one attack as the standard action, the weapon's dice rolled 2, 3 or 4 times (not multiplied on a crit).
  const vital = vitalStrike(c);
  if (vital) for (const w of held) {
    const a = atk(w); if (!a) continue;
    const more = String(a.dice || '').replace(/(\d+)d(\d+)/g, (m, k, f) => `${k * vital}d${f}`);
    add('vital:' + w.id, 'standard', `${VITAL_NAMES[vital]}: ${a.name}`, `${signedStr(a.attacks[0])}, ${a.damageText} +${more}`, { kind: 'attack', id: w.id, vital: true });
  }
  if (!held.length) add('attack:none', 'standard', 'Attack', 'Nothing in hand: draw a weapon first (Move)', { kind: 'draw' });
  add('maneuver', 'standard', 'Combat maneuver', `CMB ${signedStr(D.cmb.total)}: bull rush, trip, disarm…`);
  if ((c.casters || []).some((k) => (k.spells || []).length || (k.perDay || []).some((n) => num(n) > 0)))
    add('cast', 'standard', 'Cast a spell', 'Most spells take a standard action', { kind: 'cast' });
  for (const t of c.trackers || []) if (/wand/i.test(t.name))
    add('wand:' + t.id, 'standard', `Use ${t.name.replace(/^Wand of /i, 'wand of ')}`, `${trackerLeft(t, c)} charges left`, { kind: 'tracker', id: t.id });
  // Class abilities that roll (0.53): channel, the healing/harming touch, bombs, smite. Each spends its daily counter.
  const X = D.classRolls || {}, trk = (re) => (c.trackers || []).find((t) => re.test(t.name || '') && !/wand/i.test(t.name));
  (X.channel || []).forEach((ch, i) => { const t = trk(ch.tracker); if (t) add('abil:channel' + i, 'standard', `Channel ${ch.energy} energy`, `${ch.dice}d6, DC ${ch.dc} · ${trackerLeft(t, c)} left${ch.cost > 1 ? `, uses ${ch.cost}` : ''}`, { kind: 'tracker', id: t.id, cost: ch.cost, abil: 'channel', i }); });
  if (X.touch) { const t = trk(X.touch.tracker); if (t) add('abil:touch', 'standard', X.touch.name, `${X.touch.dice}d6${X.touch.heal ? ' healing' : ''} · ${trackerLeft(t, c)} left`, { kind: 'tracker', id: t.id, abil: 'touch' }); }
  if (X.bomb) { const t = trk(X.bomb.tracker); if (t) add('abil:bomb', 'standard', 'Throw a bomb', `${signedStr(X.bomb.atk)}, ${X.bomb.dice}d6 ${signedStr(X.bomb.flat)} · ${trackerLeft(t, c)} left`, { kind: 'tracker', id: t.id, abil: 'bomb' }); }
  if (X.smite) { const t = trk(X.smite.tracker), sub = `+${X.smite.hit} to hit, +${X.smite.dmg} damage vs ${X.smite.vs}`;
    add('abil:smite', 'swift', X.smite.name, t ? `${sub} · ${trackerLeft(t, c)} left` : sub, t ? { kind: 'tracker', id: t.id, abil: 'smite' } : { kind: 'smite' }); }
  for (const b of c.buffs || []) if (b.trackerId && !b.active)
    add('start:' + b.id, b.preset === 'rage' ? 'free' : 'standard', `Start ${b.name}`,
      (() => { const t = (c.trackers || []).find((x) => x.id === b.trackerId); return t ? `${trackerLeft(t, c)} rounds left today` : ''; })(), { kind: 'buff', id: b.id });
  add('totalDefense', 'standard', 'Total defense', '+4 dodge AC until your next turn; no attacks', { kind: 'buff', preset: 'totalDefense' });
  add('aid', 'standard', 'Aid another', '+2 to an ally’s attack or AC (hit AC 10)');
  add('move', 'move', 'Move', `${D.speed.total} ft`);
  if (!c.pet) add('draw', 'move', 'Draw or swap a weapon', D.bab.total >= 1 ? 'Free as part of a move' : 'Or improvise one', { kind: 'draw' });
  // Apply poison (0.69): a standard action (a move action with Swift Poison), one dose onto a weapon in hand.
  const pzs = weaponPoisons(c);
  if (pzs.length && heldWeapons(c).some((w) => !w.natural))
    add('poison', hasFeat(c, 'Swift Poison') ? 'move' : 'standard', 'Apply poison', pzs.map((g) => `${g.name} ×${num(g.qty)}`).join(', '), { kind: 'poison' });
  if ((c.conditions || {}).prone) add('stand', 'move', 'Stand up', 'You’re prone', { kind: 'cond', k: 'prone', on: false });
  add('item', 'move', 'Get an item out', 'From your pack or a pouch');
  const nat = naturalFull(c), weapons = heldWeapons(c).filter((w) => !w.natural), mixed = mixedNatural(c);
  if (weapons.length && mixed.length) {
    // Holding a weapon with natural attacks too: the weapon's attacks, then the natural ones as secondary.
    const a = atk(weapons[0]), S = compute(asSecondary(c)).attacks;
    if (a) add('fullAttack', 'full', 'Full attack', [`${a.attacks.map(signedStr).join('/')} with ${a.name}`,
      ...mixed.map(({ w, n }) => { const s = S.find((x) => x.id === w.id); return s ? `${w.name.replace(/\s*×\s*\d+\s*$/, '')}${n > 1 ? ` ×${n}` : ''} ${signedStr(s.attacks[0])}` : ''; })].filter(Boolean).join(', '),
      { kind: 'attack', id: weapons[0].id, full: true, mixed: true });
  }
  // Two weapons (0.66): the main hand's attacks, the off hand's, then any natural attacks as secondary (a bite, not a claw).
  const T = twoWeapons(c);
  if (T) {
    const S2 = compute(asTwoWeapon(c)).attacks, S3 = mixed.length ? compute(asSecondary(asTwoWeapon(c))).attacks : [];
    const m = S2.find((x) => x.id === T.main.id), o = S2.find((x) => x.id === T.off.id);
    if (m && o) add('fullTwo', 'full', 'Full attack: two weapons', [`${m.attacks.map(signedStr).join('/')} with ${m.name}`, `${o.attacks.map(signedStr).join('/')} with ${o.name}`,
      ...mixed.map(({ w, n }) => { const s = S3.find((x) => x.id === w.id); return s ? `${w.name.replace(/\s*×\s*\d+\s*$/, '')}${n > 1 ? ` ×${n}` : ''} ${signedStr(s.attacks[0])}` : ''; })].filter(Boolean).join(', '),
      { kind: 'attack', id: T.main.id, full: true, two: true });
  }
  // Flurry of blows (0.88): with the unarmed strike, or a monk weapon in hand.
  const fw = flurryWeapons(c);
  for (const w of fw) {
    const a = atk(w), F = a && flurryOf(c, D, w.id); if (!F) continue;
    add('flurry:' + w.id, 'full', fw.length > 1 ? `Flurry of blows: ${a.name}` : 'Flurry of blows',
      `${F.attacks.map(signedStr).join('/')}, ${a.damageText}${F.ki != null ? ` · 1 ki: one more at ${signedStr(F.ki)}` : ''}`, { kind: 'attack', id: w.id, full: true, flurry: true });
  }
  // Natural attacks alone, at their own bonus: a claw still needs a hand that holds nothing.
  const strikes = naturalStrikes(c), natSub = strikes.map(({ w, n }) => { const a = atk(w); return a ? `${w.name.replace(/\s*×\s*\d+\s*$/, '')}${n > 1 ? ` ×${n}` : ''} ${signedStr(a.attacks[0])}` : ''; }).filter(Boolean).join(', ');
  if (strikes.reduce((t, x) => t + x.n, 0) > 1) {
    if (weapons.length) add('fullNatural', 'full', 'Full attack: natural only', natSub, { kind: 'attack', id: strikes[0].w.id, full: true, natural: true });
    else add('fullAttack', 'full', 'Full attack', natSub, { kind: 'attack', id: strikes[0].w.id, full: true, natural: true });
  }
  if (!A.some((x) => x.key === 'fullAttack') && held.length) {
    // A weapon in hand comes before a lone natural attack (a two-handed axe with claws: the claws have no hand free).
    const w = weapons[0] || held[0], a = atk(w);
    if (a) add('fullAttack', 'full', 'Full attack', `${a.attacks.map(signedStr).join('/')} with ${a.name}`, { kind: 'attack', id: w.id, full: true });
  }
  add('charge', 'full', 'Charge', '+2 to hit, −2 AC, up to double move', { kind: 'buff', preset: 'charge' });
  add('run', 'full', 'Run', `${D.speed.total * (D.run || 4)} ft (×${D.run || 4}), in a straight line`);
  add('withdraw', 'full', 'Withdraw', 'Up to double move; the first square doesn’t provoke');
  for (const b of c.buffs || []) if (b.trackerId && b.active)
    add('end:' + b.id, 'free', `End ${b.name}`, 'Keeping it going is automatic each round', { kind: 'buff', id: b.id, off: true });
  add('prone', 'free', 'Drop prone', '', { kind: 'cond', k: 'prone', on: true });
  add('drop', 'free', 'Drop an item');
  add('speak', 'free', 'Speak', 'A few words');
  add('step', 'free', '5-foot step', 'Once a round, if you don’t otherwise move');
  return A;
}
// How simple each action is to take, fewest rules first. Keyed by the part of the key before ':'.
// A player's own actions ('own') come first, ahead of the built-in ones, in the order they were added.
const ACTION_RANK = {
  own: 0,
  attack: 1, vital: 1, totalDefense: 2, aid: 3, wand: 4, start: 5, cast: 6, maneuver: 7, poison: 8,          // standard
  move: 1, stand: 2, draw: 3, item: 4, poison: 5,                                                 // move
  run: 1, fullAttack: 2, fullTwo: 2, fullNatural: 2, flurry: 2, withdraw: 3, charge: 4,                                        // full-round
  speak: 1, drop: 2, prone: 3, step: 4, end: 5,                                         // free
};
export const actionRank = (key) => ACTION_RANK[key.split(':')[0]] ?? 50;
// Simplest first; equal ranks keep their order (Array.prototype.sort is stable).
export const bySimplicity = (list) => [...list].sort((a, b) => actionRank(a.key) - actionRank(b.key));

export function trackerMax(t, c) {
  const cls = (c.classes || []).find((x) => x.id === t.classId);
  const fk = t.fromClass?.split('|')[1];
  const lvl = cls ? num(cls.level) + (fk && !fk.includes(':') ? stackLevels(c, cls, fk) : 0) : (c.classes || []).reduce((s, x) => s + num(x.level), 0);
  const ab = t.ability && c.abilities[t.ability] ? mod(steadyScore(c, t.ability)) : 0;
  const feats = trackerFeatBonus(c, t).reduce((x, f) => x + f.value, 0);
  // Rounded down after the base, so a base like 0.667 with 1/3 per level gives "once at 1st, +1 at 4th and every 3 after".
  // Uses that step up at set levels list them in t.at: one more for each listed level reached.
  const steps = atLevels(t).filter((x) => lvl >= x).length;
  return Math.max(0, Math.floor(num(t.base) + lvl * num(t.perLevel) + 1e-6) + steps + ab + feats + favoredUses(c, t));
}
// A counter's step-up levels: a list from the rules data, or the text the player typed ("7, 15").
export const atLevels = (t) => (Array.isArray(t.at) ? t.at : String(t.at || '').match(/\d+/g) || []).map(Number).filter((x) => x > 0);

// ---------- Rest ----------
// A night's rest (8 hours): heal 1 HP per level and 1 nonlethal per level per hour, refill daily uses
// and spell slots, end buffs, clear fatigue (exhausted becomes fatigued). Changes c; returns a summary.
export function rest(c) {
  const level = Math.max(1, (c.classes || []).reduce((s, x) => s + num(x.level), 0));
  const out = [];
  const dmg = num(c.hp.damage), nl = num(c.hp.nonlethal);
  c.hp.damage = Math.max(0, dmg - level);
  c.hp.nonlethal = Math.max(0, nl - 8 * level);
  if (dmg) out.push(`healed ${dmg - c.hp.damage} HP`);
  if (nl) out.push(`healed ${nl - c.hp.nonlethal} nonlethal`);
  if (num(c.hp.temp)) { c.hp.temp = 0; out.push('temp HP gone'); }
  let uses = 0;
  for (const t of c.trackers || []) if (t.reset !== 'never' && num(t.used)) { t.used = 0; uses++; }
  if (uses) out.push(`${uses} daily ${uses === 1 ? 'use' : 'uses'} refilled`);
  let slots = 0;
  for (const k of c.casters || []) {
    k.used = k.used.map((u) => { slots += num(u); return 0; });
    for (const sp of k.spells || []) { slots += num(sp.cast); sp.cast = 0; }
  }
  if (slots) out.push('spell slots refilled');
  const on = (c.buffs || []).filter((b) => b.active);
  on.forEach((b) => { b.active = false; });
  (c.buffs || []).forEach((b) => { b.rounds = ''; });
  c.condRounds = {};
  c.combat = { on: false, round: 0, used: {} };
  if (on.length) out.push(`${on.length} ${on.length === 1 ? 'buff' : 'buffs'} ended`);
  const cond = c.conditions || {};
  if (cond.exhausted) { delete cond.exhausted; cond.fatigued = true; out.push('exhausted is now fatigued'); }
  else if (cond.fatigued) { delete cond.fatigued; out.push('no longer fatigued'); }
  for (const p of c.pets || []) { const r = rest(p); if (r.length) out.push(`${p.name || 'companion'}: ${r.join(', ')}`); }
  return out;
}

// ---------- Experience ----------
export const XP_TRACKS = {
  slow: [0, 3000, 7500, 14000, 23000, 35000, 53000, 77000, 115000, 160000, 235000, 330000, 475000, 665000, 955000, 1350000, 1900000, 2700000, 3850000, 5350000],
  medium: [0, 2000, 5000, 9000, 15000, 23000, 35000, 51000, 75000, 105000, 155000, 220000, 315000, 445000, 635000, 890000, 1300000, 1800000, 2550000, 3600000],
  fast: [0, 1300, 3300, 6000, 10000, 15000, 23000, 34000, 50000, 71000, 105000, 145000, 210000, 295000, 425000, 600000, 850000, 1200000, 1700000, 2400000],
};
export function xpInfo(xp, track = 'medium', level = 1) {
  const t = XP_TRACKS[track] || XP_TRACKS.medium;
  const lv = Math.max(1, Math.min(20, level));
  const earned = t.filter((x) => num(xp) >= x).length; // level the XP is worth
  const prev = t[lv - 1], next = lv < 20 ? t[lv] : null;
  return { xp: num(xp), level: lv, earned, prev, next, toNext: next == null ? 0 : Math.max(0, next - num(xp)), canLevel: earned > lv };
}

// ---------- Effect targets ----------
// Things a buff, condition or custom effect can change. 'skill@dex' = every Dex-based skill.
export const TARGETS = [
  ...ABILITIES.map((a) => [a, ABILITY_NAMES[a]]),
  ['ac', 'AC'], ['attack', 'attacks'], ['attack.melee', 'melee attacks'], ['attack.ranged', 'ranged attacks'],
  ['damage', 'damage'], ['damage.melee', 'melee damage'], ['damage.ranged', 'ranged damage'],
  ['save', 'all saves'], ['save.fort', 'Fortitude'], ['save.ref', 'Reflex'], ['save.will', 'Will'],
  ['skill', 'all skills'], ['skill@str', 'Str-based skills'], ['skill@dex', 'Dex-based skills'],
  ['init', 'initiative'], ['cmb', 'CMB'], ['cmd', 'CMD'], ['hp', 'max HP'], ['speed', 'speed'],
  ['concentration', 'concentration'], ['channel', 'channel energy DC'], ['confirm', 'rolls to confirm crits'],
  ['sizeStep', 'size (steps)'],
];
const TARGET_LABEL = Object.fromEntries(TARGETS);
export const targetLabel = (t) => TARGET_LABEL[t] || (t.startsWith('skill.') ? skillDef(t.slice(6))?.name || t : t);

// Short readable summary of a list of effects, e.g. "+2 morale on attacks, all saves".
export function describeEffects(effects) {
  const groups = new Map();
  for (const e of effects) {
    if (e.target.startsWith('flag.')) continue;
    const v = num(e.value);
    if (!v) continue;
    const type = e.type && e.type !== 'untyped' && !(e.type === 'size' && e.target === 'sizeStep') ? ` ${typeLabel(e.type)}` : '';
    const key = e.target === 'sizeStep' ? `size:${v}` : `${signed(v)}${type}`;
    if (e.target === 'sizeStep') { groups.set(key, [`${Math.abs(v) === 1 ? 'one size' : Math.abs(v) + ' sizes'} ${v > 0 ? 'larger' : 'smaller'}`]); continue; }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(targetLabel(e.target));
  }
  // Every Knowledge skill (favored enemy, well-versed) reads as one.
  const know = SKILLS.filter((s) => s.key.startsWith('k_')).map((s) => targetLabel('skill.' + s.key));
  const short = (ts) => (know.every((k) => ts.includes(k)) ? [...ts.filter((t) => !know.includes(t)), 'all Knowledge skills'] : ts);
  const parts = [...groups.entries()].map(([k, ts]) => (k.startsWith('size:') ? ts[0] : `${k} on ${short(ts).join(', ')}`));
  for (const e of effects) {
    if (e.target === 'flag.loseDex') parts.push('loses Dex bonus to AC');
    if (e.target === 'flag.halfSpeed') parts.push('half speed');
  }
  return parts.join('; ');
}

// ---------- Conditions ----------
// Numbers from the open rules; notes are reminders in our own words.
const fx = (target, value, type = 'untyped') => ({ target, value, type });
export const CONDITIONS = {
  blinded: { name: 'Blinded', effects: [fx('ac', -2), fx('skill@str', -4), fx('skill@dex', -4), fx('flag.loseDex', 1), fx('flag.halfSpeed', 1)],
    note: 'Your attacks have a 50% miss chance. Opposed Perception checks also take −4.' },
  cowering: { name: 'Cowering', effects: [fx('ac', -2), fx('flag.loseDex', 1)], note: 'Frozen in fear: no actions.' },
  dazzled: { name: 'Dazzled', effects: [fx('attack', -1), fx('skill.perception', -1)], note: 'The Perception penalty only counts for sight-based checks.' },
  deafened: { name: 'Deafened', effects: [fx('init', -4)], note: 'Sound-based Perception fails; 20% chance to lose spells with a verbal part.' },
  entangled: { name: 'Entangled', effects: [fx('attack', -2), fx('dex', -4), fx('flag.halfSpeed', 1)], note: 'No running or charging. Casting needs a concentration check.' },
  exhausted: { name: 'Exhausted', effects: [fx('str', -6), fx('dex', -6), fx('flag.halfSpeed', 1)], note: 'No running or charging. An hour of rest steps it down to fatigued.', replaces: ['fatigued'] },
  fatigued: { name: 'Fatigued', effects: [fx('str', -2), fx('dex', -2)], note: 'No running or charging.' },
  flatFooted: { name: 'Flat-footed', effects: [fx('flag.loseDex', 1)], note: 'No attacks of opportunity.' },
  frightened: { name: 'Frightened', effects: [fx('attack', -2), fx('save', -2), fx('skill', -2)], note: 'Flees from the source if it can. Ability checks also take −2.', replaces: ['shaken'] },
  grappled: { name: 'Grappled', effects: [fx('attack', -2), fx('cmb', -2), fx('dex', -4)], note: "Can't move. The −2 doesn't apply to checks to grapple or escape. Casting needs a concentration check." },
  invisible: { name: 'Invisible', effects: [fx('attack', 2)], note: 'The +2 is against foes who can’t see you; they also lose their Dex bonus to AC against you.' },
  nauseated: { name: 'Nauseated', effects: [], note: 'Only a single move action each turn: no attacks, spells or concentration.' },
  panicked: { name: 'Panicked', effects: [fx('save', -2), fx('skill', -2)], note: 'Drops what it holds and flees. Ability checks also take −2.', replaces: ['shaken', 'frightened'] },
  pinned: { name: 'Pinned', effects: [fx('ac', -4), fx('flag.loseDex', 1)], note: 'Can only try to escape; most other actions are off the table.' },
  prone: { name: 'Prone', effects: [fx('attack.melee', -4)], note: '+4 AC against ranged attacks, −4 AC against melee. Most ranged weapons can’t be used (crossbows can).' },
  shaken: { name: 'Shaken', effects: [fx('attack', -2), fx('save', -2), fx('skill', -2)], note: 'Ability checks also take −2.' },
  sickened: { name: 'Sickened', effects: [fx('attack', -2), fx('damage', -2), fx('save', -2), fx('skill', -2)], note: 'Ability checks also take −2.' },
  stunned: { name: 'Stunned', effects: [fx('ac', -2), fx('flag.loseDex', 1)], note: 'Drops everything held; no actions.' },
};

// ---------- Buff library ----------
// Static presets are copied into the character so you can edit them.
// Dynamic ones (combat options) work their numbers out from your BAB each time.
export const PRESETS = {
  bless: { group: 'Spells', name: 'Bless', effects: [fx('attack', 1, 'morale')], note: 'Also +1 morale on saves against fear.' },
  prayer: { group: 'Spells', name: 'Prayer', effects: [fx('attack', 1, 'luck'), fx('damage', 1, 'luck'), fx('save', 1, 'luck'), fx('skill', 1, 'luck')] },
  haste: { group: 'Spells', name: 'Haste', effects: [fx('attack', 1), fx('ac', 1, 'dodge'), fx('save.ref', 1, 'dodge'), fx('speed', 30, 'enhancement')],
    note: 'One extra attack at your full bonus when you make a full attack. The speed boost can’t more than double your speed.' },
  heroism: { group: 'Spells', name: 'Heroism', effects: [fx('attack', 2, 'morale'), fx('save', 2, 'morale'), fx('skill', 2, 'morale')] },
  greaterHeroism: { group: 'Spells', name: 'Heroism, greater', effects: [fx('attack', 4, 'morale'), fx('save', 4, 'morale'), fx('skill', 4, 'morale')],
    note: 'Also temp HP equal to caster level (max 20) and immunity to fear.' },
  bullsStrength: { group: 'Spells', name: 'Bull’s Strength', effects: [fx('str', 4, 'enhancement')] },
  catsGrace: { group: 'Spells', name: 'Cat’s Grace', effects: [fx('dex', 4, 'enhancement')] },
  bearsEndurance: { group: 'Spells', name: 'Bear’s Endurance', effects: [fx('con', 4, 'enhancement')] },
  foxsCunning: { group: 'Spells', name: 'Fox’s Cunning', effects: [fx('int', 4, 'enhancement')] },
  owlsWisdom: { group: 'Spells', name: 'Owl’s Wisdom', effects: [fx('wis', 4, 'enhancement')] },
  eaglesSplendor: { group: 'Spells', name: 'Eagle’s Splendor', effects: [fx('cha', 4, 'enhancement')] },
  mageArmor: { group: 'Spells', name: 'Mage Armor', effects: [fx('ac', 4, 'armor')] },
  shield: { group: 'Spells', name: 'Shield', effects: [fx('ac', 4, 'shield')], note: 'Also blocks magic missile.' },
  shieldOfFaith: { group: 'Spells', name: 'Shield of Faith', effects: [fx('ac', 2, 'deflection')], note: '+3 at caster level 6, +1 more every 6 levels (max +5).' },
  barkskin: { group: 'Spells', name: 'Barkskin', effects: [fx('ac', 2, 'naturalEnh')], note: '+3 at caster level 6, +1 more every 3 levels (max +5).' },
  divineFavor: { group: 'Spells', name: 'Divine Favor', effects: [fx('attack', 1, 'luck'), fx('damage', 1, 'luck')], note: '+1 per 3 caster levels (max +3).' },
  resistance: { group: 'Spells', name: 'Resistance', effects: [fx('save', 1, 'resistance')] },
  aid: { group: 'Spells', name: 'Aid', effects: [fx('attack', 1, 'morale')], note: 'Also +1 morale on saves against fear and 1d8 + caster level temp HP (max +10).' },
  enlarge: { group: 'Spells', name: 'Enlarge Person', effects: [fx('sizeStep', 1, 'size'), fx('str', 2, 'size'), fx('dex', -2, 'size')], note: 'Weapons deal damage one size larger. Reach grows with size.' },
  reduce: { group: 'Spells', name: 'Reduce Person', effects: [fx('sizeStep', -1, 'size'), fx('str', -2, 'size'), fx('dex', 2, 'size')], note: 'Weapons deal damage one size smaller.' },
  rage: { group: 'Class abilities', name: 'Rage', effects: [fx('str', 4, 'morale'), fx('con', 4, 'morale'), fx('save.will', 2, 'morale'), fx('ac', -2)],
    note: 'Greater rage: +6 / +6 / +3. No Cha-, Dex- or Int-based skills (except Acrobatics, Fly, Intimidate, Ride) and no concentration.' },
  inspireCourage: { group: 'Class abilities', name: 'Inspire Courage', effects: [fx('attack', 1, 'competence'), fx('damage', 1, 'competence')],
    note: 'Also +1 morale on saves against charm and fear. Rises to +2 at bard level 5, +1 more every 6 levels.' },
  powerAttack: { group: 'Combat options', name: 'Power Attack', dynamic: true, note: 'Melee only. Damage is ×1½ with two hands and halved off-hand.' },
  deadlyAim: { group: 'Combat options', name: 'Deadly Aim', dynamic: true, note: 'Ranged attacks only.' },
  combatExpertise: { group: 'Combat options', name: 'Combat Expertise', dynamic: true, note: 'Melee attacks and combat maneuvers.' },
  fightingDefensively: { group: 'Combat options', name: 'Fighting defensively', dynamic: true, note: '+3 instead of +2 with 3 or more Acrobatics ranks.' },
  totalDefense: { group: 'Combat options', name: 'Total defense', dynamic: true, note: 'You can’t attack. +6 instead of +4 with 3 or more Acrobatics ranks.' },
  charge: { group: 'Combat options', name: 'Charge', effects: [fx('attack.melee', 2), fx('ac', -2)], note: 'Until your next turn.' },
  flanking: { group: 'Combat options', name: 'Flanking', effects: [fx('attack.melee', 2)], note: 'Only against the flanked foe.' },
  higherGround: { group: 'Combat options', name: 'Higher ground', effects: [fx('attack.melee', 1)] },
  pointBlankShot: { group: 'Combat options', name: 'Point-Blank Shot', effects: [fx('attack.ranged', 1), fx('damage.ranged', 1)], note: 'Only against foes within 30 ft.' },
  rapidShot: { group: 'Combat options', name: 'Rapid Shot', effects: [fx('attack.ranged', -2)], note: 'Full attack with a ranged weapon: one extra shot at your highest bonus.' },
  arcaneStrike: { group: 'Combat options', name: 'Arcane Strike', dynamic: true, note: 'Swift action; lasts until your next turn. Your weapons count as magic.' },
  piranhaStrike: { group: 'Combat options', name: 'Piranha Strike', dynamic: true, note: 'Light weapons with Weapon Finesse only. Not ×1½ with two hands.' },
};
// How long the spell presets last, in rounds per caster level (or a fixed number of rounds).
const DURATIONS = { bless: 10, prayer: 1, haste: 1, heroism: 100, greaterHeroism: 10, bullsStrength: 10, catsGrace: 10,
  bearsEndurance: 10, foxsCunning: 10, owlsWisdom: 10, eaglesSplendor: 10, mageArmor: 600, shield: 10, shieldOfFaith: 10,
  barkskin: 100, aid: 10, enlarge: 10, reduce: 10 };
for (const [k, n] of Object.entries(DURATIONS)) PRESETS[k].dur = { perLevel: n };
PRESETS.divineFavor.dur = { fixed: 10 };
PRESETS.resistance.dur = { fixed: 10 };
// These last only until your next turn, so they switch off on the next round.
for (const k of ['fightingDefensively', 'totalDefense', 'charge', 'arcaneStrike']) PRESETS[k].oneRound = true;
// These spend a daily-use counter each round they're on.
PRESETS.rage.tracker = 'rage';
PRESETS.inspireCourage.tracker = 'performance';

// Effects of the dynamic presets for this character right now.
export function dynamicEffects(key, ctx) {
  const step = 1 + Math.floor(Math.max(0, ctx.bab) / 4);
  const acro = ctx.acrobaticsRanks >= 3;
  switch (key) {
    case 'powerAttack': return [fx('attack.melee', -step), fx('cmb', -step), { ...fx('damage.melee', 2 * step), scale: true }];
    case 'deadlyAim': return [fx('attack.ranged', -step), fx('damage.ranged', 2 * step)];
    case 'combatExpertise': return [fx('attack.melee', -step), fx('cmb', -step), fx('ac', step, 'dodge')];
    case 'fightingDefensively': return [fx('attack', -4), fx('ac', acro ? 3 : 2, 'dodge')];
    case 'totalDefense': return [fx('ac', acro ? 6 : 4, 'dodge')];
    case 'arcaneStrike': return [fx('damage', 1 + Math.floor(Math.max(0, ctx.cl || 0) / 5))];
    case 'piranhaStrike': return [fx('attack.melee', -step), fx('damage.melee', 2 * step)];
    default: return [];
  }
}

// ---------- Feats ----------
// A feat on the sheet: { id, name, choice (weapon, skill id or school), notes }.
export const newFeat = (fields = {}) => ({ id: uid(), name: '', choice: '', notes: '', ...fields });
const featKey = (n) => String(n || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
export const featsNamed = (c, n) => (c.feats || []).filter((f) => featKey(f.name) === featKey(n));
export const hasFeat = (c, n) => featsNamed(c, n).length > 0;

// What the app does for a feat by itself. Everything else is a reminder on the sheet.
//   fx(k): always-on bonuses, k = { level, ranks(skillKey) }
//   choice: 'weapon' or 'skill' (the feat applies to one you pick)
//   preset: adds a switch (a buff from PRESETS) you turn on when you use it
//   tracker: [which daily counter, how much it adds]
// Numbers from the open rules.
const SKILL_FEAT = (a, b) => ({ fx: (k) => [a, b].map((s) => fx('skill.' + s, k.ranks(s) >= 10 ? 4 : 2)), says: `+2 on both skills (+4 with 10 ranks)` });
export const FEAT_RULES = {
  'toughness': { fx: (k) => [fx('hp', Math.max(3, k.level))], says: '+3 HP, or +1 per level from 4th' },
  'improved initiative': { fx: () => [fx('init', 4)], says: '+4 initiative' },
  'great fortitude': { fx: () => [fx('save.fort', 2)], says: '+2 Fortitude' },
  'lightning reflexes': { fx: () => [fx('save.ref', 2)], says: '+2 Reflex' },
  'iron will': { fx: () => [fx('save.will', 2)], says: '+2 Will' },
  'dodge': { fx: () => [fx('ac', 1, 'dodge')], says: '+1 dodge AC' },
  'acrobatic': SKILL_FEAT('acrobatics', 'fly'),
  'alertness': SKILL_FEAT('perception', 'sense'),
  'animal affinity': SKILL_FEAT('handle', 'ride'),
  'athletic': SKILL_FEAT('climb', 'swim'),
  'deceitful': SKILL_FEAT('bluff', 'disguise'),
  'deft hands': SKILL_FEAT('disable', 'sleight'),
  'magical aptitude': SKILL_FEAT('spellcraft', 'umd'),
  'persuasive': SKILL_FEAT('diplomacy', 'intimidate'),
  'self-sufficient': SKILL_FEAT('heal', 'survival'),
  'stealthy': SKILL_FEAT('escape', 'stealth'),
  'skill focus': { choice: 'skill', says: '+3 on the skill you pick (+6 with 10 ranks)' },
  'signature skill': { choice: 'skill', says: 'The skill you pick gains its skill unlocks as your ranks grow' },
  'weapon focus': { choice: 'weapon', says: '+1 to hit with the weapon you pick' },
  'greater weapon focus': { choice: 'weapon', says: '+1 more to hit with the weapon you pick' },
  'weapon specialization': { choice: 'weapon', says: '+2 damage with the weapon you pick' },
  'greater weapon specialization': { choice: 'weapon', says: '+2 more damage with the weapon you pick' },
  'agile maneuvers': { says: 'CMB uses Dex instead of Str' },
  'defensive combat training': { says: 'CMD uses your whole level instead of BAB' },
  'fleet': { says: '+5 ft speed in light or no armor with a light load' },
  'power attack': { preset: 'powerAttack', says: 'Switch on the Combat tab' },
  'deadly aim': { preset: 'deadlyAim', says: 'Switch on the Combat tab' },
  'combat expertise': { preset: 'combatExpertise', says: 'Switch on the Combat tab' },
  'point-blank shot': { preset: 'pointBlankShot', says: 'Switch on the Combat tab' },
  'rapid shot': { preset: 'rapidShot', says: 'Switch on the Combat tab' },
  'arcane strike': { preset: 'arcaneStrike', says: 'Switch on the Combat tab' },
  'piranha strike': { preset: 'piranhaStrike', says: 'Switch on the Combat tab' },
  'extra rage': { tracker: ['rage', 6], says: '+6 rage rounds a day' },
  'extra performance': { tracker: ['performance', 6], says: '+6 performance rounds a day' },
  'extra ki': { tracker: ['ki', 2], says: '+2 ki' },
  'extra channel': { tracker: ['channel', 2], says: '+2 channels a day' },
  'extra lay on hands': { tracker: ['layOnHands', 2], says: '+2 lay on hands a day' },
  'extra bombs': { tracker: ['bombs', 2], says: '+2 bombs a day' },
  'extra grit': { tracker: ['grit', 2], says: '+2 grit' },
  'extra panache': { tracker: ['panache', 2], says: '+2 panache' },
  'extra arcane pool': { tracker: ['arcanePool', 2], says: '+2 arcane pool' },
  'extra bane': { tracker: ['bane', 3], says: '+3 bane uses a day' },
};
// Feats that add to a daily counter and may also have a bonus code (featFx): the vigor feats each add a vigor point.
const FEAT_TRACKERS = { 'fortuitous vigor': ['vigor', 1], 'restorative vigor': ['vigor', 1], 'take a breather': ['vigor', 1], 'vim and vigor': ['vigor', 1] };
const featTracker = (name) => featRule(name)?.tracker || FEAT_TRACKERS[featKey(name)];
export const featRule = (name) => FEAT_RULES[featKey(name)] || null;
// What the sheet counts for a feat from its bonus code (data/feat_fx.js, 0.75): fx always on, sw switches, ch a pick.
// The hand-written FEAT_RULES above come first.
export const featFx = (name) => (FEAT_RULES[featKey(name)] ? null : FEAT_FX[featKey(name)] || null);
// A bonus's value now: [target, value, type, 'r10:4'] is +4 with 10 ranks in that skill, 'l10:4' from level 10.
function featFxValue(c, [target, value, , scale], level) {
  const m = /^([rl])10:(\d+)$/.exec(scale || '');
  if (!m) return value;
  const ok = m[1] === 'l' ? level >= 10 : Math.max(0, ...(c.skills || []).filter((s) => 'skill.' + s.key === target).map((s) => num(s.ranks))) >= 10;
  return ok ? +m[2] : value;
}
const featOpt = (f, d) => (d?.ch?.k === 'opt' ? d.ch.opts.find((o) => o.n === f.opt) || null : null);
// The feat's bonuses in words, for its card: "+2 Swim; switch: Bull rush (+2 CMB, +2 CMD)".
export function featSays(c, f) {
  const d = featFx(f.name);
  if (!d) return '';
  const lv = (c.classes || []).reduce((t, x) => t + num(x.level), 0), o = featOpt(f, d);
  const fx = [...(d.fx || []), ...(o?.fx || [])].map((b) => ({ target: b[0], value: featFxValue(c, b, lv), type: b[2] }));
  const sw = [...(d.sw || []), ...(o?.sw || [])];
  const pick = d.ch?.k === 'skill' ? `${signed(d.ch.v)}${d.ch.y !== 'untyped' ? ' ' + d.ch.y : ''} on the skill you pick${d.ch.r10 ? ` (${signed(d.ch.r10)} with 10 ranks)` : ''}` : '';
  return [fx.length ? describeEffects(fx) : '', pick, ...sw.map((w) => `switch on the Combat tab: ${lowerStart(w.n)}`)].filter(Boolean).join('; ');
}
const lowerStart = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

// Which daily counter a tracker is, from its preset or its name (raging song counts as performance).
const TRACKER_NAMES = [['performance', /performance|raging song/i], ['rage', /\brage\b/i], ['ki', /\bki\b/i], ['channel', /channel/i],
  ['layOnHands', /lay on hands/i], ['bombs', /\bbombs?\b/i], ['grit', /\bgrit\b/i], ['panache', /panache/i], ['arcanePool', /arcane pool/i], ['bane', /\bbane\b/i], ['vigor', /combat vigor|vigor pool/i]];
export const trackerKind = (t) => t.key || TRACKER_NAMES.find(([, re]) => re.test(t.name || ''))?.[0] || '';
// Extra uses from feats for one counter: [{ name, value }].
export function trackerFeatBonus(c, t) {
  const kind = trackerKind(t);
  if (!kind) return [];
  return (c.feats || []).map((f) => [f, featTracker(f.name)]).filter(([, t2]) => t2?.[0] === kind).map(([f, t2]) => ({ name: f.name, value: t2[1] }));
}

// Always-on feat bonuses, as modifiers labeled with the feat's name.
function featMods(c, level) {
  const out = [];
  const ranks = (key) => Math.max(0, ...(c.skills || []).filter((s) => s.key === key).map((s) => num(s.ranks)));
  for (const f of c.feats || []) {
    const r = featRule(f.name);
    if (r?.fx) for (const e of r.fx({ level, ranks })) out.push({ target: e.target, type: e.type, value: e.value, label: f.name });
    const d = featFx(f.name);
    if (d) {
      for (const b of [...(d.fx || []), ...(featOpt(f, d)?.fx || [])]) out.push({ target: b[0], type: b[2], value: featFxValue(c, b, level), label: f.name });
      const s = d.ch?.k === 'skill' && f.choice ? skillByChoice(c, f.choice) : null;
      if (s && (!d.ch.opts || d.ch.opts.includes(s.key))) out.push({ target: 'skill#' + s.id, type: d.ch.y, value: d.ch.r10 && num(s.ranks) >= 10 ? d.ch.r10 : d.ch.v, label: f.name });
    }
    // A homebrew feat carries its own bonuses ({ target, type, value }).
    for (const e of Array.isArray(f.fx) ? f.fx : []) if (e && typeof e.target === 'string' && num(e.value)) out.push({ target: e.target, type: e.type || 'untyped', value: num(e.value), label: f.name });
    if (featKey(f.name) === 'skill focus' && f.choice) {
      const s = skillByChoice(c, f.choice);
      if (s) out.push({ target: 'skill#' + s.id, type: 'untyped', value: num(s.ranks) >= 10 ? 6 : 3, label: 'Skill Focus' });
    }
  }
  return out;
}
// Skill Focus remembers its skill as "key" or "key:sub" (Perform:song), so it survives sharing.
export const skillChoice = (s) => s.key + (s.sub ? ':' + s.sub : '');
const skillByChoice = (c, ch) => (c.skills || []).find((s) => skillChoice(s).toLowerCase() === String(ch).toLowerCase());
// Weapon feats that match one attack: [{ hit, dmg, label }].
export function weaponFeatMods(c, w) {
  const keys = [w.base, w.name].filter(Boolean).map(weaponKey);
  const out = [];
  for (const f of c.feats || []) {
    if (!f.choice || featRule(f.name)?.choice !== 'weapon' || !keys.includes(weaponKey(f.choice))) continue;
    const k = featKey(f.name);
    out.push({ hit: k.endsWith('weapon focus') ? 1 : 0, dmg: k.endsWith('weapon specialization') ? 2 : 0, label: f.name });
  }
  // Fighter weapon training, for a weapon in one of the groups picked.
  const gs = weaponGroups(WEAPON_LIST.find((x) => keys.includes(weaponKey(x.n)))?.g);
  for (const cl of (c.classes || []).filter((x) => x.preset === 'fighter')) for (const p of (cl.picks || []).filter((x) => x.k === 'weapon group')) {
    const v = weaponTrainingValue(cl, p);
    if (v > 0 && gs.includes(weaponGroups(p.n)[0])) out.push({ hit: v, dmg: v, label: `Weapon training (${p.n.toLowerCase()})` });
  }
  return out;
}
// Caster level for feat checks and Arcane Strike: the highest of your spell lists.
export function casterLevel(c) {
  const lv = (c.classes || []).reduce((t, x) => t + num(x.level), 0);
  return Math.max(0, ...(c.casters || []).map((k) => {
    const cls = (c.classes || []).find((x) => x.id === k.classId);
    return k.cl !== '' && k.cl != null ? num(k.cl) : cls ? Math.max(spellLevelOf(c, cls), Math.min(spellLevelOf(c, cls) + traitCasterBonus(c, cls), lv)) : lv;
  }));
}

// Prerequisites a feat list entry checks against this character. Returns what's missing, in words.
// Only the parts the list could read (q) are checked; the rest is shown to the player as text.
// Signature Skill (Pathfinder Unchained, 0.87): the skill unlock entry it opens ("Knowledge" for any Knowledge skill),
// the ranks in the picked skill, and the unlock tiers reached (5, 10, 15, 20). Null until a skill is picked.
export function signatureSkill(c, f) {
  const s = f?.choice ? skillByChoice(c, f.choice) : null;
  if (!s) return null;
  const def = SKILLS.find((d) => d.key === s.key), ranks = num(s.ranks);
  return { unlock: s.key.startsWith('k_') ? 'Knowledge' : def?.name || s.key, ranks, tiers: [5, 10, 15, 20].filter((r) => ranks >= r) };
}
export function featUnmet(c, D, e) {
  const q = e.q || {}, out = [];
  for (const [a, need] of Object.entries(q.ab || {})) {
    const have = abilityBase(c, a);
    if (have < need) out.push(`${ABILITY_NAMES[a]?.slice(0, 3) || a} ${need} (you have ${have})`);
  }
  if (q.bab && D.bab.total < q.bab) out.push(`BAB +${q.bab} (you have ${signed(D.bab.total)})`);
  if (q.lvl && D.level < q.lvl) out.push(`level ${q.lvl}`);
  if (q.cl && casterLevel(c) < q.cl) out.push(`caster level ${q.cl}`);
  for (const [name, need] of Object.entries(q.ranks || {})) {
    const have = skillRanks(c, name);
    if (have != null && have < need) out.push(`${name} ${need} rank${need === 1 ? '' : 's'} (you have ${have})`);
  }
  for (const n of q.feats || []) if (!hasFeat(c, n)) out.push(n);
  if (featOtherRace(c, e)) out.push(q.race.map(titleCase).join(' or '));
  else for (const g of featTraitsMissing(c, e)) out.push(`${g.map(titleCase).join(' or ')} racial trait`);
  return out;
}
// Racial traits a feat needs that this race doesn't have (an alternate trait may have swapped one out). Each group is
// alternatives; only checked for a race picked from the list, since a typed race has no traits to look at.
const rtKey = (n) => traitKey(n).replace(/-/g, ' ').replace(/\u2019/g, "'");
export function hasRacialTrait(c, need) {
  const r = c.raceInfo, list = raceTraits(c);
  if (need === 'slow and steady' && r?.steady) return true;
  if (need === 'darkvision' || need === 'low light vision') {
    const re = need === 'darkvision' ? /darkvision/i : /low.light vision/i;
    if (list.some((t) => re.test(`${t.n} ${t.s || ''}`))) return true;
  }
  return list.some((t) => { const k = rtKey(t.n); return k === need || k.endsWith(' ' + need); });   // Orc Ferocity counts as Ferocity
}
export const featTraitsMissing = (c, e) => (c.raceInfo && e.q?.rtr || []).filter((g) => !g.some((n) => hasRacialTrait(c, n) || hasFeat(c, n)));
// A racial archetype (from its race's chapter of the Advanced Race Guide) on a character of another race.
export const archOtherRace = (c, a) => !!(a.race && raceName(c) && !raceCountsAs(c).includes(a.race));
// A feat only other races can take (its prerequisites name races, and yours isn't one of them).
export const featOtherRace = (c, e) => !!(e.q?.race && raceName(c) && !raceCountsAs(c).some((r) => e.q.race.includes(r)));
// The races a character counts as for prerequisites: half-elves and half-orcs count as human too, drow as elves, and so on.
const RACE_ALSO = { 'half-elf': ['elf', 'human'], 'half-orc': ['orc', 'human'], drow: ['elf'], duergar: ['dwarf'], svirfneblin: ['gnome'] };
const countsAsName = (n) => [n, ...(RACE_ALSO[n] || [])];
export const raceCountsAs = (c) => countsAsName(raceName(c));
// Ranks in a skill named the way feat lists write it ("Knowledge (arcana)", "Perform (any)"); null if it isn't a skill.
function skillRanks(c, name) {
  const m = /^(.*?)(?:\s*\((.*)\))?$/.exec(name.trim());
  const baseName = m[1].toLowerCase(), sub = (m[2] || '').toLowerCase();
  const defs = SKILLS.filter((d) => d.name.toLowerCase() === name.toLowerCase() || d.name.toLowerCase() === baseName);
  if (!defs.length) return null;
  const entries = (c.skills || []).filter((s) => defs.some((d) => d.key === s.key)
    && (!defs[0].multi || !sub || /^any/.test(sub) || (s.sub || '').toLowerCase() === sub));
  return Math.max(0, ...entries.map((s) => num(s.ranks)));
}
// ---------- Class features ----------
// Each class from the list brings its features (data/classes.js): a summary, the levels it arrives or improves at, and what
// the app does for it: fx always-on bonuses (a value, or 20 values by class level), sw switches on the Effects tab,
// uses a daily counter { base, perLevel, ability, rounds }, feat bonus feats each time it shows up in the level table.
export const classEntry = (cl) => CLASSES[cl?.preset]?.list || null;
const featureKey = (n) => String(n || '').toLowerCase().replace(/\s*\((ex|su|sp)\)/g, '').trim();
const atLevel = (v, L) => (Array.isArray(v) ? num(v[Math.min(20, Math.max(1, L)) - 1]) : num(v));
// A feature bonus at the class's level, plus an ability's bonus (never a penalty) when the feature adds one (a monk's Wis to AC).
// f: the feature, so prestige levels that stack with it count too.
const fxValue = (c, cl, v, ab, f) => atLevel(v, num(cl.level) + (f ? stackLevels(c, cl, f.n) : 0)) + (ab ? Math.max(0, mod(abilityBase(c, ab))) : 0);
// The features a class has at its current level, with the level each arrived at. Archetypes take out what they replace
// (only the levels named, when they name some) and bring their own features, marked with arch.
export function classFeatures(cl) {
  const e = classEntry(cl), L = num(cl?.level);
  if (!e || L < 1) return [];
  const ch = archChanges(cl);
  // A class feature an archetype only changes the list of (Ironskin Monk's bonus feats) stays, even if the page says replaces.
  const modded = new Set((cl.arch || []).flatMap((a) => (a.features || []).flatMap((x) => (x.fm || []).map((m) => featureKey(m.f)))));
  const base = [];
  for (const f of e.features) {
    const gone = (ch[f.n] || []).filter((x) => !x.alt && !(modded.has(featureKey(f.n)) && !x.at));
    if (gone.some((x) => !x.at)) continue;
    const lost = gone.flatMap((x) => x.at);
    const lv = (f.lv || []).filter((x) => !lost.includes(x));
    if (lost.length && !lv.length) continue;
    const g = { ...f, lv, from: lv.length ? lv[0] : 1, ...(f.fg && lost.length ? { fg: f.fg.map((x) => ({ ...x, lv: x.lv.filter((l) => !lost.includes(l)) })) } : {}),
      ...(f.ch && lost.length ? { ch: f.ch.map((x) => ({ ...x, lv: x.lv.filter((l) => !lost.includes(l)) })) } : {}) };
    if (g.from <= L && !f.opt) base.push(g);
  }
  const own = (cl.arch || []).flatMap((a) => (a.features || []).map((f) => ({ ...f, from: f.lv?.length ? f.lv[0] : 1, arch: a.n })));
  return [...base, ...own.filter((f) => f.from <= L)];
}
// Sneak attack dice: one d6 each time a Sneak Attack feature arrives (rogue, ninja, slayer, assassin, arcane trickster,
// master spy…), from every class, stacking. An archetype that trades sneak attack away has already removed it here.
// Archetype sneak attacks list only their first level; the rest of each progression comes from its page.
const odd = (a, b) => Array.from({ length: (b - a) / 2 + 1 }, (_, i) => a + 2 * i), every = (a, n) => Array.from({ length: Math.floor((20 - a) / n) + 1 }, (_, i) => a + n * i);
const SNEAK_PROG = { Vivisectionist: odd(1, 19), Sandman: every(5, 5), 'Snakebite Striker': [1, 6, 10, 12, 20], 'Nature Fang': [4],
  'Sanctified Slayer': every(4, 3), 'Cult Leader': every(3, 3), 'Woodland Sniper': every(3, 3), Bushwhacker: every(4, 4) };
// Everything that adds precision dice or changes their size: sneak attack from any class (stacking), ranged-only sneak attack
// (Woodland Sniper), firearm-only Sneak Shot (Bushwhacker), Studied Strike (investigator), Accomplished Sneak Attacker (+1d6),
// Knife Master's d8s with daggers (d4s otherwise), Skulking Slayer's d8s when charging, Extreme Prejudice's d8s vs a hated foe.
export function sneakInfo(c) {
  const out = { dice: 0, ranged: 0, firearm: 0, studied: 0, knife: false, bold: false, prejudice: false };
  for (const cl of c.classes || []) {
    const L = num(cl.level), fs = classFeatures(cl);
    // Woodland Sniper: the class's sneak attack works only with ranged attacks (its own feature lists the same dice).
    const rangedOnly = fs.some((f) => featureKey(f.n) === 'ranged sneak attack');
    for (const f of fs) {
      const k = featureKey(f.n), lv = (f.arch && SNEAK_PROG[f.arch]) || f.lv || [1], n = lv.filter((l) => l <= L).length;
      if (k === 'sneak attack') out[rangedOnly ? 'ranged' : 'dice'] += n;
      else if (k === 'sneak shot') out.firearm += n;
      else if (k === 'studied strike') out.studied += n;
      else if (k === 'sneak stab') out.knife = true;
      else if (k === 'bold strike') out.bold = true;
      else if (k === 'surprise spells') out.spells = true;
    }
  }
  // Accomplished Sneak Attacker: +1d6, but not past half your character level (rounded up).
  if (hasFeat(c, 'Accomplished Sneak Attacker') && out.dice) out.dice = Math.max(out.dice, Math.min(out.dice + 1, Math.ceil((c.classes || []).reduce((t, cl) => t + num(cl.level), 0) / 2)));
  out.prejudice = hasFeat(c, 'Extreme Prejudice');
  return out;
}
export const sneakDice = (c) => sneakInfo(c).dice;
// A spell's dice at a caster level (r from data/spells.js, see tools/spell_rolls.md). intensified: Intensified Spell raises
// a per-level cap by 5 levels. Returns how many rays/missiles (each rolled on its own) and the parts of one.
const diceOf = (s) => { const m = String(s || '').match(/(\d*)d(\d+)/); return m ? [Math.max(1, +(m[1] || 1)), +m[2]] : null; };
function spellPart(p, cl, intensified, key) {
  const d = diceOf(p.d);
  let groups = 1;
  if (p.per) groups = Math.max(1, p.from != null ? 1 + Math.floor((cl - p.from) / p.per) : Math.floor(cl / p.per));
  if (p.max) groups = Math.min(groups, p.max + (intensified && p.per ? Math.floor(5 / p.per) : 0));
  const flat = num(p.plus) + (p.lvl ? Math.min(Math.floor(cl * num(p.lvl)), p.lvlMax ? num(p.lvlMax) : Infinity) : 0)
    + (p.lvlDiv ? Math.min(Math.floor(cl / num(p.lvlDiv)), p.lvlMax ? num(p.lvlMax) : Infinity) : 0);   // +1 per three levels (0.82)
  return { key, dice: d ? [[d[0] * groups, d[1]]] : [], flat, t: p.t || '', capped: !!(p.per && p.max && groups >= p.max) };
}
export function spellDice(r, cl, { intensified = false } = {}) {
  if (!r) return null;
  cl = Math.max(1, num(cl));
  const n = r.n ? Math.max(1, Math.min(r.n.max || Infinity, num(r.n.base || 1) + (r.n.every && cl >= (r.n.from || 1) ? Math.floor((cl - (r.n.from || 1)) / r.n.every) : 0))) : 1;
  const parts = [spellPart(r, cl, intensified, 'main'), ...(r.x || []).map((x, i) => spellPart(x, cl, intensified, 'x' + i))];
  return { k: r.k || 'dmg', count: n, parts, atk: r.atk || '', undead: !!r.undead, note: r.note || '', canIntensify: !!(r.per && r.max) };
}
// "Wand of Magic Missile (CL 3) charges", "Potion of Cure Light Wounds", "Scrolls of Fireball (caster level 6)" → the spell and caster level.
// Without a caster level the item has the lowest one for the spell's level (1st → 1, 2nd → 3, 3rd → 5…), as most bought items do.
// Its save DC is the lowest too: 10 + spell level + the ability bonus a caster needs for that level.
export function itemSpell(name, spells) {
  let n = String(name || '').replace(/\s+charges?\s*$/i, '').trim();
  const clm = n.match(/\(\s*(?:CL|caster level)\s*(\d+)\s*\)/i);
  n = n.replace(/\([^)]*\)/g, '').trim();
  const m = n.match(/^(wand|scroll|potion|oil)s?\s+of\s+(.+)$/i);
  if (!m || !spells) return null;
  const d = spells.find((e) => e.n.toLowerCase() === m[2].trim().toLowerCase());
  if (!d?.r) return null;
  const L = Math.min(...Object.values(d.lv || { x: 1 }).map(Number).filter((x) => x >= 0));
  return { kind: m[1].toLowerCase(), d, L, cl: clm ? Math.max(1, +clm[1]) : Math.max(1, L * 2 - 1), set: !!clm,
    dc: 10 + L + Math.floor(L / 2), label: `${m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()} of ${d.n}` };
}
// Class abilities that roll (0.53): Channel Energy, the healing touches (Lay on Hands, Touch of Corruption, Fervor), bombs and smites.
// Bomb discoveries that change a bomb: only one of them on each bomb (the rules mark them so).
export const BOMB_MODS = {
  'acid bomb': { t: 'acid', note: 'a direct hit takes 1d6 acid more next round' },
  'concussive bomb': { t: 'sonic', f: 4, note: 'a direct hit is deafened (Fort negates)' },
  'force bomb': { t: 'force', f: 4, note: 'a direct hit is knocked prone (Reflex negates)' },
  'frost bomb': { t: 'cold', note: 'a direct hit is staggered a round (Fort negates)' },
  'shock bomb': { t: 'electricity', note: 'a direct hit is dazzled 1d4 rounds' },
  'thorny bomb': { t: 'piercing', note: 'counts as magic against damage reduction' },
  'scrap bomb': { t: 'piercing', note: 'failed Reflex: 1 bleed per bomb die' },
  'explosive bomb': { splash: 10, note: 'a direct hit catches fire (1d6 a round)' },
  'sticky bomb': { note: 'a direct hit takes the splash again next round' },
  'blinding bomb': { note: 'a direct hit is blinded 1 minute (Fort); the splash dazzles' },
};
// Mercies that end a condition, by condition key.
const MERCY_COND = { fatigued: 'fatigued', shaken: 'shaken', sickened: 'sickened', dazed: 'dazed', exhausted: 'exhausted', frightened: 'frightened',
  nauseated: 'nauseated', blinded: 'blinded', deafened: 'deafened', staggered: 'staggered', stunned: 'stunned', paralyzed: 'paralyzed' };
export function classRolls(c, D) {
  const cha = Math.max(0, D.abilities.cha.mod), out = { channel: [], touch: null, bomb: null, smite: null };
  const evil = /evil|\bne\b|\bce\b|\ble\b/i.test(c.alignment || '');
  for (const cl of c.classes || []) {
    const fs = classFeatures(cl), has = (k) => fs.find((f) => featureKey(f.n) === k && (f.lv || [1])[0] <= num(cl.level));
    const L = (k) => num(cl.level) + stackLevels(c, cl, k), name = classEntry(cl)?.n || cl.name || 'Class';
    if (has('channel energy') && !isPrestige(cl)) {
      const war = cl.preset === 'warpriest', lv = war ? L('channel energy') - 3 : L('channel energy');
      if (lv > 0) out.channel.push({ from: name, L: lv, dice: Math.ceil(lv / 2), dc: 10 + Math.floor(lv / 2) + cha + (D.channelDc?.total || 0), energy: evil ? 'negative' : 'positive',
        tracker: war ? /fervor/i : /channel/i, cost: war ? 2 : 1, pick: !war && !/good|\bng\b|\blg\b|\bcg\b|evil|\bne\b|\bce\b|\ble\b/i.test(c.alignment || '') });
    }
    if (has('channel positive energy')) { const lv = L('lay on hands'); out.channel.push({ from: name, L: lv, dice: Math.ceil(lv / 2), dc: 10 + Math.floor(lv / 2) + cha + (D.channelDc?.total || 0), energy: 'positive', tracker: /lay on hands/i, cost: 2 }); }
    if (has('channel negative energy')) { const lv = L('touch of corruption'); out.channel.push({ from: name, L: lv, dice: Math.ceil(lv / 2), dc: 10 + Math.floor(lv / 2) + cha + (D.channelDc?.total || 0), energy: 'negative', tracker: /touch of corruption/i, cost: 2 }); }
    if (has('lay on hands')) {
      const lv = L('lay on hands'), mercies = (cl.picks || []).filter((p) => p.k === 'mercy').map((p) => p.n);
      out.touch = { key: 'loh', name: 'Lay on Hands', from: name, L: lv, dice: Math.max(1, Math.floor(lv / 2)), heal: true, tracker: /lay on hands/i,
        mercies: mercies.map((n) => ({ n, cond: MERCY_COND[n.toLowerCase()] || '' })) };
    }
    if (has('touch of corruption')) {
      const lv = L('touch of corruption');
      out.touch = { key: 'toc', name: 'Touch of Corruption', from: name, L: lv, dice: Math.max(1, Math.floor(lv / 2)), heal: false, tracker: /touch of corruption/i,
        cruelties: (cl.picks || []).filter((p) => p.k === 'cruelty').map((p) => p.n), dc: 10 + Math.floor(lv / 2) + cha };
    }
    if (has('fervor')) {
      const lv = L('fervor');
      out.touch = out.touch || { key: 'fervor', name: 'Fervor', from: name, L: lv, dice: 1 + Math.floor(Math.max(0, lv - 2) / 3), heal: true, tracker: /fervor/i, both: true };
    }
    if (has('bomb')) {
      const lv = L('bomb'), int = D.abilities.int.mod, dice = Math.ceil(lv / 2);
      const mods = (cl.picks || []).filter((p) => BOMB_MODS[p.n.toLowerCase()]).map((p) => ({ n: p.n, ...BOMB_MODS[p.n.toLowerCase()] }));
      const ta = hasFeat(c, 'Throw Anything') || fs.some((f) => featureKey(f.n) === 'throw anything');
      out.bomb = { from: name, L: lv, dice, flat: int, splash: dice + int, dc: 10 + Math.floor(lv / 2) + int, atk: D.ranged.total + (ta ? 1 : 0), ta, mods,
        precise: (cl.picks || []).some((p) => /^precise bombs$/i.test(p.n)), tracker: /\bbombs?\b/i };
    }
    for (const [k, vs] of [['smite evil', 'evil'], ['smite good', 'good']]) if (has(k)) {
      const lv = L(k);
      out.smite = { name: k === 'smite evil' ? 'Smite Evil' : 'Smite Good', vs, hit: cha, dmg: lv, tracker: /smite/i,
        double: vs === 'evil' ? 'evil outsiders, evil dragons and undead' : 'good outsiders, good dragons and paladins' };
    }
  }
  return out;
}
// Knife Master: d8s with these, d4s with anything else.
export const KNIFE_BLADES = /dagger|kerambit|kukri|starknife/i;
export const FIREARM = /pistol|musket|rifle|blunderbuss|pepperbox|shotgun|firearm/i;
// Vital Strike feats: how many extra sets of weapon dice a single attack gets.
export const VITAL_NAMES = ['', 'Vital Strike', 'Improved Vital Strike', 'Greater Vital Strike'];
export const vitalStrike = (c) => (hasFeat(c, 'Greater Vital Strike') ? 3 : hasFeat(c, 'Improved Vital Strike') ? 2 : hasFeat(c, 'Vital Strike') ? 1 : 0);
// Weapon properties whose extra damage only counts against some foes: a chip on the roll, not part of every hit.
export const COND_PROPS = { holy: 'vs evil', unholy: 'vs good', axiomatic: 'vs chaotic', anarchic: 'vs lawful', bane: 'vs its chosen foe',
  valiant: 'vs your challenged foe', 'blood-hunting': 'vs bloodline users' };
export function condProps(props) {
  return (props || []).filter((p) => COND_PROPS[String(p.n || '').toLowerCase()]).map((p) => {
    const k = String(p.n).toLowerCase(), d = String(p.dmg || '').match(/\d+d\d+/)?.[0] || (k === 'valiant' ? '1d6' : '2d6');
    const plus = k === 'bane' || k === 'blood-hunting' ? 2 : 0;
    return { n: p.n, dice: d, flat: plus, hit: plus, vs: COND_PROPS[k] };
  });
}
// Burst weapons add energy dice on a critical hit: 1d10 (×2), 2d10 (×3), 3d10 (×4); thundering adds sonic d8s the same way.
export function critDice(props, mult) {
  return (props || []).map((p) => {
    const t = String(p.dmg || '').replace(/^\s*\d*d\d+\s*/, '');
    if (/ burst$/i.test(p.n || '') && t) return { n: p.n, dice: `${Math.max(1, mult - 1)}d10 ${t}` };
    if (/^thundering$/i.test(p.n || '')) return { n: p.n, dice: `${Math.max(1, mult - 1)}d8 sonic` };
    return null;
  }).filter(Boolean);
}
// A feature's key for switches and counters: archetype features carry the archetype's name, so they never meet the class's.
const featureId = (f) => (f.arch ? f.arch.toLowerCase() + ':' : '') + featureKey(f.n);
// ---------- Bonuses from class choices (data/choice_fx.js) ----------
// A pick's bonuses (rage powers, revelations, animal focuses ...) and those of the powers it grants by the class's level count
// as features of its class, so they reach the sheet and the switches the same way. Favored enemies and terrains (rangers)
// get a switch each: +2, and +2 more for every boost the player put on that one (p.boost; one boost per pick after the first).
const CHOICE_POWERS = {};
for (const k of Object.keys(CHOICE_FX)) { const p = k.split('|'); if (p.length === 3) (CHOICE_POWERS[`${p[0]}|${p[1]}`] ||= []).push(k); }
const FAVORED = {
  'favored enemy': { label: (n) => `Vs ${n.toLowerCase()}`,
    targets: ['attack', 'damage', 'skill.bluff', ...SKILLS.filter((s) => s.key.startsWith('k_')).map((s) => 'skill.' + s.key), 'skill.perception', 'skill.sense', 'skill.survival'] },
  'favored terrain': { label: (n) => `In ${n.toLowerCase()} terrain`, targets: ['init', 'skill.k_geography', 'skill.perception', 'skill.stealth', 'skill.survival'] },
};
export const favoredKind = (cl, k) => (cl?.preset === 'ranger' && FAVORED[k] ? FAVORED[k] : null);
// How many +2 boosts a ranger has to hand out among one kind of favored pick, and how many are placed.
export function favoredBoosts(cl, k) {
  const ps = (cl.picks || []).filter((p) => p.k === k);
  return { have: Math.max(0, ps.length - 1), placed: ps.reduce((t, p) => t + Math.max(0, Math.floor(num(p.boost))), 0) };
}
export const favoredValue = (p) => 2 + 2 * Math.max(0, Math.floor(num(p.boost)));
export function pickFeatures(cl) {
  const L = num(cl?.level), out = [];
  if (L < 1) return out;
  for (const p of cl.picks || []) {
    const fav = favoredKind(cl, p.k);
    if (fav) { out.push({ n: p.n, arch: 'pick ' + p.k, pick: p, sw: [{ n: fav.label(p.n), fx: fav.targets.map((t) => [t, favoredValue(p), 'untyped']) }] }); continue; }
    for (const key of [`${p.k}|${p.n}`, ...(CHOICE_POWERS[`${p.k}|${p.n}`] || [])]) {
      const d = CHOICE_FX[key];
      if (d && (d.lv || 0) <= L) out.push({ n: key.split('|').slice(1).pop(), arch: 'pick ' + p.k, pick: p, fx: d.fx, sw: d.sw });
    }
  }
  return out;
}
// A feature's switches with their values now; a pick's switch that adds nothing yet (an oath's aura before its level) is left out.
const featureSwitches = (c, cl, f) => (f.sw || []).map((w) => ({ w, effects: mutagenEffects(cl, w.n, c)
    || w.fx.map(([target, v, type, ab]) => ({ target, value: fxValue(c, cl, v, ab, f), type })) }))
  .filter((x) => !x.w.fx.length || !x.effects.every((e) => !e.value) || !f.pick);
// An alchemist's mutagen and cognatogen switches with the discoveries that make them stronger. Greater: +6 and +4 to two
// scores; grand: +8, +6, +4 to all three; true mutagen: +8 to all three. The score the switch names gets the biggest bonus,
// the others go in the order the player set on the greater discovery's card (pick.order, e.g. 'dex,str,con'; default as listed).
export const MUTAGENS = {
  Mutagen: { abs: ['str', 'dex', 'con'], pair: { str: 'int', dex: 'wis', con: 'cha' }, tiers: ['Greater Mutagen', 'Grand Mutagen', 'True Mutagen'] },
  Cognatogen: { abs: ['int', 'wis', 'cha'], pair: { int: 'str', wis: 'dex', cha: 'con' }, tiers: ['Greater Cognatogen', 'Grand Cognatogen'] },
};
const INSPIRING = ['Greater Inspiring Cognatogen', 'Grand Inspiring Cognatogen'];
// A master chymist's Greater and Grand Mutagen advanced mutagens (0.83) count as the discoveries: the alchemist's mutagen
// switches look at the picks of both classes.
const mutagenPicks = (cl, c) => (c?.classes?.length ? c.classes.filter((x) => x.preset === 'alchemist' || x.preset === 'master chymist') : [cl])
  .flatMap((x) => x.picks || []);
const tierOf = (cl, tiers, c) => tiers.reduce((t, n, i) => (mutagenPicks(cl, c).some((p) => p.n === n) ? i + 1 : t), 0);
export function mutagenOrder(cl, kind, c) {
  const m = MUTAGENS[kind], set = String(mutagenPicks(cl, c).find((p) => p.n === m.tiers[0])?.order || '').split(',').filter((a) => m.abs.includes(a));
  return [...new Set([...set, ...m.abs])];
}
function mutagenEffects(cl, name, c) {
  if (cl?.preset !== 'alchemist') return null;
  const e = (target, value, type = 'untyped') => ({ target, value, type });
  if (name === 'Inspiring cognatogen') {
    const t = tierOf(cl, INSPIRING, c), v = [2, 2, 4][t], pen = [-2, -4, -6][t];
    return [e('ac', v, 'dodge'), ...(t ? [e('save.ref', v)] : []), e('str', pen), e('con', pen)];
  }
  const [, kind, ab] = /^(Mutagen|Cognatogen): (\w+)$/.exec(name) || [], m = MUTAGENS[kind], main = ab?.toLowerCase();
  if (!m || !m.abs.includes(main)) return null;
  const tier = tierOf(cl, m.tiers, c), rest = mutagenOrder(cl, kind, c).filter((a) => a !== main);
  const ups = [[main, 4]], na = [2, 4, 6, 8][tier];
  if (tier === 1) ups.splice(0, 1, [main, 6], [rest[0], 4]);
  if (tier === 2) ups.splice(0, 1, [main, 8], [rest[0], 6], [rest[1], 4]);
  if (tier === 3) ups.splice(0, 1, ...m.abs.map((a) => [a, 8]));
  return [...ups.map(([a, v]) => e(a, v, 'alchemical')), ...ups.map(([a]) => e(m.pair[a], -2)), e('ac', na, 'natural')];
}
// What a pick adds, in words, for its card: '' when nothing is counted.
export function choiceSays(c, cl, p) {
  if (p.k === 'weapon group' && cl?.preset === 'fighter') {
    const v = weaponTrainingValue(cl, p);
    return v > 0 ? `${signed(v)} attack and damage with ${p.n.toLowerCase()} weapons` : '';
  }
  const mk = Object.keys(MUTAGENS).find((k) => MUTAGENS[k].tiers.includes(p.n));
  if (mk && cl?.preset === 'master chymist') cl = (c.classes || []).find((x) => x.preset === 'alchemist') || cl;   // its switches are the alchemist's
  if (mk && cl?.preset === 'alchemist') {
    const names = MUTAGENS[mk].abs.map((a) => `${mk}: ${a[0].toUpperCase()}${a.slice(1)}`);
    const has = (c.buffs || []).some((b) => b.fromClass && names.includes(b.name));
    const Ab = (a) => a[0].toUpperCase() + a.slice(1), fx = (n) => mutagenEffects(cl, n, c);
    return has ? `your ${mk.toLowerCase()} switches now give ${names.map((n) => `${n.split(': ')[1]} → ${fx(n).filter((x) => x.type === 'alchemical').map((x) => `${signed(x.value)} ${Ab(x.target)}`).join(', ')}`).join('; ')}; natural armor ${signed(fx(names[0]).at(-1).value)}` : '';
  }
  if (INSPIRING.includes(p.n) && cl?.preset === 'alchemist') return `your inspiring cognatogen switch now gives ${describeEffects(mutagenEffects(cl, 'Inspiring cognatogen', c))}`;
  const fs = pickFeatures(cl).filter((f) => f.pick === p);
  const fx = fs.flatMap((f) => (f.fx || []).map(([target, v, type, ab]) => ({ target, value: fxValue(c, cl, v, ab, f), type }))).filter((e) => e.value);
  const sw = fs.flatMap((f) => featureSwitches(c, cl, f));
  return [fx.length ? describeEffects(fx) : '', ...sw.map((x) => `switch on the Combat tab: ${lowerStart(x.w.n)} (${describeEffects(x.effects.filter((e) => e.value))})`)].filter(Boolean).join('; ');
}
// Weapon training: the group from the box at level n gets +1, and +1 more every 4 levels after (a box-less pick counts from 5).
function weaponTrainingValue(cl, p) {
  const ps = (cl.picks || []).filter((x) => x.k === 'weapon group'), m = /:(\d+)(?::\d+)?$/.exec(p.slot || '');
  const from = m ? +m[1] : 5 + 4 * ps.indexOf(p);
  return num(cl.level) >= from ? 1 + Math.floor((num(cl.level) - from) / 4) : 0;
}
const weaponGroups = (g) => String(g || '').replace(/Blades, (Heavy|Light)/g, 'Blades $1').split(/,\s*/).filter(Boolean);
function classMods(c) {
  const out = [];
  for (const cl of c.classes || []) for (const f of [...classFeatures(cl), ...pickFeatures(cl)]) for (const [target, v, type, ab] of f.fx || []) {
    out.push({ target, type, value: fxValue(c, cl, v, ab, f), label: `${cl.name} (${f.n.replace(/\s*\((ex|su|sp)\)/i, '').toLowerCase()})` });
  }
  return out;
}
// Bonus feats from class levels (fighter bonus feats and the like): one each time the feature shows up so far.
export const classBonusFeats = (c) => (c.classes || []).reduce((t, cl) => t + classFeatures(cl).reduce((n, f) => n + (f.fg
  ? f.fg.reduce((m, g) => m + g.lv.filter((x) => x <= num(cl.level)).length, 0)
  : num(f.feat) * Math.max(1, (f.lv || []).filter((x) => x <= num(cl.level)).length)), 0), 0);
// Keep the class features' switches (Effects tab) and counters (Daily tab) in step with the classes and their levels.
// A counter the player already made for the feature (same name, or the same preset) is taken over instead of doubled, and
// is only untagged, never deleted, if the class goes. A switch the player already has (same name) stops the class adding one.
// Switches that last rounds (rage, inspire courage) spend the class's rounds counter while on.
const plainName = (n) => String(n || '').toLowerCase().replace(/\s*\((ex|su|sp|rounds?)\)/g, '').trim().replace(/s$/, '');
export function syncClasses(c) {
  // Prestige spellcasting: point each advance at a fitting class until the player picks one ('none' = not used).
  for (const pc of c.classes || []) (classEntry(pc)?.pr ? classEntry(pc).adv || [] : []).forEach((a, i) => {
    pc.adv = Array.isArray(pc.adv) ? pc.adv : [];
    if (pc.adv[i] === 'none' || (c.classes || []).some((x) => x.id === pc.adv[i])) return;
    pc.adv[i] = advanceChoices(c, a.kind).find((x) => !pc.adv.includes(x.id))?.id || '';
  });
  const sw = [], uses = [];
  for (const cl of c.classes || []) for (const f of [...classFeatures(cl), ...pickFeatures(cl)]) {
    for (const { w, effects } of featureSwitches(c, cl, f)) sw.push({ key: `${cl.id}|${featureId(f)}|${w.n}`, cl, f, w, effects });
    if (f.uses) uses.push({ key: `${cl.id}|${featureId(f)}`, cl, f });
  }
  c.trackers = c.trackers.filter((t) => !t.fromClass || uses.some((x) => x.key === t.fromClass) || t.adopted);
  for (const t of c.trackers) if (t.fromClass && t.adopted && !uses.some((x) => x.key === t.fromClass)) { delete t.fromClass; delete t.adopted; }
  for (const { key, cl, f } of uses) {
    if (c.trackers.some((t) => t.fromClass === key)) continue;
    const mine = c.trackers.find((t) => !t.fromClass && !t.fromRace && (plainName(t.name) === plainName(f.n)
      || (t.key && TRACKER_PRESETS[t.key]?.cls === cl.preset && plainName(TRACKER_PRESETS[t.key].name) === plainName(f.n))));
    if (mine) { mine.fromClass = key; mine.adopted = true; if (!mine.classId) mine.classId = cl.id; continue; }
    const u = f.uses;
    c.trackers.push({ ...newTracker(c), name: f.n.replace(/\s*\((ex|su|sp)\)/i, '') + (u.rounds ? ' (rounds)' : ''), base: u.base, ability: u.ability || '',
      perLevel: u.perLevel, ...(u.at ? { at: u.at } : {}), classId: cl.id, notes: f.s || '', fromClass: key });
  }
  // The rounds counter a switch spends: its own feature's, or for a bard's inspire performances, bardic performance.
  const roundsFor = (cl, f) => {
    const own = f.uses?.rounds ? `${cl.id}|${featureId(f)}` : /^inspire/i.test(f.n)
      ? uses.find((x) => x.cl === cl && x.f.uses.rounds && /performance/i.test(x.f.n))?.key : '';
    return own ? c.trackers.find((t) => t.fromClass === own)?.id || '' : '';
  };
  // Two features of one class with a switch of the same name (a master chymist's Brutality and Burly both say "Mutagenic
  // form") make one switch with both their effects (0.83); it keeps the first one's key.
  const what = (cl, f) => (f.pick ? `${f.n} (${choiceName(f.pick.k).toLowerCase()})` : f.n.replace(/\s*\((ex|su|sp)\)/i, ''));
  const merged = [];
  for (const x of sw) {
    const same = merged.find((y) => y.cl === x.cl && y.w.n === x.w.n);
    if (same) { same.effects = [...same.effects, ...x.effects]; same.from.push(what(x.cl, x.f)); } else merged.push({ ...x, from: [what(x.cl, x.f)] });
  }
  c.buffs = c.buffs.filter((b) => !b.fromClass || merged.some((x) => x.key === b.fromClass));
  for (const { key, cl, f, w, effects, from } of merged) {
    const b = c.buffs.find((x) => x.fromClass === key), notes = `${cl.name}: ${from.join(', ')}`;
    if (b) { b.effects = effects; if (b.notes?.startsWith(`${cl.name}: `)) b.notes = notes; continue; }
    if (c.buffs.some((x) => !x.fromClass && [w.n, f.n].some((n) => plainName(x.name) === plainName(n)))) continue;
    c.buffs.push({ id: uid(), preset: 'custom', name: w.n, active: false, rounds: '', trackerId: roundsFor(cl, f), cl: '', durRounds: '', effects,
      notes, fromClass: key });
  }
  syncMonk(c);
}

// ---------- Archetypes ----------
// A class keeps the archetypes picked for it in cl.arch, copied from the archetype list (data/archetypes.js) so the sheet
// doesn't need the list: { k, n, src, u, s, rep [{ n, at, alt }], repText, features, and class changes (csAdd, csRem, wp,
// prof, unprof weapons lost, spd, ranks) on the archetype or on its features }.
const ARCH_KEEP = ['k', 'n', 'c', 'src', 'u', 'race', 's', 'rep', 'repText', 'csAdd', 'csRem', 'wp', 'prof', 'unprof', 'spd', 'ranks', 'features'];
export function archFromEntry(e) {
  const a = {};
  for (const k of ARCH_KEEP) if (e[k] !== undefined) a[k] = JSON.parse(JSON.stringify(e[k]));
  a.rep = a.rep || []; a.features = a.features || [];
  return a;
}
// Every class feature an archetype on this class replaces or changes: { feature name: [{ a archetype, at levels, alt }] }.
export function archChanges(cl) {
  const m = {};
  for (const a of cl?.arch || []) for (const r of a.rep || []) (m[r.n] = m[r.n] || []).push({ a: a.n, at: r.at || null, alt: !!r.alt });
  return m;
}
// Two archetypes on one class that replace or change the same feature (at the same levels) clash. The app allows it,
// since a GM may approve the pairing, but flags it.
export function archClashes(cl) {
  const out = [];
  for (const [n, list] of Object.entries(archChanges(cl))) {
    const names = [...new Set(list.map((x) => x.a))];
    if (names.length < 2) continue;
    const overlap = list.some((x, i) => list.some((y, j) => j > i && x.a !== y.a && (!x.at || !y.at || x.at.some((l) => y.at.includes(l)))));
    if (overlap) out.push({ n, a: names });
  }
  return out;
}
// An archetype for the original class put on its unchained version (0.85): allowed, but flagged when it replaces or changes
// a feature the unchained class doesn't have; the GM decides whether it still works. Danger sense counts as trap sense.
const UNCHAINED_SAME = { 'trap sense': 'danger sense' };
// Archetypes a class can take (0.87): its own, and for an unchained class the original class's too, unless the unchained
// class has its own version (the unchained summoner's Leshy Caller). list: the whole archetype list.
export const archFits = (e, preset, list) => e.c === preset
  || (isUnchained(preset) && e.c === baseClass(preset) && !(list || []).some((x) => x.c === preset && x.n === e.n));
export function archMissing(cl, e) {
  if (!isUnchained(cl?.preset)) return [];
  const have = new Set((classEntry(cl)?.features || []).filter((f) => !f.opt).map((f) => featureKey(f.n)));
  return [...new Set((e.rep || []).map((r) => r.n).filter((n) => { const k = featureKey(n); return !have.has(k) && !have.has(UNCHAINED_SAME[k]); }))];
}
// The archetype list entries this archetype would clash with on this class.
export function archClashWith(cl, e) {
  const mine = new Map((e.rep || []).map((r) => [r.n, r]));
  return (cl?.arch || []).filter((a) => a.k !== e.k && (a.rep || []).some((r) => {
    const x = mine.get(r.n);
    return x && (!x.at || !r.at || x.at.some((l) => r.at.includes(l)));
  })).map((a) => ({ a: a.n, n: (a.rep || []).filter((r) => mine.has(r.n)).map((r) => r.n) }));
}
// Class changes from the archetypes (on the archetype or on one of its features the class has reached).
const archBits = (cl, k) => (cl?.arch || []).flatMap((a) => [a[k], ...(a.features || []).filter((f) => (f.lv?.[0] || 1) <= num(cl.level)).map((f) => f[k])]).filter((x) => x !== undefined);
export function classSkillsOf(cl) {
  const p = CLASSES[cl?.preset];
  if (!p) return Array.isArray(cl?.cs) ? cl.cs : [];
  const rem = new Set(archBits(cl, 'csRem').flat());
  return [...new Set([...p.skills.filter((k) => !rem.has(k)), ...archBits(cl, 'csAdd').flat()])];
}
const archRanks = (cl) => { const r = archBits(cl, 'ranks'); return r.length ? num(r[r.length - 1]) : null; };
const archSpd = (cl) => archBits(cl, 'spd').reduce((t, x) => t + num(x), 0);

// ---------- Prestige classes ----------
// A prestige class (pr in the class list) has requirements (req [{ n, t, chk }]), its own save table, and usually adds caster
// levels to a class the character already casts with: adv [{ kind arcane|divine|alchemist|any, lv levels }] in the list, and
// cl.adv [class id per entry] on the sheet (filled in with the first fitting class until the player picks).
export const isPrestige = (cl) => !!classEntry(cl)?.pr;
const ARCANE = new Set('wizard sorcerer bard magus witch summoner arcanist bloodrager skald'.split(' '));
const DIVINE = new Set('cleric druid oracle paladin ranger inquisitor warpriest shaman hunter antipaladin'.split(' '));
// arcane | divine | alchemist, or '' when the app can't tell (a custom class).
export function castKind(cl) {
  const p = cl?.preset;
  return ARCANE.has(p) ? 'arcane' : DIVINE.has(p) ? 'divine' : p === 'alchemist' || p === 'investigator' ? 'alchemist' : '';
}
// The classes a prestige class's spellcasting can advance: casting classes of the right kind (custom classes with a spell list
// count for any kind, since the app can't tell).
export function advanceChoices(c, kind) {
  return (c.classes || []).filter((x) => !isPrestige(x) && (CASTER_DEFAULTS[x.preset] || (c.casters || []).some((k) => k.classId === x.id))
    && (castKind(x) === '' || (kind === 'any' ? castKind(x) !== 'alchemist' : castKind(x) === kind)));
}
// Caster levels the prestige classes add to this class so far.
export const advanceFor = (c, cls) => (c.classes || []).reduce((t, pc) => {
  const adv = classEntry(pc)?.pr ? classEntry(pc).adv || [] : [];
  return t + adv.reduce((n, a, i) => n + ((pc.adv || [])[i] === cls.id ? a.lv.filter((l) => l <= num(pc.level)).length : 0), 0);
}, 0);
// The level a class casts at: its own level plus prestige advances.
export const spellLevelOf = (c, cls) => num(cls?.level) + (cls ? advanceFor(c, cls) : 0);
// Prestige levels that stack with one of this class's features ("stack barbarian:rage", or "*:channel" for any class).
// ---------- For your allies (0.84) ----------
// What the character's class features and class choices give allies (data/ally_fx.js), at their class levels: reminders,
// never added to the sheet. Each row: { key, n, cls, w: 'always'|'use'|'on'|'off', r, t }; a switch row is 'on' while that
// switch of yours is on, else 'off' (used when you turn it on). One row per name: a banner from two classes shows once, at
// the higher level (a battle herald's levels add to a cavalier's).
// Sorted: on now, then always, then when you use it.
const allyAt = (v, L) => (Array.isArray(v) ? v[Math.min(20, Math.max(1, L)) - 1] : v);
export function allyReminders(c) {
  const byName = new Map();
  const row = (key, n, cl, L) => {
    const d = ALLY_FX[key], t = d && allyAt(d.t, L), was = byName.get(n.toLowerCase());
    if (!t || (was && was.L >= L)) return;
    let w = d.w;
    if (w.startsWith('sw:')) { const s = w.slice(3).toLowerCase(); w = (c.buffs || []).some((b) => b.active && plainName(b.name) === plainName(s)) ? 'on' : 'off'; }
    byName.set(n.toLowerCase(), { key, n, cls: cl.name, w, r: allyAt(d.r, L), t, L });
  };
  for (const cl of c.classes || []) {
    const e = classEntry(cl), L = num(cl.level);
    if (!e || L < 1) continue;
    for (const f of classFeatures(cl)) row(`${f.arch ? '' : e.n}|${f.n}`, f.n.replace(/\s*\((ex|su|sp)\)/i, ''), cl, L + stackLevels(c, cl, f.n));
    for (const p of cl.picks || []) {
      row(`${p.k}|${p.n}`, p.n, cl, L);
      for (const key of Object.keys(ALLY_FX)) if (key.startsWith(`${p.k}|${p.n}|`) && (ALLY_FX[key].lv || 1) <= L) row(key, key.split('|')[2], cl, L);
    }
  }
  // What's in effect first: switches on now, then what's always on, then what you use.
  const rank = { on: 0, always: 1 };
  return [...byName.values()].map(({ L, ...a }) => a).sort((a, b) => (rank[a.w] ?? 2) - (rank[b.w] ?? 2));
}
// ---------- Party (0.85) ----------
// Can this buff be shared with the party? Spells (not the personal ones), Inspire Courage, your own custom effects, and a
// class switch that has a "while it's on" row in For your allies (a bard's performances, a herald's commands). A buff
// someone shared with you isn't passed on.
const PERSONAL = new Set(['shield', 'divineFavor']);
export function shareable(c, b) {
  if (!b || b.party) return false;
  const p = PRESETS[b.preset];
  if (p) return (p.group === 'Spells' && !PERSONAL.has(b.preset)) || b.preset === 'inspireCourage';
  if (!b.fromClass) return true;
  return Object.values(ALLY_FX).some((d) => d.w.startsWith('sw:') && plainName(d.w.slice(3)) === plainName(b.name));
}
export function stackLevels(c, cl, name) {
  const k = featureKey(name);
  return (c.classes || []).reduce((t, pc) => t + (pc !== cl && isPrestige(pc) && classFeatures(pc).some((g) => (g.stack || []).some((s) => {
    const [cls, f] = s.split(':');
    return (cls === '*' || cls === baseClass(cl.preset)) && k.startsWith(f);
  })) ? num(pc.level) : 0), 0);
}
// The options a class chooses from (defensive powers, mutagen discoveries): opt features, kept out of the feature list.
// A master chymist's advanced mutagens (0.83) and a battle herald's commands (0.84) are picked like other class choices,
// so they aren't listed as options.
export const classOptions = (cl) => (/^(master chymist|battle herald|monk \(unchained\))$/.test(cl?.preset) ? [] : (classEntry(cl)?.features || []).filter((f) => f.opt));
// Each requirement with ok / no / ? (the app can't check it, or can't tell) and what's missing.
export function prestigeReqs(c, D, cl) {
  const e = classEntry(cl);
  if (!e?.pr) return [];
  const others = (c.classes || []).filter((x) => x !== cl);
  const feats = others.flatMap((x) => classFeatures(x).map((f) => featureKey(f.n)));
  const one = (it) => {
    let m;
    if ((m = /^bab (\d+)$/.exec(it))) { const have = D.bab.total - babFor(cl.bab, num(cl.level)); return have >= +m[1] ? ['ok'] : ['no', `BAB +${m[1]} (you have ${signed(have)})`]; }
    if ((m = /^ranks2 knowledge (\d+)$/.exec(it))) {
      const n = (c.skills || []).filter((s) => /^k_/.test(s.key) && num(s.ranks) >= +m[1]).length;
      return n >= 2 ? ['ok'] : ['no', `two Knowledge skills at ${m[1]} ranks (you have ${n})`];
    }
    if ((m = /^ranks (.+) (\d+)$/.exec(it))) {
      const have = skillRanks(c, m[1]);
      return have == null ? ['?'] : have >= +m[2] ? ['ok'] : ['no', `${m[1]} ${m[2]} ranks (you have ${have})`];
    }
    if ((m = /^feat (.+)$/.exec(it))) { const alts = m[1].split(' or '); return alts.some((n) => hasFeat(c, n)) ? ['ok'] : ['no', m[1]]; }
    if ((m = /^cast (\w+) (\d)$/.exec(it))) {
      const [, kind, L] = m;
      const can = (c.casters || []).filter((k) => casterStats(k, c, D).levels[+L]?.perDay > 0).map((k) => castKind(others.find((x) => x.id === k.classId)));
      if (can.some((x) => x && (kind === 'any' ? x !== 'alchemist' : x === kind))) return ['ok'];
      return can.some((x) => x === '') ? ['?'] : ['no', `${kind === 'alchemist' ? 'extracts' : kind === 'any' ? 'spells' : kind + ' spells'} of level ${L}`];
    }
    if (it === 'prof martial') return weaponProfs(c).groups.includes('martial') ? ['ok'] : ['no', 'all martial weapons'];
    if ((m = /^feature (.+)$/.exec(it))) return feats.some((k) => k.includes(m[1])) ? ['ok'] : ['no', `${m[1]} (class feature)`];
    if ((m = /^lang (.+)$/.exec(it))) return new RegExp(m[1], 'i').test(`${c.raceInfo?.lang || ''} ${c.raceInfo?.langMore || ''} ${c.languages || ''} ${traitLanguages(c).join(' ')}`) ? ['ok'] : ['?'];
    return ['?'];
  };
  return (e.req || []).map((r) => {
    if (!r.chk?.length) return { ...r, st: '?', miss: [] };
    const res = r.chk.map(one), miss = res.filter((x) => x[0] === 'no').map((x) => x[1]);
    return { ...r, st: miss.length ? 'no' : res.some((x) => x[0] === '?') ? '?' : 'ok', miss };
  });
}

// ---------- Favored class ----------
// Each class counts the favored class bonuses taken in it: hp (+1 HP), skill (+1 skill rank), alt (the race's option; pick
// says which when the race has more than one for the class). The race option's bonus or extra uses are worked out here.
export const newFc = () => ({ hp: 0, skill: 0, alt: 0, pick: 0 });
export const fcTaken = (cl) => num(cl?.fc?.hp) + num(cl?.fc?.skill) + num(cl?.fc?.alt);
export function fcOptions(c, cl) {
  const e = classEntry(cl), r = c?.raceInfo?.n;
  if (e?.pr) return [];
  return (e && r && e.fco?.[r]) || [];
}
export const fcOption = (c, cl) => { const o = fcOptions(c, cl); return o[Math.min(o.length - 1, num(cl?.fc?.pick))] || null; };
// What the race option adds after being taken n times: a for every d picks (speed counts in whole 5 ft steps).
export function fcAmount(o, n) {
  const v = Math.floor(num(n) * num(o.a) / Math.max(1, num(o.d)));
  return o.t === 'speed' ? Math.floor(v / 5) * 5 : v;
}
function favoredMods(c) {
  const out = [];
  for (const cl of c.classes || []) {
    const o = fcOption(c, cl);
    if (o?.t && num(cl.fc?.alt)) out.push({ target: o.t, type: o.y, value: fcAmount(o, cl.fc.alt), label: `${cl.name} favored class` });
  }
  return out;
}
// Extra uses for a class counter from its favored class option (a monk's +1/4 ki point, say).
export function favoredUses(c, t) {
  if (!t.fromClass) return 0;
  const [id, key] = t.fromClass.split('|');
  const cl = (c.classes || []).find((x) => x.id === id), o = fcOption(c, cl);
  return o?.f && featureKey(o.f) === key ? fcAmount(o, cl.fc.alt) : 0;
}

// ---------- Races ----------
// c.raceInfo: the race picked from the list (data/races.js), kept on the sheet so it doesn't need the list.
// { n, u, ab: { con: 2, ... } or 'any' (+2 to one ability: pick, and pick2 with Dual Talent), size, speed, steady (armor and
//   load never slow it), lang, langMore, traits: [{ n, s, fx: [[target, value, type]], sw: [{ n, fx }], uses, prof: [], ranks,
//   feat, alt (an alternate trait), rep (the traits it replaces), off (replaced by an alternate) }] }
// What a trait does: fx always-on bonuses, sw switches on the Effects tab, uses a daily counter, prof weapon proficiencies,
// ranks extra skill ranks per level, feat bonus feats.
export const traitKey = (n) => String(n || '').toLowerCase().replace(/\s*\((ex|su|sp)\)/g, '').trim();
const cleanFx = (l) => (Array.isArray(l) ? l.filter((x) => Array.isArray(x) && typeof x[0] === 'string').map(([t, v, y]) => [t, num(v), y || 'untyped']) : []);
export function newTrait(e, alt = false) {
  const t = { n: String(e.n || 'Trait'), s: String(e.s || ''), fx: cleanFx(e.fx),
    sw: Array.isArray(e.sw) ? e.sw.filter((w) => w && w.n).map((w) => ({ n: String(w.n), fx: cleanFx(w.fx) })) : [],
    uses: num(e.uses), prof: Array.isArray(e.prof) ? e.prof.map(String) : [], ranks: num(e.ranks), feat: num(e.feat) };
  if (alt || e.alt) { t.alt = true; t.rep = Array.isArray(e.rep) ? e.rep.map(String) : []; }
  if (e.off) t.off = true;
  return t;
}
export function raceFromEntry(e) {
  return { n: e.n, u: e.u || '', ab: e.ab === 'any' ? 'any' : { ...(e.ab || {}) }, pick: '', pick2: '', size: e.size || 'M',
    speed: num(e.speed) || 30, steady: !!e.steady, lang: e.lang || '', langMore: e.langMore || '', traits: (e.traits || []).map((t) => newTrait(t)) };
}
export const raceTraits = (c) => (c.raceInfo?.traits || []).filter((t) => !t.off);
const hasTrait = (c, n) => raceTraits(c).some((t) => traitKey(t.n) === traitKey(n));
// Ability adjustments from the race, e.g. { con: 2, wis: 2, cha: -2 }.
export function raceAb(c) {
  const r = c.raceInfo, out = {};
  if (!r) return out;
  if (r.ab === 'any') {
    if (ABILITIES.includes(r.pick)) out[r.pick] = 2;
    if (hasTrait(c, 'Dual Talent') && ABILITIES.includes(r.pick2) && r.pick2 !== r.pick) out[r.pick2] = 2;
  } else for (const [a, v] of Object.entries(r.ab || {})) if (ABILITIES.includes(a)) out[a] = num(v);
  return out;
}
// An ability score before effects: base + race + item (what prerequisites and skill ranks look at).
// An ability score without spells, conditions or other switches: what uses a day go by. A worn headband or belt, the
// Item bonus box, racial, class and trait bonuses count; a bull's strength or a rage doesn't.
export function steadyScore(c, a) {
  const level = (c.classes || []).reduce((t, cl) => t + Math.max(0, num(cl.level)), 0);
  const ms = [...collectMods(c), ...featMods(c, level), ...raceMods(c), ...traitMods(c), ...classMods(c), ...favoredMods(c), ...itemMods(c),
    ...(c.pet?.calc?.mods || [])].filter((m) => m.target === a);
  return combine([base('Base score', num(c.abilities[a]?.base)), fixed('Race', num(raceAb(c)[a])), ...ms]).total;
}
export const abilityBase = (c, a) => num(c.abilities[a]?.base) + num(raceAb(c)[a]) + num(c.abilities[a]?.enh);
// Always-on racial bonuses, labeled with the trait.
function raceMods(c) {
  const out = [];
  for (const t of raceTraits(c)) for (const [target, value, type] of t.fx) out.push({ target, type, value, label: `${c.raceInfo.n} (${t.n.toLowerCase()})` });
  return out;
}
// Swap an alternate trait in (it switches off the traits it replaces) or out (they come back).
export function swapTrait(c, entry, on) {
  const r = c.raceInfo;
  if (!r) return;
  const key = traitKey(entry.n), reps = (entry.rep || []).map(traitKey);
  r.traits = r.traits.filter((t) => traitKey(t.n) !== key);
  if (on) r.traits.push(newTrait(entry, true));
  // A standard trait is off while any alternate that replaces it is in.
  const out = new Set(r.traits.filter((t) => t.alt).flatMap((t) => t.rep.map(traitKey)));
  for (const t of r.traits) if (!t.alt) { if (out.has(traitKey(t.n))) t.off = true; else delete t.off; }
  if (r.ab === 'any' && out.has(traitKey('+2 to One Ability Score')) && !hasTrait(c, 'Dual Talent')) r.pick = '';
  syncRace(c);
  return reps;
}
// Keep the race's switches (Effects tab) and daily counters (Daily tab) in step with its traits.
export function syncRace(c) {
  const traits = raceTraits(c);
  const wantSw = traits.flatMap((t) => t.sw.map((w) => ({ key: `${traitKey(t.n)}|${w.n}`, t, w })));
  c.buffs = c.buffs.filter((b) => !b.fromRace || wantSw.some((x) => x.key === b.fromRace));
  for (const { key, t, w } of wantSw) if (!c.buffs.some((b) => b.fromRace === key)) {
    c.buffs.push({ id: uid(), preset: 'custom', name: w.n, active: false, rounds: '', trackerId: '', cl: '', durRounds: '',
      effects: w.fx.map(([target, value, type]) => ({ target, value, type })), notes: `${c.raceInfo.n}: ${t.n}`, fromRace: key });
  }
  const wantUse = traits.filter((t) => t.uses > 0);
  c.trackers = c.trackers.filter((k) => !k.fromRace || wantUse.some((t) => traitKey(t.n) === k.fromRace));
  for (const t of wantUse) if (!c.trackers.some((k) => k.fromRace === traitKey(t.n))) {
    c.trackers.push({ ...newTracker(c), name: t.n.replace(/\s*\((ex|su|sp)\)/i, ''), base: t.uses, notes: t.s, fromRace: traitKey(t.n) });
  }
}
// Put a race on the character: size and speed come from it; switches and counters from its traits.
// included: the typed-in scores already have the race's adjustments, so take them back out of the base scores.
export function setRace(c, info, included = false) {
  c.raceInfo = info;
  c.race = info ? info.n : c.race;
  if (info) { c.size = info.size; c.speed.base = info.speed; }
  if (info && included) for (const [a, v] of Object.entries(raceAb(c))) c.abilities[a].base = num(c.abilities[a].base) - v;
  syncRace(c);
}
// ---- Character traits (Ultimate Campaign): two at 1st level, from different categories; each drawback allows one more.
// A sheet trait is a copy of its list entry: { id, n, c (category), req, s, u, fx, sw, uses, cs (class skills), prof, notes }.
export const TRAIT_CATS = { combat: 'Combat', faith: 'Faith', magic: 'Magic', social: 'Social', race: 'Race', region: 'Regional',
  religion: 'Religion', campaign: 'Campaign', drawback: 'Drawback' };
export function charTrait(e) {
  return { ...newTrait(e), n: String(e.n || ''), id: e.id || uid(), c: TRAIT_CATS[e.c] ? e.c : '', req: String(e.req || ''), u: String(e.u || ''),
    cs: Array.isArray(e.cs) ? e.cs.map(String) : [], notes: String(e.notes || ''),
    ...(e.ch && typeof e.ch === 'object' ? { ch: traitChoiceSpec(e.ch), pick: String(e.pick || '') } : {}) };
}
// A trait's choice: skill (one of opts gets +v, becomes a class skill (cs) or uses ability ab), opt (one of several
// bonuses), class (+cl caster level for one class, never above your Hit Dice), text (only noted), race (Adopted).
function traitChoiceSpec(ch) {
  const o = { k: String(ch.k || 'text') };
  if (o.k === 'skill') Object.assign(o, { opts: (ch.opts || []).map(String), v: num(ch.v), y: ch.y || 'trait', cs: !!ch.cs, ab: ABILITIES.includes(ch.ab) ? ch.ab : '' });
  if (o.k === 'opt') o.opts = (ch.opts || []).map((x) => ({ n: String(x.n || ''), fx: cleanFx(x.fx), sw: Array.isArray(x.sw) ? x.sw.map((w) => ({ n: String(w.n), fx: cleanFx(w.fx) })) : [] }));
  if (o.k === 'class') o.cl = num(ch.cl);
  if (o.k === 'text') o.n = String(ch.n || 'Which one?');
  return o;
}
// The sheet's skills a skill choice can land on (every Craft, Perform or Profession the character has, for those).
export const traitSkillOpts = (c, t) => (t.ch?.k === 'skill' ? (c.skills || []).filter((s) => t.ch.opts.includes(s.key)) : []);
export const traitPickedSkill = (c, t) => (t.ch?.k === 'skill' && t.pick ? traitSkillOpts(c, t).find((s) => skillChoice(s).toLowerCase() === t.pick.toLowerCase()) || null : null);
export const traitPickedOpt = (t) => (t.ch?.k === 'opt' && t.pick ? t.ch.opts.find((o) => o.n === t.pick) || null : null);
// A skill's ability when a trait (Wisdom in the Flesh) swaps it.
const traitSkillAbility = (c, e) => (c.traits || []).find((t) => t.ch?.ab && traitPickedSkill(c, t)?.id === e.id)?.ch.ab || '';
// Extra caster levels for one class from traits (Magical Knack), before the Hit Dice cap.
export const traitCasterBonus = (c, cls) => Math.max(0, ...(c.traits || []).filter((t) => t.ch?.k === 'class' && t.pick && t.pick === cls?.id).map((t) => t.ch.cl));
export const charTraits = (c) => (c.traits || []).filter((t) => t.c !== 'drawback');
export const drawbacks = (c) => (c.traits || []).filter((t) => t.c === 'drawback');
// Knowing the Enemy (0.89.4): +1 trait on the Knowledge skill for your first favored enemy, and it's a class skill.
// The skill for each creature type is the Core Rulebook's Knowledge table.
const ENEMY_KNOW = [[/^(aberration|ooze)/i, 'k_dungeoneering'], [/^(construct|dragon|magical beast)/i, 'k_arcana'], [/^humanoid/i, 'k_local'],
  [/^(animal|fey|monstrous humanoid|plant|vermin)/i, 'k_nature'], [/^outsider/i, 'k_planes'], [/^undead/i, 'k_religion']];
export const firstFavoredEnemy = (c) => (c.classes || []).flatMap((cl) => (cl.picks || []).filter((p) => p.k === 'favored enemy' && String(p.n || '').trim()))[0]?.n || '';
export const enemyKnowledge = (n) => ENEMY_KNOW.find(([re]) => re.test(String(n || '').trim()))?.[1] || '';
export const knowingEnemySkill = (c) => ((c.traits || []).some((t) => traitKey(t.n) === 'knowing the enemy') ? enemyKnowledge(firstFavoredEnemy(c)) : '');
// Languages a trait gave you (Unintentional Linguist's pick).
export const traitLanguages = (c) => (c.traits || []).filter((t) => traitKey(t.n) === 'unintentional linguist' && t.pick).map((t) => t.pick);
export const traitSlots = (c) => 2 + drawbacks(c).length;
// Adopted (0.89.4): the race trait it lets you take comes free, on top of your usual traits: the first race trait in the list.
export const adoptedFree = (c) => (charTraits(c).some((t) => traitKey(t.n) === 'adopted') ? charTraits(c).find((t) => t.c === 'race') || null : null);
const raceName = (c) => String(c.raceInfo?.n || c.race || '').trim().toLowerCase();
// What doesn't fit the usual rules, per trait id: [text]. Allowed anyway; the app shows ▲.
export function traitFlags(c) {
  const out = {}, flag = (t, m) => (out[t.id] = out[t.id] || []).push(m);
  const list = charTraits(c), slots = traitSlots(c), adoption = list.find((t) => traitKey(t.n) === 'adopted'), free = adoptedFree(c);
  // Half-elves count as elves and humans for race traits too (and half-orcs, drow, duergar, svirfneblin likewise), as for feats;
  // so does the adoptive race.
  const adoptive = String(adoption?.pick || '').trim().toLowerCase();
  const races = [...(raceName(c) ? raceCountsAs(c) : []), ...(adoptive ? countsAsName(adoptive) : [])];
  let n = 0;
  list.forEach((t, i) => {
    if (t !== free && n++ >= slots) flag(t, `More traits than you get (${slots}${slots > 2 ? `: 2 + ${slots - 2} for drawbacks` : ''})`);
    if (t.c && list.slice(0, i).some((x) => x.c === t.c)) flag(t, `Another ${TRAIT_CATS[t.c]} trait: traits usually come from different categories`);
    const r = t.req.toLowerCase();
    if (t.c === 'race' && r && r !== 'any' && raceName(c) && !(adoption && !adoption.pick) && !r.split(/\s+or\s+|,\s*/).some((x) => races.includes(x))) flag(t, `For ${t.req} characters`);
    if (t.c === 'religion' && r && String(c.deity || '').trim() && !String(c.deity).toLowerCase().includes(r)) flag(t, `For followers of ${t.req} (your deity: ${c.deity})`);
  });
  return out;
}
function traitMods(c) {
  return (c.traits || []).flatMap((t) => {
    const label = `${t.c === 'drawback' ? 'Drawback' : 'Trait'} (${t.n})`, sk = traitPickedSkill(c, t);
    const ke = traitKey(t.n) === 'knowing the enemy' && knowingEnemySkill(c);
    return [...t.fx, ...(traitPickedOpt(t)?.fx || [])].map(([target, value, type]) => ({ target, type, value, label }))
      .concat(sk && t.ch.v ? [{ target: 'skill#' + sk.id, type: t.ch.y, value: t.ch.v, label }] : [])
      .concat(ke ? [{ target: 'skill.' + ke, type: 'trait', value: 1, label }] : []);
  });
}
// Keep the traits' switches (Effects tab) and daily counters (Daily tab) in step with the traits taken.
export function syncTraits(c) {
  const all = c.traits || [];
  const wantSw = all.flatMap((t) => [...t.sw, ...(traitPickedOpt(t)?.sw || [])].map((w) => ({ key: `${t.id}|${w.n}`, t, w })));
  c.buffs = c.buffs.filter((b) => !b.fromTrait || wantSw.some((x) => x.key === b.fromTrait));
  for (const { key, t, w } of wantSw) if (!c.buffs.some((b) => b.fromTrait === key)) {
    c.buffs.push({ id: uid(), preset: 'custom', name: w.n, active: false, rounds: '', trackerId: '', cl: '', durRounds: '',
      effects: w.fx.map(([target, value, type]) => ({ target, value, type })), notes: `Trait: ${t.n}`, fromTrait: key });
  }
  const wantUse = all.filter((t) => t.uses > 0);
  c.trackers = c.trackers.filter((k) => !k.fromTrait || wantUse.some((t) => t.id === k.fromTrait));
  for (const t of wantUse) if (!c.trackers.some((k) => k.fromTrait === t.id)) {
    c.trackers.push({ ...newTracker(c), name: t.n, base: t.uses, notes: t.s, fromTrait: t.id });
  }
}
// Counters made from the rules text (0.57): everything the character has whose text gives uses a day (data/text/uses.js
// from tools/ship_rules.py: feats, traits, racial traits, class and archetype features, class choices and their powers
// once the class level reaches them) gets a counter marked fromRule. Hand-made counts come first: a class feature, trait
// or racial trait that already has a counter (fromClass, fromTrait, fromRace) is skipped, and a counter the player made
// with the same name is taken over (adopted) instead of doubled. Deleting one records it in c.usesOff, so it stays gone.
export function ruleThingsFor(c, U) {
  // Each: { key, n, u (uses a day), a (action), s (save), d (DC: ability key or number), kind (where from), classId }.
  const out = [], k = traitKey;
  if (!U) return out;
  const add = (key, n, x, kind, classId = '') => { if (x) out.push({ key, n: String(n).replace(/\s*\((ex|su|sp)(\s+or\s+(ex|su|sp))?\)/i, ''), u: x.u || null, a: x.a || '', s: x.s || '', d: x.d ?? '', kind, classId }); };
  for (const f of c.feats || []) add(`feat:${k(f.name)}`, f.name, U.feat?.[k(f.name)], 'Feat');
  for (const t of c.traits || []) add(`trait:${k(t.n)}`, t.n, U.trait?.[k(t.n)] && { ...U.trait[k(t.n)], u: t.uses ? null : U.trait[k(t.n)].u }, 'Trait');
  for (const t of raceTraits(c)) { const x = U.race?.[`${k(c.raceInfo?.n)}|${k(t.n)}`]; add(`race:${k(t.n)}`, t.n, x && { ...x, u: t.uses ? null : x.u }, `${c.raceInfo.n} racial trait`); }
  for (const cl of c.classes || []) {
    const cname = classEntry(cl)?.n || cl.name || '', L = num(cl.level);
    for (const f of classFeatures(cl)) {
      const x = f.arch ? U.af?.[`${cl.preset}|${k(f.arch)}|${k(f.n)}`] : U.cf?.[`${k(cname)}|${k(f.n)}`];
      add(`cf:${cl.id}|${k(f.n)}`, f.n, x && { ...x, u: f.uses ? null : x.u }, `${cl.name || cname}${f.arch ? ` (${f.arch})` : ''} class feature`, cl.id);
    }
    for (const p of cl.picks || []) {
      if (!p.k || !p.n) continue;
      // A domain, bloodline or school counts its powers one by one; its own line only stands in when it has none.
      const pw = U.pw?.[`${p.k}|${k(p.n)}`];
      if (!pw) add(`ch:${cl.id}|${p.k}|${k(p.n)}`, p.n, U.ch?.[`${p.k}|${k(p.n)}`], `${cl.name || cname} ${p.k}`, cl.id);
      for (const [pn, [x, lv, name]] of Object.entries(pw || {})) {
        if (num(lv) <= L) add(`pw:${cl.id}|${p.k}|${k(p.n)}|${pn}`, name || pn, x, `${p.n} ${p.k.replace(/^druid /, '')}`, cl.id);
      }
    }
  }
  return out;
}
// A count that only starts at a later level (none at 1st, one at 5th) waits for it.
export const ruleUsesFor = (c, U) => ruleThingsFor(c, U).filter((w) => w.u && !(w.u.base === 0 && !w.u.ability && !w.u.perLevel && w.u.at?.length
  && num((c.classes || []).find((x) => x.id === w.classId)?.level) < w.u.at[0]));
// The save DC of something from the rules text: a number, or 10 + half the level (its class's, or the character's) + an ability.
export function ruleDc(c, w) {
  if (typeof w.d === 'number') return w.d;
  if (!ABILITIES.includes(w.d)) return null;
  const cl = (c.classes || []).find((x) => x.id === w.classId), lvl = cl ? num(cl.level) : (c.classes || []).reduce((s, x) => s + num(x.level), 0);
  return 10 + Math.floor(lvl / 2) + mod(steadyScore(c, w.d));
}
export function syncRuleUses(c, U) {
  if (!U) return;
  const want = ruleUsesFor(c, U), off = new Set(c.usesOff || []);
  c.trackers = c.trackers.filter((t) => !t.fromRule || t.adopted || want.some((w) => w.key === t.fromRule));
  for (const t of c.trackers) if (t.fromRule && t.adopted && !want.some((w) => w.key === t.fromRule)) { delete t.fromRule; delete t.adopted; }
  for (const w of want) {
    if (off.has(w.key) || c.trackers.some((t) => t.fromRule === w.key)) continue;
    const pn = plainName(w.n);
    const other = c.trackers.find((t) => !t.fromRule && plainName(t.name) === pn);
    if (other) { if (!other.fromClass && !other.fromRace && !other.fromTrait) { other.fromRule = w.key; other.adopted = true; } continue; }
    const u = w.u, unit = u.rounds ? ' (rounds)' : /\bmin/i.test(u.t || '') ? ' (minutes)' : '';
    c.trackers.push({ ...newTracker(c), name: w.n + unit, ...ruleCount(u), classId: w.classId, notes: `${w.kind}: ${u.t || 'uses a day'}`, fromRule: w.key });
  }
  // A counter made from the rules text follows later corrections to that text, unless the player changed its numbers
  // (ruleU keeps the numbers it was made with; counters from before 0.74 have none and are brought up to date once).
  for (const t of c.trackers) {
    const w = t.fromRule && !t.adopted && want.find((x) => x.key === t.fromRule);
    if (!w) continue;
    const now = ruleCount(w.u), mine = ruleSig(t);
    if (t.ruleU && t.ruleU !== mine) continue;
    if (mine !== now.ruleU || t.ruleU !== now.ruleU) { Object.assign(t, now); if (!now.at) delete t.at;
      if (!t.notes || t.notes.startsWith(`${w.kind}: `)) t.notes = `${w.kind}: ${w.u.t || 'uses a day'}`; }
  }
}
const ruleSig = (t) => JSON.stringify([num(t.base), t.ability || '', num(t.perLevel), atLevels(t)]);
function ruleCount(u) {
  const x = { base: num(u.base), ability: u.ability || '', perLevel: num(u.perLevel), ...(u.at?.length ? { at: [...u.at] } : {}) };
  return { ...x, ruleU: ruleSig(x) };
}
export function addTrait(c, e) { const t = charTrait({ ...e, id: '' }); c.traits = [...(c.traits || []), t]; syncTraits(c); return t; }
export function removeTrait(c, id) { c.traits = (c.traits || []).filter((t) => t.id !== id); syncTraits(c); }

// Feats a character gets from level and race (class bonus feats come on top).
// ---------- Companions and familiars ----------
// A companion is a small character kept on its master (c.pets). syncPet works out its numbers from the master; the
// usual compute() then does the rest, so its sheet, effects and attacks work like a hero's.
// Animal companion table, by effective druid level 1–20: [Hit Dice, feats, natural armor, Str/Dex bonus, bonus tricks].
// From data/pet_tables.js (the Animal Companion Base Statistics table on the rules site), like the familiar table below.
export const COMPANION_TABLE = PET_TABLES.companion.map(([, hd, , , , , , feats, nat, sd, tricks]) => [hd, feats, nat, sd, tricks]);
// The levels at which each special ability arrives come from the tables; what each does is in our own words.
const ordinal = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
const levelsOf = (rows, name) => rows.filter((r) => r[r.length - 1].includes(name)).map((r) => r[0]);
export const COMPANION_LEVELS = Object.fromEntries(['Ability score increase', 'Devotion', 'Multiattack'].map((n) => [n, levelsOf(PET_TABLES.companion, n)]));
const specials = (rows, words) => rows.flatMap((r) => r[r.length - 1].map((n) => [r[0], n]))
  .filter(([lv, n], i, a) => a.findIndex((x) => x[1] === n) === i).map(([lv, n]) => [lv, n, typeof words[n] === 'function' ? words[n]() : words[n] ?? '']);
const COMPANION_SPECIAL = specials(PET_TABLES.companion, {
  Link: 'You get +4 on wild empathy and Handle Animal checks with it, and can push it as a free action.',
  'Share spells': 'Spells you cast on yourself can also affect it while it is within 5 feet.',
  Evasion: 'A successful Reflex save against an effect that halves damage means no damage.',
  'Ability score increase': () => `+1 to one ability score (again at ${COMPANION_LEVELS['Ability score increase'].slice(1).map(ordinal)
    .join(', ').replace(/, ([^,]*)$/, ' and $1')}).`,
  Devotion: '+4 morale bonus on Will saves against enchantments (switch on the Combat tab).',
  Multiattack: 'Multiattack as a bonus feat with three or more natural attacks; otherwise a second attack at −5 with its one natural weapon.',
  'Improved evasion': 'Even a failed Reflex save against an effect that halves damage means only half damage.' });
// Familiar table, by master class level: [first level, last level, natural armor adjustment, Int, special abilities].
const FAMILIAR_SPECIAL = specials(PET_TABLES.familiar, {
  Alertness: 'While it is within arm’s reach you have the Alertness feat (switch on your Combat tab).',
  'Improved evasion': 'No damage on a successful Reflex save for half, and half on a failed one.',
  'Share spells': 'Spells with a target of “you” can target it instead, as touch spells.',
  'Empathic link': 'You share emotions with it up to 1 mile away.',
  'Deliver touch spells': 'It can deliver your touch spells for you.', 'Speak with master': 'You and it can talk privately.',
  'Spell resistance': 'Spell resistance equal to your level + 5.', 'Scry on familiar': 'Once a day you can scry on it.' });
export const familiarRow = (L) => PET_TABLES.familiar.find(([lo, hi]) => L >= lo && L <= hi) || PET_TABLES.familiar[0];
// Classes whose levels count toward a companion: [levels added, first level it counts]. Rangers count 3 fewer.
export const COMPANION_CLASSES = { druid: [0, 1], hunter: [0, 1], ranger: [-3, 4], cavalier: [0, 1], samurai: [0, 1], paladin: [0, 5] };
export const FAMILIAR_CLASSES = ['wizard', 'witch', 'sorcerer'];
const ANIMAL_SKILLS = ['acrobatics', 'climb', 'escape', 'fly', 'intimidate', 'perception', 'stealth', 'survival', 'swim'];
const FAMILIAR_SKILLS = ['acrobatics', 'climb', 'fly', 'perception', 'stealth', 'swim'];
export const PET_KINDS = { animal: 'Animal companion', familiar: 'Familiar', eidolon: 'Eidolon' };

// The summoner's eidolon. By summoner level: [Hit Dice, armor bonus, Str/Dex bonus, evolution pool, most natural attacks].
// Its base attack equals its Hit Dice, its saves are good or poor by base form, and it gets a feat at odd Hit Dice.
// From data/eidolon.js (the Eidolon Base Statistics table on the rules site).
export const EIDOLON_TABLE = EIDOLON.table.map(([, hd, , , , , , armor, sd, pool, maxAtk]) => [hd, armor, sd, pool, maxAtk]);
export const EIDOLON_FORMS = EIDOLON.forms;
export const EVOLUTIONS = EIDOLON.evolutions;
// The unchained eidolon (Pathfinder Unchained, 0.86): its own table, base forms, evolutions and subtypes.
// Its base (P.base) names a subtype (sub) and a form; the subtype picks the free evolutions and adds more by level.
const UC = EIDOLON.uc || { table: [], forms: [], evolutions: [], subtypes: [] };
export const UC_EIDOLON_TABLE = UC.table.map(([, hd, , , , , , armor, sd, pool, maxAtk]) => [hd, armor, sd, pool, maxAtk]);
export const UC_EVOLUTIONS = UC.evolutions;
export const EIDOLON_SUBTYPES = UC.subtypes;
export const isUcEidolon = (P) => !!P?.base?.sub;
export const evolutionDef = (n, P) => (isUcEidolon(P) ? UC_EVOLUTIONS : EVOLUTIONS).find((x) => x.n === n);
const EIDOLON_SPECIAL = [[1, 'Darkvision', 'Sees 60 ft in darkness.'],
  [1, 'Link', 'You and it can talk mind to mind at any distance on the same plane.'],
  [1, 'Share spells', 'Spells with a target of “you” can target it instead, as touch spells.'],
  [2, 'Evasion', 'A successful Reflex save against an effect that halves damage means no damage.'],
  [5, 'Ability score increase', '+1 to one ability score (again at 10th and 15th).'],
  [6, 'Devotion', '+4 morale bonus on Will saves against enchantments (switch on the Combat tab).'],
  [9, 'Multiattack', 'Multiattack as a bonus feat with three or more natural attacks; otherwise a second attack at −5 with its one natural weapon.'],
  [14, 'Improved evasion', 'Even a failed Reflex save against an effect that halves damage means only half damage.']];
export const EIDOLON_SKILLS = ['bluff', 'craft', 'k_planes', 'perception', 'sense', 'stealth'];
// Evolutions that add natural attacks: [attack, how many, damage when Medium, secondary].
const EVO_ATTACKS = { Bite: ['bite', 1, '1d6'], Claws: ['claw', 2, '1d4'], Gore: ['gore', 1, '1d6'], Hooves: ['hoof', 2, '1d4', true],
  Pincers: ['pincer', 2, '1d6', true], Rake: ['rake', 2, '1d4'], Slam: ['slam', 1, '1d8'], Sting: ['sting', 1, '1d4'],
  'Tail Slap': ['tail slap', 1, '1d6', true], Tentacle: ['tentacle', 1, '1d4', true], 'Wing Buffet': ['wing buffet', 2, '1d4', true] };
// The evolutions whose effects the app counts; the rest are reminders.
export const EVO_COUNTED = new Set(['Bite', 'Claws', 'Gore', 'Hooves', 'Pincers', 'Rake', 'Slam', 'Sting', 'Tail Slap', 'Tentacle', 'Wing Buffet',
  'Ability Increase', 'Improved Natural Armor', 'Improved Damage', 'Skilled', 'Limbs', 'Climb', 'Swim', 'Flight', 'Burrow', 'Reach', 'Large', 'Energy Attacks']);
// Evolutions where spending more points buys more (Huge, magic flight, martial weapons, more uses a day).
export const EVO_MORE = ['Large', 'Flight', 'Weapon Training', 'Breath Weapon', 'Basic Magic', 'Minor Magic', 'Major Magic', 'Ultimate Magic'];
// What each evolution's "choice" is: a list of options, or free text.
export const EVO_CHOICE = { Limbs: 'limbs', 'Ability Increase': 'ability', Skilled: 'skill', 'Improved Damage': 'attack', Reach: 'attack',
  Pull: 'attack', Push: 'attack', Grab: 'attack', Poison: 'attack', Slam: 'slam', Resistance: 'energy', Immunity: 'energy',
  'Energy Attacks': 'energy', 'Breath Weapon': 'energy', 'Damage Reduction': 'text', 'Basic Magic': 'text', 'Minor Magic': 'text',
  'Major Magic': 'text', 'Ultimate Magic': 'text' };
const DICE_STEPS = ['1', '1d2', '1d3', '1d4', '1d6', '1d8', '2d6', '2d8', '3d6', '3d8', '4d6', '4d8', '6d6', '6d8', '8d6', '8d8', '12d6', '12d8', '16d6'];
export function stepDice(d, n) {
  const i = DICE_STEPS.indexOf(d);
  if (i < 0 || !n) return d;
  return DICE_STEPS[Math.max(0, Math.min(DICE_STEPS.length - 1, i + n))];
}
// An unchained base form: the subtype's free evolutions on the plain form, with the attacks they give.
function ucForm(s, form, free) {
  const b = UC.forms.find((f) => f.n === form), atk = [];
  const ev = free.map(([n, choice]) => ({ n, ...(choice ? { choice } : {}) }));
  for (const f of ev) {
    const A = EVO_ATTACKS[f.n];
    if (!A) continue;
    const have = atk.find((a) => a.n === A[0]);
    if (have) have.count += A[1]; else atk.push({ n: A[0], count: A[1], dice: A[2], ...(A[3] ? { sec: true } : {}) });
  }
  for (const f of ev) if (f.n === 'Improved Damage') { const a = atk.find((x) => x.n === f.choice); if (a) a.dice = stepDice(a.dice, 1); }
  return { ...b, n: `${s.n} (${form.toLowerCase()})`, sub: s.n, form, src: s.src, align: s.align, atk, free: ev,
    nat: num(b.nat) + 2 * ev.filter((f) => f.n === 'Improved Natural Armor').length };
}
export const UC_EIDOLON_FORMS = EIDOLON_SUBTYPES.flatMap((s) => Object.entries(s.forms).filter(([f]) => UC.forms.some((x) => x.n === f))
  .map(([f, free]) => ucForm(s, f, free)));
export const subtypeOf = (P) => EIDOLON_SUBTYPES.find((s) => s.n === P?.base?.sub) || null;
// What the subtype adds by summoner level: free evolutions (some replace earlier ones), pool points, speed and notes.
// '*ai' is the ability the player chose (P.subAi), '*grab' the protean's grab attack (P.subGrab); elemental steps follow P.elem.
export function subtypeGains(P, L) {
  const s = subtypeOf(P), out = { evo: [], pool: 0, speed: 0, notes: [] };
  if (!s) return out;
  for (const st of s.steps) {
    if (st.lv > L || (st.elem && st.elem !== P.elem)) continue;
    for (const [n, ch] of st.drop || []) { const i = out.evo.findIndex((x) => x.n === n && x.choice === (ch || '')); if (i >= 0) out.evo.splice(i, 1); }
    (st.add || []).forEach(([n, ch], i) => out.evo.push({ id: `sub-${st.lv}-${st.elem || ''}-${i}`, n, extra: '', free: true, sub: st.lv,
      choice: ch === '*ai' ? P.subAi || '' : ch === '*grab' ? P.subGrab || '' : ch || '' }));
    out.pool += st.pool || 0; out.speed += st.speed || 0;
    if (st.note) out.notes.push([st.lv, st.note]);
  }
  return out;
}
// An evolution's cost: an unchained Large or Huge eidolon pays 4 for Ability Increase on Strength or Constitution.
export function evoCost(P, x, size) {
  const d = evolutionDef(x.n, P);
  return num(d?.cost) + num(x.extra) + (isUcEidolon(P) && x.n === 'Ability Increase' && ['str', 'con'].includes(x.choice) && ['L', 'H'].includes(size || eidolonSize(P)) ? 2 : 0);
}
export const newEvolution = (n, fields = {}) => ({ id: uid(), n, choice: '', extra: '', free: false, ...fields });
// Its size: Small if chosen, Large or Huge from the Large evolution.
function eidolonSize(P) {
  const big = (P.evo || []).find((x) => x.n === 'Large');
  if (big) return num(big.extra) >= 6 ? 'H' : 'L';
  return P.small ? 'S' : 'M';
}
// Everything the evolutions add up to. Free evolutions are part of the base form's numbers already.
export function eidolonCalc(P, L) {
  const e = P.base || {}, evo = P.evo || [], lv = Math.min(20, Math.max(1, L)), uc = isUcEidolon(P);
  const [hd, armor, sd, pool0, maxAtk] = (uc ? UC_EIDOLON_TABLE : EIDOLON_TABLE)[lv - 1];
  const size = eidolonSize(P), biped = (e.form || e.n) === 'Biped', G = subtypeGains(P, lv), pool = pool0 + G.pool;
  // paid: bought from the pool; fx: everything whose effect counts (bought plus the subtype's); all: also the form's free ones.
  const paid = evo.filter((x) => !x.free), fx = [...paid, ...G.evo], all = [...evo, ...G.evo];
  const count = (n, ch) => evo.filter((x) => x.n === n && (ch == null || x.choice === ch)).length;
  const spent = paid.reduce((t, x) => t + evoCost(P, x, size), 0);
  // Speeds
  const sp = { climb: 0, swim: 0, fly: 0, burrow: 0 };
  for (const [, k, v] of String(e.speed || '').matchAll(/(climb|swim|fly|burrow) (\d+)/g)) sp[k] = num(v);
  const land = num(e.spd) + 10 * paid.filter((x) => x.n === 'Limbs' && x.choice === 'legs').length + G.speed;
  for (const x of fx) {
    if (x.n === 'Climb') sp.climb = sp.climb ? sp.climb + 20 : land;
    if (x.n === 'Swim') sp.swim = sp.swim ? sp.swim + 20 : land;
    if (x.n === 'Flight') sp.fly = sp.fly || land;
    if (x.n === 'Burrow') sp.burrow = sp.burrow || Math.floor(land / 10) * 5;
  }
  const speed = [`${land} ft`, ...Object.entries(sp).filter(([, v]) => v).map(([k, v]) => `${k} ${v} ft`)].join(', ');
  // Natural attacks: the form's, then each attack evolution's.
  const atk = (e.atk || []).map((a) => ({ ...a }));
  const slamSwap = fx.some((x) => x.n === 'Slam' && x.choice === 'replace');
  if (slamSwap) for (let i = atk.length - 1; i >= 0; i--) if (atk[i].n === 'claw') atk.splice(i, 1);
  for (const x of fx) {
    const A = EVO_ATTACKS[x.n];
    if (!A) continue;
    const have = atk.find((a) => a.n === A[0]);
    if (x.n === 'Bite' && have) { have.mult = 1.5; continue; }
    if (have) have.count += A[1];
    else atk.push({ n: A[0], count: A[1], dice: A[2], ...(A[3] ? { sec: true } : {}), ...(x.n === 'Rake' ? { extra: '', grapple: true } : {}) });
  }
  const step = { S: -1, M: 0, L: 1, H: 2 }[size];
  const better = new Set(fx.filter((x) => x.n === 'Improved Damage').map((x) => x.choice));
  const energy = fx.filter((x) => x.n === 'Energy Attacks' && x.choice).map((x) => `1d6 ${x.choice}`);
  const baseReach = size === 'H' ? (biped ? 15 : 10) : size === 'L' && biped ? 10 : 5;
  for (const a of atk) {
    a.dice = stepDice(a.dice, step + (better.has(a.n) ? 1 : 0));
    if (energy.length) a.extra = energy.join(' and ');
    // Grab, pull, push and poison ride on the attack they were chosen for; trip on the bite.
    const rides = (uc ? all : paid).filter((x) => (['Grab', 'Pull', 'Push', 'Poison'].includes(x.n) && String(x.choice || '').toLowerCase().replace(/s$/, '') === a.n.replace(/s$/, ''))
      || (x.n === 'Trip' && a.n === 'bite')).map((x) => x.n.toLowerCase());
    if (rides.length) a.extra = [a.extra, ...new Set(rides)].filter(Boolean).join(' plus ');
    // The Poison evolution: 1d4 Str a round for 4 rounds, or Con damage for 2 more points; once a round.
    const pz = rides.includes('poison') && fx.find((x) => x.n === 'Poison' && String(x.choice || '').toLowerCase().replace(/s$/, '') === a.n.replace(/s$/, ''));
    if (pz) a.poison = `1d4 ${num(pz.extra) >= 2 ? 'Con' : 'Str'} damage, each round for 4 rounds; one save cures it; it can poison only once a round`;
    const r = baseReach + 5 * fx.filter((x) => x.n === 'Reach' && x.choice === a.n).length + 5 * (e.free || []).filter((f) => f.n === 'Reach' && f.choice === a.n).length;
    if (r !== 5) a.reach = r;
  }
  const natCount = atk.reduce((t, a) => t + (a.grapple ? 1 : a.count), 0);
  // Abilities and armor
  const mods = [];
  const ab = (a, v, label) => { if (v) mods.push({ target: a, type: 'untyped', value: v, label }); };
  for (const a of ['str', 'dex']) ab(a, sd, 'Eidolon level');
  for (const a of P.inc || []) if (ABILITIES.includes(a)) ab(a, 1, 'Ability score increase');
  for (const x of fx) if (x.n === 'Ability Increase' && ABILITIES.includes(x.choice)) ab(x.choice, 2, 'Ability Increase evolution');
  if (size === 'S') { ab('dex', 2, 'Small'); ab('str', -4, 'Small'); ab('con', -2, 'Small'); }
  // The unchained Large evolution gives half the original's Strength and Constitution.
  const big = uc ? 1 : 2;
  if (size === 'L') { ab('str', 4 * big, 'Large'); ab('con', 2 * big, 'Large'); ab('dex', -2, 'Large'); }
  if (size === 'H') { ab('str', 8 * big, 'Huge'); ab('con', 4 * big, 'Huge'); ab('dex', -4, 'Huge'); }
  for (const x of fx) if (x.n === 'Skilled' && x.choice) mods.push({ target: 'skill.' + x.choice, type: 'racial', value: 8, label: 'Skilled evolution' });
  const nat = num(e.nat) + armor + 2 * count('Improved Natural Armor') - 2 * (e.free || []).filter((f) => f.n === 'Improved Natural Armor').length
    + (size === 'L' ? 2 : size === 'H' ? 5 : 0);
  return { hd, armor, sd, pool, maxAtk, spent, sub: G, uc, size, land, speed, sp, atk, natCount, nat, mods, reach: baseReach, feats: Math.floor((hd + 1) / 2) };
}
// Why an evolution may not fit (each worth a ▲): level, base form, what it needs, how many times.
export function evolutionFlags(P, x, L) {
  const d = evolutionDef(x.n, P), out = [], uc = isUcEidolon(P), evo = [...(P.evo || []), ...(uc ? subtypeGains(P, L).evo : [])];
  if (!d) return [uc ? 'not an unchained evolution' : 'not in the evolutions list'];
  if (x.free) return out;
  const n = (name, ch) => evo.filter((y) => y.n === name && (ch == null || y.choice === ch)).length;
  if (d.lv && L < d.lv) out.push(`needs summoner level ${d.lv}`);
  if (x.n === 'Large' && num(x.extra) >= 6 && L < 13) out.push('Huge needs summoner level 13');
  const form = P.base?.form || P.base?.n;
  if (d.forms && !d.forms.includes(form)) out.push(`only for the ${d.forms.join(', ').toLowerCase()} form${d.forms.length > 1 ? 's' : ''}`);
  if (uc && d.subs && !d.subs.includes(P.base.sub)) out.push(`not for ${P.base.sub.toLowerCase()} eidolons`);
  // Unchained needs are lists of alternatives: [['Bite', 'Sting']] = bite or sting.
  const has = (need) => need === 'Flight (wings)' ? evo.some((y) => y.n === 'Flight' && y.choice !== 'magic' && num(y.extra) < 2)
    : need === 'Grab (bite)' ? !!n('Grab', 'bite') : !!n(need);
  if (uc) for (const alts of d.needs || []) if (!alts.some(has)) out.push(`needs ${alts.join(' or ').toLowerCase()}`);
  for (const need of uc ? [] : d.needs || []) {
    const m = need.match(/^Limbs \((\w+)\)$/);
    if (m ? !n('Limbs', m[1].toLowerCase()) : need === 'Flight' ? !n('Flight') : !n(need)) out.push(`needs ${need.toLowerCase()}`);
  }
  if (!d.rep && n(x.n) > 1 && x.n !== 'Bite') out.push('can be taken only once');
  if (x.n === 'Large' && P.small) out.push('must be Medium');
  if (x.n === 'Ability Increase') {
    if (!x.choice) out.push('choose an ability');
    else if (evo.filter((y) => y.n === x.n && y.choice === x.choice).length > 1 + Math.floor(L / 6)) out.push(`${ABILITY_NAMES[x.choice]} can take it ${1 + Math.floor(L / 6)}× at this level`);
  }
  if (x.n === 'Improved Natural Armor' && n(x.n) > [1, 5, 10, 15, 20].filter((v) => L >= v).length) out.push(`${[1, 5, 10, 15, 20].filter((v) => L >= v).length}× allowed at this level`);
  const limbs = n('Limbs'), arms = n('Limbs', 'arms'), tails = n('Tail');
  if (['Claws', 'Hooves'].includes(x.n) && n(x.n) > limbs) out.push(`one per pair of limbs (${limbs})`);
  if (['Pincers', 'Slam'].includes(x.n) && x.choice !== 'replace' && n(x.n) > arms) out.push(`one per pair of arms (${arms})`);
  if (['Sting', 'Tail Slap'].includes(x.n) && n(x.n) > tails) out.push(`one per tail (${tails})`);
  if (EVO_CHOICE[x.n] && EVO_CHOICE[x.n] !== 'slam' && x.n !== 'Ability Increase' && !x.choice) out.push('choose ' + ({ limbs: 'arms or legs', skill: 'a skill', attack: 'an attack', energy: 'an energy type' }[EVO_CHOICE[x.n]] || 'what it is'));
  return out;
}

export function newPet(kind, e, name = '') {
  const p = newCharacter(name || (kind === 'eidolon' ? 'Eidolon' : e.n.split(',')[0].split(' (')[0]));
  p.classes = [{ ...newClass('custom'), preset: kind, name: PET_KINDS[kind] }];
  p.pet = { kind, base: e, lvl: '', inc: [], tricks: '', hpRoll: '' };
  if (kind === 'eidolon') Object.assign(p.pet, { evo: eidolonFree(e), cs: ['', '', '', ''], small: false });
  p.speed.base = num(e.spd);
  return normalize(p);
}
// The level a companion goes by: from the master's classes, unless the player set it.
export function petLevel(m, p) {
  if (p.pet.lvl !== '' && p.pet.lvl != null) return Math.max(0, Math.min(20, num(p.pet.lvl)));
  const cls = (m.classes || []).filter((cl) => num(cl.level) > 0);
  if (p.pet.kind === 'familiar') return cls.filter((cl) => FAMILIAR_CLASSES.includes(cl.preset)).reduce((t, cl) => t + num(cl.level), 0);
  if (p.pet.kind === 'eidolon') return Math.min(20, cls.filter((cl) => baseClass(cl.preset) === 'summoner').reduce((t, cl) => t + num(cl.level), 0));
  return Math.min(20, cls.reduce((t, cl) => {
    const r = COMPANION_CLASSES[cl.preset];
    return t + (r && num(cl.level) >= r[1] ? num(cl.level) + r[0] : 0);
  }, 0));
}
export const eidolonFree = (e) => (e.free || []).map((f) => newEvolution(f.n, { choice: f.choice || '', free: true }));
const capFirst = (x) => x.charAt(0).toUpperCase() + x.slice(1);
// Natural attacks from the creature's entry, as attack rows. Keeps each row's id (and anything else the player
// changed except the numbers that come from the entry).
// What a natural attack does on a hit besides its damage (0.64), from the creature's "plus …" text:
// trip, grab, pull and push (free combat maneuvers), poison, attach, bleed, and energy dice that add to the damage.
export function parseRiders(extra) {
  const r = { dice: [], other: [] };
  for (const t of String(extra || '').split(/\s*(?:,|;|\band\b|\bplus\b)\s*/i).map((x) => x.trim()).filter(Boolean)) {
    const lo = t.toLowerCase(), m = /^(\d+(?:d\d+)?)\s+(acid|cold|electricity|fire|sonic|nonlethal|negative energy|bleed)$/.exec(lo);
    if (m && m[2] === 'bleed') r.bleed = m[1];
    else if (m) r.dice.push(`${m[1]} ${m[2]}`);
    else if (/^(trip|grab|pull|push|attach|poison|bleed)$/.test(lo)) r[lo] = true;
    else r.other.push(t);
  }
  return r;
}
// What a creature's poison does (0.65), in short, from its "poison (frequency …; effect …; cure …)" text.
export function poisonText(sa) {
  const s = String(sa || ''), at = s.search(/\bpoison\s*\(/i);
  if (at < 0) return '';
  let i = s.indexOf('(', at) + 1, depth = 1, body = '';
  for (; i < s.length && depth; i++) { if (s[i] === '(') depth++; if (s[i] === ')') depth--; if (depth) body += s[i]; }
  body = body.replace(/\(([^()]*)\)/g, '[$1]');
  const n = /frequency\s+1\s*\/?\s*rounds?\s*(?:for\s+)?\[?(\d+)/i.exec(body)?.[1];
  let fx = /effect\s*([^;,]+?(?:\[[^\]]*\][^;,]*)?)\s*(?:[;,]|$)/i.exec(body)?.[1]?.trim() || '';
  const cure = num(/cure\s+(\d+)\s+saves?/i.exec(body)?.[1]);
  if (!fx) return '';
  fx = fx.replace(/\broun$/, 'round').replace(/\[([^\]]*)\]/g, '($1)').replace(/^(\d+(?:d\d+)?)\s*(Str|Dex|Con|Int|Wis|Cha)$/i, '$1 $2 damage')
    .replace(/(?<!for )(\d+ rounds?)$/, 'for $1');
  return [fx + (n ? `, each round for ${n} rounds` : ''), cure > 1 ? `${cure} saves in a row cure it` : cure ? 'one save cures it' : ''].filter(Boolean).join('; ');
}
function naturalAttacks(p, list, ability, poison = '') {
  const total = list.reduce((t, a) => t + a.count, 0);
  const keep = p.attacks.filter((w) => !w.fromPet);
  const rows = list.map((a, i) => {
    const key = `nat|${a.n}|${i}`, old = p.attacks.find((w) => w.fromPet === key);
    return { ...newAttack(), ...(old || {}), name: capFirst(a.n) + (a.count > 1 ? ` ×${a.count}` : ''), kind: 'melee', ability,
      dice: a.dice || '1', dmgAbility: 'str', dmgMult: a.mult || (total === 1 ? 1.5 : a.sec ? 0.5 : 1), sec: !!a.sec, natural: true,
      notes: [a.extra ? 'plus ' + a.extra : '', a.sec ? 'secondary' : '', a.count > 1 ? `${a.count} attacks` : '', a.reach ? `reach ${a.reach} ft` : '',
        a.grapple ? 'only against a foe it grapples' : ''].filter(Boolean).join(' · '),
      proficient: true, crit: '20/×2', fromPet: key, count: a.count || 1, grappleOnly: !!a.grapple, riders: parseRiders(a.extra),
      poison: /\bpoison\b/i.test(a.extra || '') ? a.poison || poison : '' };
  });
  p.attacks = [...rows, ...keep];
}
// Switches and bonus feats a companion gets, tagged so they can be taken away again.
function petExtras(p, sw, feats) {
  p.buffs = p.buffs.filter((b) => !b.fromPet || sw.some((x) => x.key === b.fromPet));
  for (const w of sw) {
    const b = p.buffs.find((x) => x.fromPet === w.key);
    if (b) { b.effects = w.effects; continue; }
    p.buffs.push({ id: uid(), preset: 'custom', name: w.n, active: false, rounds: '', trackerId: '', cl: '', durRounds: '', effects: w.effects, notes: w.notes, fromPet: w.key });
  }
  p.feats = [...feats.map((f) => ({ ...newFeat(), ...(p.feats.find((x) => x.fromPet === f.key) || {}), name: f.name, choice: f.choice || '', fromPet: f.key })),
    ...p.feats.filter((f) => !f.fromPet)];
}
const skillKeyByName = (n) => SKILLS.find((s) => s.name.toLowerCase() === String(n).toLowerCase().trim())?.key || '';
// Base attack bonus and base saves from class levels alone (no ability scores or buffs), as a familiar borrows them.
const classBab = (c) => (c.classes || []).filter((cl) => num(cl.level) > 0).reduce((t, cl) => t + babFor(cl.bab, num(cl.level)), 0);
const classSave = (c, s) => (c.classes || []).filter((cl) => num(cl.level) > 0).reduce((t, cl) => t + saveFor(cl[s], num(cl.level), isPrestige(cl)), 0);

export function syncPet(m, p, MD = compute(m)) {
  const P = p.pet, e = P.base || {}, L = petLevel(m, p);
  const ab = Object.fromEntries(ABILITIES.map((a) => [a, num(e.ab?.[a])]));
  const cl = p.classes[0] || newClass('custom');
  P.calc = { kind: P.kind, L, mods: [] };
  const C = P.calc;
  if (P.kind === 'familiar') {
    const hd = Math.max(MD.level, num(e.hd) || 1), [, , natAdj, famInt] = familiarRow(Math.min(20, Math.max(1, L)));
    p.classes = [{ ...cl, preset: 'familiar', name: 'Familiar', level: hd, hd: 8, bab: '3/4', fort: 'good', ref: 'good', will: 'poor', ranks: 2, cs: FAMILIAR_SKILLS }];
    ab.int = famInt;
    p.size = e.size || 'T';
    C.over = { bab: classBab(m), saves: { fort: Math.max(2, classSave(m, 'fort')), ref: Math.max(2, classSave(m, 'ref')), will: Math.max(0, classSave(m, 'will')) },
      hp: Math.floor(MD.hp.max / 2) };
    C.hd = hd; C.nat = num(e.nat) + natAdj; C.feats = 0;
    C.special = FAMILIAR_SPECIAL.filter(([lv]) => Math.max(1, L) >= lv);
    // Skills: the better of its own ranks or the master's, in each skill.
    for (const s of p.skills) {
      const mine = Math.max(0, ...(m.skills || []).filter((x) => x.key === s.key && (x.sub || '') === (s.sub || '')).map((x) => num(x.ranks)));
      const tot = e.skills?.[s.key];
      let own = 0;
      if (tot != null) {
        const sz = sizeOf(p.size), def = skillDef(s.key);
        const raw = tot - mod(def.ability === 'int' ? ab.int : ab[def.ability]) - num(e.racial?.[s.key]) - (s.key === 'fly' ? sz.fly : s.key === 'stealth' ? sz.stealth : 0);
        own = Math.min(num(e.hd) || 1, Math.max(0, raw >= 4 ? raw - 3 : raw));
      }
      s.ranks = Math.max(mine, own);
    }
    const better = mod(ab.dex) > mod(ab.str) ? 'dex' : 'str';
    naturalAttacks(p, e.atk || [], better, poisonText(e.sa));
    const feats = (e.feats || []).map((f, i) => {
      const m2 = String(f).match(/^(.*?)\s*\((.*)\)\s*$/), name = m2 ? m2[1] : f;
      return { key: `feat|${i}`, name, choice: m2 && featKey(name) === 'skill focus' ? skillKeyByName(m2[2]) : m2 ? m2[2] : '' };
    });
    petExtras(p, [], feats);
    for (const [k, v] of Object.entries(e.racial || {})) C.mods.push({ target: 'skill.' + k, type: 'racial', value: v, label: 'Racial' });
  } else if (P.kind === 'eidolon') {
    const E = eidolonCalc(P, L);
    const cs = [...EIDOLON_SKILLS, ...(P.cs || []).filter(Boolean), ...(E.sp.fly ? ['fly'] : [])];
    p.classes = [{ ...cl, preset: 'eidolon', name: PET_KINDS.eidolon, level: E.hd, hd: 10, bab: 'full', fort: e.saves?.fort || 'good',
      ref: e.saves?.ref || 'poor', will: e.saves?.will || 'good', ranks: 6, cs: [...new Set(cs)] }];
    p.size = E.size; p.speed.base = E.land;
    C.over = null; C.hd = E.hd; C.nat = E.nat; C.E = E;
    C.incAllowed = [5, 10, 15].filter((x) => Math.max(1, L) >= x).length;
    C.special = EIDOLON_SPECIAL.filter(([lv]) => Math.max(1, L) >= lv);
    C.mods.push(...E.mods);
    C.evoFlags = Object.fromEntries((P.evo || []).map((x) => [x.id, evolutionFlags(P, x, Math.max(1, L))]));
    naturalAttacks(p, E.atk, 'str');
    const bonus = Math.max(1, L) >= 9 && E.natCount >= 3 ? [{ key: 'multiattack', name: 'Multiattack' }] : [];
    petExtras(p, Math.max(1, L) >= 6 ? [{ key: 'devotion', n: 'Against an enchantment (Devotion)', effects: [{ target: 'save.will', value: 4, type: 'morale' }],
      notes: 'Eidolon: Devotion' }] : [], bonus);
    C.feats = E.feats + bonus.length;
    p.hp.rolled = P.hpRoll !== '' && P.hpRoll != null ? num(P.hpRoll) : Math.floor(E.hd * 5.5);
  } else {
    const row = COMPANION_TABLE[Math.min(20, Math.max(1, L)) - 1], [hd, feats, nat, sd, tricks] = row;
    const adv = e.adv && Math.max(1, L) >= e.adv.lv ? e.adv : null;
    p.classes = [{ ...cl, preset: 'animal', name: PET_KINDS.animal, level: hd, hd: 8, bab: '3/4', fort: 'good', ref: 'good', will: 'poor', ranks: 2, cs: ANIMAL_SKILLS }];
    p.size = adv?.size || e.size || 'M';
    C.over = null;
    C.hd = hd; C.nat = num(e.nat) + num(adv?.nat) + nat; C.tricks = tricks; C.adv = adv ? adv.lv : 0; C.advNext = e.adv && !adv ? e.adv.lv : 0;
    C.incAllowed = COMPANION_LEVELS['Ability score increase'].filter((x) => Math.max(1, L) >= x).length;
    C.special = COMPANION_SPECIAL.filter(([lv]) => Math.max(1, L) >= lv);
    if (sd) for (const a of ['str', 'dex']) C.mods.push({ target: a, type: 'untyped', value: sd, label: 'Companion level' });
    if (adv) for (const [a, v] of Object.entries(adv.ab || {})) if (v) C.mods.push({ target: a, type: 'untyped', value: v, label: `${adv.lv}th-level advancement` });
    for (const a of P.inc || []) if (ABILITIES.includes(a)) C.mods.push({ target: a, type: 'untyped', value: 1, label: 'Ability score increase' });
    for (const [k, v] of Object.entries(e.skillMods || {})) C.mods.push({ target: 'skill.' + k, type: 'racial', value: v, label: 'Racial' });
    const list = adv?.atk || e.atk || [];
    naturalAttacks(p, list, 'str', poisonText(adv?.sa && /\bpoison\s*\(/i.test(adv.sa) ? adv.sa : e.sa));
    const natCount = list.reduce((t, a) => t + a.count, 0);
    const bonus = Math.max(1, L) >= COMPANION_LEVELS.Multiattack[0] && natCount >= 3 ? [{ key: 'multiattack', name: 'Multiattack' }] : [];
    petExtras(p, Math.max(1, L) >= COMPANION_LEVELS.Devotion[0] ? [{ key: 'devotion', n: 'Against an enchantment (Devotion)', effects: [{ target: 'save.will', value: 4, type: 'morale' }],
      notes: 'Animal companion: Devotion' }] : [], bonus);
    C.feats = feats + bonus.length;
    p.hp.rolled = P.hpRoll !== '' && P.hpRoll != null ? num(P.hpRoll) : Math.floor(hd * 4.5);
  }
  if (C.nat) C.mods.push({ target: 'ac', type: 'natural', value: C.nat, label: 'Natural armor' });
  for (const a of ABILITIES) p.abilities[a].base = ab[a];
  C.noInt = e.ab && e.ab.int == null && P.kind === 'animal';
  return p;
}
// Problems with a companion worth a ▲: no class level to count, too many ability increases, and so on.
export function petFlags(m, p) {
  const C = p.pet.calc || {}, out = [];
  if (!C.L) out.push(`None of your classes grants ${p.pet.kind === 'familiar' ? 'a familiar' : p.pet.kind === 'eidolon' ? 'an eidolon' : 'an animal companion'}; set its level on its Build tab`);
  const inc = (p.pet.inc || []).filter((x) => ABILITIES.includes(x)).length;
  if (p.pet.kind !== 'familiar' && inc > (C.incAllowed || 0)) out.push(`${inc} ability increases; it gets ${C.incAllowed || 0} at this level`);
  const E = C.E;
  if (E) {
    if (E.spent > E.pool) out.push(`${E.spent} evolution points spent; the pool is ${E.pool}`);
    if (E.natCount > E.maxAtk) out.push(`${E.natCount} natural attacks; it can have ${E.maxAtk} at this level`);
    const bad = (p.pet.evo || []).filter((x) => C.evoFlags?.[x.id]?.length);
    if (bad.length) out.push(`Check ${bad.map((x) => x.n).join(', ')} on its Build tab`);
  }
  return out;
}
export function addPet(m, kind, e) { const p = newPet(kind, e); m.pets = [...(m.pets || []), p]; syncPet(m, p); syncPets(m); return p; }
export function removePet(m, id) { m.pets = (m.pets || []).filter((p) => p.id !== id); syncPets(m); }
export function petCompute(m, p) { syncPets(m); syncPet(m, p, compute(m)); return compute(p); }
// The master's side: a familiar's gift (a skill bonus, saves, hit points…) and the Alertness switch.
function petMasterMods(c) {
  return (c.pets || []).filter((p) => p.pet?.kind === 'familiar').flatMap((p) => (p.pet.base?.fx || [])
    .map(([target, value, type]) => ({ target, value, type, label: `Familiar (${p.name || p.pet.base.n})` })));
}
export function syncPets(m) {
  const want = (m.pets || []).filter((p) => p.pet?.kind === 'familiar');
  const rk = (k) => Math.max(0, ...(m.skills || []).filter((s) => s.key === k).map((s) => num(s.ranks)));
  m.buffs = m.buffs.filter((b) => !b.fromPet || want.some((p) => b.fromPet === 'alert|' + p.id));
  for (const p of want) {
    const effects = ['perception', 'sense'].map((k) => ({ target: 'skill.' + k, value: rk(k) >= 10 ? 4 : 2, type: 'untyped' }));
    const b = m.buffs.find((x) => x.fromPet === 'alert|' + p.id);
    if (b) { b.effects = effects; continue; }
    m.buffs.push({ id: uid(), preset: 'custom', name: `${p.name || 'Familiar'} within reach (Alertness)`, active: false, rounds: '', trackerId: '', cl: '',
      durRounds: '', effects, notes: 'Familiar: you have Alertness while it is within arm’s reach.', fromPet: 'alert|' + p.id });
  }
}

export function featSlots(c, level) {
  if (c.pet) return { level: num(c.pet.calc?.feats), race: 0, cls: 0 };
  const race = c.raceInfo ? raceTraits(c).reduce((t, x) => t + x.feat, 0) : /^\s*human\b/i.test(c.race || '') ? 1 : 0;
  return { level: Math.floor((level + 1) / 2), race, cls: classBonusFeats(c) };
}
// ---------- Feat slots ----------
// Every feat slot the character has, labelled with what gives it and the kind of feat it takes. The kind comes from the
// class or race feature's description: "bonus combat feat" → types ['Combat']; "Gain Endurance as a bonus feat" → name.
// Each slot: { key, group, groupLabel, label, types: [], also: [], name, note, kind }.
// entryOf(name) finds a feat in the feat list (or null); a named feat not on the list makes an any-feat slot instead.
const SLOT_TYPES = [['Combat', /\bcombat(?= feats?\b| or\b|,)/], ['Teamwork', /\bteamwork\b/], ['Metamagic', /\bmetamagic\b/],
  ['Item Creation', /\bitem creation\b/], ['Style', /\bstyle(?= feats?\b| or\b)/], ['Grit', /\bgrit(?= feats?\b)|\bor grit\b/]];
const SLOT_NAMED = [/^(?:gains?|receives?)\s+(?:the\s+)?(.+?)\s+(?:as a (?:free )?bonus feat|feat for free|free at)/i,
  /^(.+?)\s+(?:as a bonus feat|bonus feat(?:;|$)|arrives free|comes free)/i];
export function slotKind(text, entryOf = () => null) {
  const t = String(text || '');
  const m = SLOT_NAMED.map((r) => t.match(r)).find(Boolean), named = m && entryOf(m[1]);
  if (named) return { name: named.n, types: [], also: [], note: '' };
  const low = t.toLowerCase();
  const types = SLOT_TYPES.filter(([, r]) => r.test(low)).map(([k]) => k);
  const also = ['Spell Mastery', 'Elemental Fist'].filter((n) => t.includes(n));
  return { name: '', types, also, note: /\blist\b|such as|requires|monk bonus/i.test(t) || (m && !named) ? t : '' };
}
const orList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}` : l[0] || '');
export const kindText = (s) => (s.name ? s.name : s.list ? s.listName : s.types.length ? `${orList([...s.types, ...s.also])} feats` : 'any feat');
// A slot that takes only some feats (a type, a list, a few named ones), and whether a feat list entry fits it.
export const slotLimited = (s) => !!(s && (s.types.length || s.also.length || s.list));
export const slotFits = (s, e) => !slotLimited(s) || !!e && ((e.t || []).some((t) => s.types.includes(t))
  || [...s.also, ...(s.list || [])].some((n) => featKey(n) === featKey(e.n)));
// Names from a tiered list ({ "1": [...], "6": [...] }) open at class level lv.
const tierNames = (tiers, lv) => Object.entries(tiers || {}).filter(([k]) => num(k) <= lv).flatMap(([, l]) => l);
// The kind of feat one class slot takes at class level lv: from the feature's grant (data: fg) or its description, then
// changed by archetype features that alter the class's list (data: fm, aimed at the feature by name).
function grantKind(g, lv, f, cl, mods, entryOf) {
  const k = { name: '', types: [], also: [], note: '', list: null, listName: '', noPrereq: !!g.np };
  const who = cl.name || titleCase(cl.preset || 'Class');
  if (g.named) { if (entryOf(g.named)) k.name = entryOf(g.named).n; else k.note = `${g.named} (not in the feat list)`; }
  else if (g.choose) { k.list = tierNames(g.choose, lv); k.listName = `${f.arch || who} bonus feats`; }
  else if (g.style) {
    const st = classEntry(cl)?.styles?.[cl.style];
    if (st) { k.list = tierNames(st.fl, lv); k.listName = `${cl.style} style feats`; } else k.note = 'Pick a combat style on the class card for its list';
  } else if (g.bloodline) {
    const bl = (cl.picks || []).find((x) => /bloodline$/.test(x.k) && x.feats?.length);
    if (bl) { k.list = bl.feats; k.listName = `${bl.n} bloodline feats`; } else k.note = 'Pick your bloodline under Class choices for its list';
  }
  else if (g.types) { k.types = [...g.types]; k.also = [...(g.plus || [])]; }
  return applyMods(k, lv, f, mods);
}
// ---------- Class choices ----------
// Rage powers, talents, hexes, bloodlines, domains and the rest (data/choices.js, entry.k = kind). Class features carry
// ch grants (tools/choice_grants.json): { k: [kinds], lv: [class levels], opt: 1 for picks with no slots, note }.
// A pick lives on its class: cl.picks [{ slot, k, n, ...what the app needs later (feats, parent, hexes, lv, req) }].
export const CHOICE_NAMES = {
  'discovery': ['Discovery', 'Discoveries'], 'grand discovery': ['Grand discovery', 'Grand discovery'], 'cruelty': ['Cruelty', 'Cruelties'],
  'exploit': ['Exploit', 'Exploits'], 'greater exploit': ['Greater exploit', 'Greater exploits'], 'rage power': ['Rage power', 'Rage powers'],
  'bloodline': ['Bloodline', 'Bloodline'], 'bloodrager bloodline': ['Bloodline', 'Bloodline'], 'order': ['Order', 'Order'],
  'domain': ['Domain', 'Domains'], 'subdomain': ['Subdomain', 'Subdomains'], 'druid domain': ['Domain', 'Domain'], 'inquisition': ['Inquisition', 'Inquisitions'],
  'variant channeling': ['Variant channeling', 'Variant channeling'], 'weapon group': ['Weapon group', 'Weapon training groups'],
  'animal focus': ['Animal focus', 'Animal focus'], 'investigator talent': ['Talent', 'Investigator talents'], 'magus arcana': ['Arcana', 'Magus arcana'],
  'ninja trick': ['Trick', 'Ninja tricks'], 'master trick': ['Master trick', 'Master tricks'], 'mystery': ['Mystery', 'Mystery'], 'curse': ['Curse', 'Curse'],
  'revelation': ['Revelation', 'Revelations'], 'mercy': ['Mercy', 'Mercies'], 'favored enemy': ['Favored enemy', 'Favored enemies'],
  'favored terrain': ['Favored terrain', 'Favored terrains'], 'ranger trap': ['Trap', 'Ranger traps'], 'oath': ['Oath', 'Oath'],
  'advanced mutagen': ['Advanced mutagen', 'Advanced mutagens'], 'inspiring command': ['Inspiring command', 'Inspiring commands'],
  'rogue talent': ['Talent', 'Rogue talents'], 'advanced rogue talent': ['Advanced talent', 'Advanced talents'], 'spirit': ['Spirit', 'Spirit'],
  'shaman hex': ['Hex', 'Hexes'], 'shifter aspect': ['Aspect', 'Aspects'], 'slayer talent': ['Talent', 'Slayer talents'],
  'advanced slayer talent': ['Advanced talent', 'Advanced talents'], 'social talent': ['Social talent', 'Social talents'],
  'vigilante talent': ['Vigilante talent', 'Vigilante talents'], 'blessing': ['Blessing', 'Blessings'], 'hex': ['Hex', 'Hexes'],
  'major hex': ['Major hex', 'Major hexes'], 'grand hex': ['Grand hex', 'Grand hexes'], 'patron': ['Patron', 'Patron'], 'school': ['School', 'Arcane school'],
  'arcane discovery': ['Arcane discovery', 'Arcane discoveries'], 'masterpiece': ['Masterpiece', 'Masterpieces'], 'vow': ['Vow', 'Vows'],
  'versatile performance': ['Performance', 'Versatile performances'],
  'dare': ['Dare', 'Dares'], 'nature bond': ['Nature bond', 'Nature bonds'],
  // Pathfinder Unchained (0.85)
  'unchained rage power': ['Rage power', 'Rage powers (unchained)'], 'ki power': ['Ki power', 'Ki powers'], 'style strike': ['Style strike', 'Style strikes'],
  'unchained rogue talent': ['Talent', 'Rogue talents (unchained)'], 'unchained advanced rogue talent': ['Advanced talent', 'Advanced talents (unchained)'],
  'skill unlock': ['Skill', 'Rogue’s edge skills'],
};
// Kinds a slot only offers from a class level on (a rogue's advanced talents from 10th).
export const KIND_FROM = { 'advanced rogue talent': 10, 'unchained advanced rogue talent': 10, 'advanced slayer talent': 10, 'master trick': 10, 'greater exploit': 11, 'major hex': 10, 'grand hex': 18 };
// Kinds whose entries hang off another pick: revelations off the mystery, a shaman's spirit hexes off a spirit.
const CHOICE_PARENT = { 'revelation': ['mystery'], 'shaman hex': ['spirit'], 'subdomain': ['domain'] };
export const choiceName = (k, many) => (CHOICE_NAMES[k] || [titleCase(k), titleCase(k)])[many ? 1 : 0];
export function choiceSlotList(c) {
  const out = [];
  for (const cl of c.classes || []) {
    const L = num(cl.level), name = cl.name || titleCase(cl.preset || 'Class');
    // An archetype's own version of a feature hands out the boxes instead of the class's (one domain, not two).
    const fs = classFeatures(cl).filter((x) => x.ch), own = new Set(fs.filter((x) => x.arch).map((x) => featureKey(x.n)));
    for (const f of fs.filter((x) => x.arch || !own.has(featureKey(x.n)))) {
      const g = `ch:${cl.id}:${featureId(f)}`, perLv = {};
      for (const gr of f.ch) {
        if (gr.opt) { if (f.from <= L || !f.from) out.push({ opt: true, cls: cl.id, group: g, groupLabel: `${name} · ${choiceName(gr.k[0], true)} (optional)`, key: g + ':opt', kinds: gr.k, lv: L, note: gr.note || '' }); continue; }
        for (const lv of gr.lv.filter((x) => x <= L)) {
          const i = perLv[lv] = (perLv[lv] ?? -1) + 1;
          out.push({ cls: cl.id, group: g, groupLabel: `${name} · ${gr.label || choiceName(gr.k[0], true)}`, title: gr.label || '', label: `${name} ${lv}`, key: `${g}:${lv}${i ? ':' + i : ''}`,
            kinds: gr.k.filter((k) => (KIND_FROM[k] || 0) <= lv), lv, note: gr.note || '' });
        }
      }
    }
  }
  return out;
}
// The picks a slot's class has made of a kind (its mystery, its spirits).
const picksOf = (cl, kinds) => (cl?.picks || []).filter((x) => kinds.includes(x.k));
// Does a list entry belong in this slot? Its kind, and for revelations and spirit hexes, the class's mystery or spirit.
export function choiceFits(c, slot, e) {
  if (!slot.kinds.includes(e.k)) return false;
  // A druid's domain: the druid domains, or the cleric domains (and their subdomains) marked for druids.
  if (slot.kinds[0] === 'druid domain' && e.k !== 'druid domain' && !e.druid) return false;
  const cl = (c.classes || []).find((x) => x.id === slot.cls), par = CHOICE_PARENT[e.k];
  if (!par || !e.parent?.length || e.k === 'subdomain') return true;
  const mine = picksOf(cl, par).map((x) => x.n);
  return !mine.length || e.parent.some((p) => mine.includes(p));
}
// What a pick needs that the sheet doesn't show: a higher level, the powers it builds on, the right mystery or spirit.
export function choiceUnmet(c, slot, e) {
  const out = [], cl = (c.classes || []).find((x) => x.id === slot?.cls), lv = slot?.lv ?? num(cl?.level);
  if (e.lv && lv < e.lv) out.push(`${choiceName(e.k)} needs level ${e.lv}`);
  const have = new Set((c.classes || []).flatMap((x) => (x.picks || []).map((p) => p.n.toLowerCase())));
  for (const r of e.req || []) if (!have.has(r.toLowerCase())) out.push(r);
  const par = CHOICE_PARENT[e.k];
  if (par && e.parent?.length && cl) {
    const mine = picksOf(cl, par).map((x) => x.n);
    if (e.k === 'subdomain' ? mine.some((m) => e.parent.includes(m)) : mine.length && !e.parent.some((p) => mine.includes(p)))
      out.push(e.k === 'subdomain' ? `not with the ${e.parent.join(' or ')} domain itself` : `${e.parent.join(' or ')} ${choiceName(par[0]).toLowerCase()}`);
  }
  // Hexes only one archetype adds to the list (a benefactor's boon reservoir).
  if (e.only && cl && !(cl.arch || []).some((a) => a.n === e.only)) out.push(`the ${e.only} archetype`);
  // Druidic herbalism is closed to archetypes that change or replace nature bond, or say which bond to take.
  if (e.k === 'nature bond') for (const a of cl?.arch || [])
    if ([...(a.rep || []), ...(a.features || [])].some((x) => featureKey(x.n) === 'nature bond')) out.push(`not with ${a.n}, which changes nature bond`);
  // A cleric's or inquisitor's domains and a warpriest's blessings come from their deity; a replacement blessing
  // (Healing (Restoration)) goes with the one it replaces.
  const g = deityOf(c), dk = { domain: 'dom', blessing: 'dom', subdomain: 'sub' }[e.k];
  if (g && dk && cl && DEITY_CLASSES.includes(cl.preset) && !g[dk].includes(e.k === 'blessing' && e.parent?.length ? e.parent[0] : e.n)) out.push(`not one of ${g.n}’s ${e.k === 'subdomain' ? 'subdomains' : 'domains'}`);
  return out;
}
// The fields of a list entry a pick keeps.
export const pickFromEntry = (e, slot) => {
  const p = { slot, k: e.k, n: e.n };
  for (const f of ['feats', 'parent', 'hexes', 'lv', 'req', 'skill', 'skills']) if (e[f] !== undefined) p[f] = e[f];
  return p;
};
// Picks whose slot is gone (a level lost, an archetype swapped) stay, with slot '', until the player moves or removes them.
export function placePicks(c) {
  const keys = new Set(choiceSlotList(c).map((s) => s.key));
  for (const cl of c.classes || []) for (const p of cl.picks || []) if (p.slot && !keys.has(p.slot)) p.slot = '';
}
// The feats a class's chosen combat style offers at its level now.
export const styleNow = (cl) => tierNames(classEntry(cl)?.styles?.[cl.style]?.fl, num(cl.level));
function applyMods(k, lv, f, mods) {
  for (const m of mods.filter((x) => !f.arch && featureKey(x.f) === featureKey(f.n))) {
    if (m.set) Object.assign(k, { list: tierNames(m.set, lv), listName: `${m.by} bonus feats`, types: [], also: [], name: '', noPrereq: !!m.np || k.noPrereq });
    if (m.add) { const a = tierNames(m.add, lv); if (k.list) k.list = [...k.list, ...a]; else k.also = [...k.also, ...a]; }
    if (m.addTypes) k.types = [...new Set([...k.types, ...m.addTypes])];
  }
  return k;
}
export function featSlotList(c, entryOf = () => null) {
  const out = [];
  const add = (group, groupLabel, label, key, kind) => out.push({ group, groupLabel, label, key, types: [], also: [], name: '', note: '', ...kind });
  if (c.pet) {
    for (const f of c.feats.filter((x) => x.fromPet)) add('kind', 'Comes with its kind', f.name || 'Bonus feat', 'pet:' + f.fromPet, { fixed: true, name: f.name });
    for (let i = 1; i <= num(c.pet.calc?.feats); i++) add('hd', 'Hit Dice · any feat', 'Feat ' + i, 'hd' + i, {});
    return out;
  }
  const level = Math.max(1, (c.classes || []).reduce((t, cl) => t + Math.max(0, num(cl.level)), 0));
  for (let L = 1; L <= level; L += 2) add('level', 'Character level · any feat', 'Level ' + L, 'lv' + L, {});
  const raceName = c.raceInfo?.n || (c.race || '').trim() || 'Race';
  if (c.raceInfo) {
    for (const t of raceTraits(c)) for (let i = 0; i < num(t.feat); i++) {
      const k = slotKind(t.s, entryOf), g = 'race:' + traitKey(t.n);
      add(g, `${raceName} · ${kindText({ ...k })}`, t.n, `${g}:${i}`, k);
    }
  } else if (/^\s*human\b/i.test(c.race || '')) add('race:human', 'Human · any feat', 'Bonus feat', 'race:human:0', {});
  for (const cl of c.classes || []) {
    const feats = classFeatures(cl), L = num(cl.level), name = cl.name || titleCase(cl.preset || 'Class');
    const mods = feats.flatMap((f) => (f.fm || []).map((m) => ({ ...m, by: f.arch || name })));
    for (const f of feats.filter((x) => x.fg || x.feat)) {
      const g = `cls:${cl.id}:${featureId(f)}`, plain = f.n.replace(/\s*\((ex|su|sp)\)/i, '');
      // Older data: feat N and a description to read the kind from.
      const grants = f.fg || [{ lv: (f.lv || []).filter((x) => x <= L).length ? f.lv : [f.from || 1], n: num(f.feat), old: true }];
      const perLv = {};
      for (const gr of grants) for (const lv of gr.lv.filter((x) => x <= L)) {
        const k = gr.old ? applyMods({ ...slotKind(f.s, entryOf), list: null, listName: '', noPrereq: false }, lv, f, mods) : grantKind(gr, lv, f, cl, mods, entryOf);
        const label = k.name || (slotLimited(k) ? kindText(k) : gr.bloodline ? 'bloodline feats' : traitKey(f.n) === 'bonus feat' || traitKey(f.n) === 'bonus feats' ? 'bonus feats' : plain);
        for (let n = 0; n < (gr.old ? gr.n : 1); n++) {
          const i = perLv[lv] = (perLv[lv] ?? -1) + 1;
          add(g, `${name} · ${label}`, `${name} ${lv}`, `${g}:${lv}${i ? ':' + i : ''}`, k);
        }
      }
      // One feature giving different things (Way of the Bow: Weapon Focus, then Weapon Specialization) is headed by its own name.
      const mine = out.filter((x) => x.group === g);
      if (new Set(mine.map((x) => x.groupLabel)).size > 1) for (const x of mine) x.groupLabel = `${name} · ${plain}`;
    }
  }
  return out;
}
// Put feats in slots. A feat already in a slot stays there. A feat with no slot (older sheets, feats added from the
// compendium, a slot that went when a level did) goes to the first open slot that fits: a slot naming it, then a slot for
// its type, then an any-feat slot. A slot that gives a named feat gets that feat added (granted) and loses it again when the
// slot goes. Feats set aside as 'extra' are left alone. Leftovers keep slot '' and show as not in a slot.
export function placeFeats(c, entryOf = () => null) {
  const slots = featSlotList(c, entryOf), keys = new Set(slots.map((s) => s.key));
  for (const f of c.feats.filter((x) => x.granted && !keys.has(x.granted))) removeFeat(c, f.id);
  if (c.pet) for (const f of c.feats) if (f.fromPet) f.slot = 'pet:' + f.fromPet;
  const taken = new Map();
  for (const f of c.feats) if (keys.has(f.slot) && !taken.has(f.slot)) taken.set(f.slot, f);
  const loose = c.feats.filter((f) => f.slot !== 'extra' && taken.get(f.slot) !== f);
  const put = (f, s) => {
    if (taken.get(f.slot) === f) taken.delete(f.slot);
    f.slot = s.key; taken.set(s.key, f);
    const i = loose.indexOf(f); if (i >= 0) loose.splice(i, 1);
  };
  const fits = (s, f) => slotFits(s, entryOf(f.name) || { n: f.name, t: [] });
  for (const s of slots.filter((x) => x.name && !x.fixed)) {
    if (taken.has(s.key)) continue;
    // A feat you already have by that name moves into the slot that gives it (freeing the slot it was in).
    const f = loose.find((x) => featKey(x.name) === featKey(s.name))
      || c.feats.find((x) => featKey(x.name) === featKey(s.name) && !x.granted && !slots.find((y) => y.key === x.slot)?.name);
    if (f) put(f, s);
    else taken.set(s.key, addFeat(c, { name: s.name, slot: s.key, granted: s.key }));
  }
  for (const s of slots.filter((x) => slotLimited(x))) {
    if (taken.has(s.key)) continue;
    const f = loose.find((x) => fits(s, x));
    if (f) put(f, s);
  }
  for (const s of slots.filter((x) => !x.name && !x.fixed && !slotLimited(x))) if (!taken.has(s.key) && loose.length) put(loose[0], s);
  for (const f of loose) if (f.slot) f.slot = '';
  return slots;
}
// Add a feat; feats with a switch also get that switch on the Effects and Actions tabs.
export function addFeat(c, fields) {
  const f = newFeat(fields);
  c.feats.push(f);
  const p = featRule(f.name)?.preset;
  if (p && !c.buffs.some((b) => b.preset === p)) c.buffs.push({ ...buffFromPreset(p), fromFeat: f.id });
  return f;
}
// Keep the feats' switches (Combat tab) in step with the feats taken; values that grow with ranks or level follow along.
export function syncFeats(c) {
  const lv = (c.classes || []).reduce((t, x) => t + num(x.level), 0);
  const want = (c.feats || []).flatMap((f) => { const d = featFx(f.name); return [...(d?.sw || []), ...(featOpt(f, d)?.sw || [])].map((w) => ({ key: `${f.id}|${w.n}`, f, w })); });
  c.buffs = c.buffs.filter((b) => !b.fromFeatSw || want.some((x) => x.key === b.fromFeatSw));
  for (const { key, f, w } of want) {
    const effects = w.fx.map((b) => ({ target: b[0], value: featFxValue(c, b, lv), type: b[2] }));
    const had = c.buffs.find((b) => b.fromFeatSw === key);
    if (had) { had.effects = effects; continue; }
    c.buffs.push({ id: uid(), preset: 'custom', name: w.n, active: false, rounds: '', trackerId: '', cl: '', durRounds: '', effects, notes: `Feat: ${f.name}`, fromFeatSw: key });
  }
}
export function removeFeat(c, id) {
  const f = c.feats.find((x) => x.id === id);
  c.feats = c.feats.filter((x) => x.id !== id);
  if (f && !hasFeat(c, f.name)) c.buffs = c.buffs.filter((b) => b.fromFeat !== id);
  return f;
}

// Active conditions and buffs: their modifiers, rule flags and a list for the UI.
export function collectEffects(c, ctx) {
  const mods = [], flags = { loseDex: false, halfSpeed: false, sizeStep: 0 }, active = [];
  let grow = 0, shrink = 0;
  const conds = c.conditions || {};
  const replaced = new Set(Object.keys(conds).filter((k) => conds[k]).flatMap((k) => CONDITIONS[k]?.replaces || []));
  const apply = (effects, label) => {
    for (const e of effects) {
      const v = num(e.value);
      if (!v) continue;
      if (e.target === 'flag.loseDex') flags.loseDex = true;
      else if (e.target === 'flag.halfSpeed') flags.halfSpeed = true;
      else if (e.target === 'sizeStep') { grow = Math.max(grow, v); shrink = Math.min(shrink, v); }
      else mods.push({ target: e.target, type: e.type || 'untyped', value: v, label, scale: !!e.scale });
    }
  };
  for (const [k, def] of Object.entries(CONDITIONS)) {
    if (!conds[k]) continue;
    if (replaced.has(k)) { active.push({ kind: 'condition', id: k, name: def.name, summary: 'covered by a worse condition', note: '' }); continue; }
    apply(def.effects, def.name);
    active.push({ kind: 'condition', id: k, name: def.name, summary: describeEffects(def.effects), note: def.note || '' });
  }
  for (const b of c.buffs || []) {
    if (!b.active) continue;
    const effects = PRESETS[b.preset]?.dynamic ? dynamicEffects(b.preset, ctx) : (b.effects || []);
    apply(effects, b.name || 'Buff');
    active.push({ kind: 'buff', id: b.id, name: b.name || 'Buff', summary: describeEffects(effects), note: b.notes || PRESETS[b.preset]?.note || '' });
  }
  flags.sizeStep = grow + shrink;
  return { mods, flags, active };
}

// Everything typed in on the Build tab, as { target, type, value, label }.
// Targets: ability keys, ac, attack, attack.melee, attack.ranged, damage, damage.melee,
// damage.ranged, save, save.fort/ref/will, skill, skill.<key>, skill@<ability>, init, cmb, cmd, hp, speed.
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
  return out;
}

export function isClassSkill(entry, classes, c) {
  if (entry.cs) return true;
  if ((c?.traits || []).some((t) => t.cs.includes(entry.key) || (t.ch?.cs && traitPickedSkill(c, t)?.id === entry.id))) return true;
  if (c?.traits && knowingEnemySkill(c) === entry.key) return true;
  return classes.some((cl) => {
    return classSkillsOf(cl).includes(entry.key);
  });
}

// Work out every number on the sheet.
export function compute(c) {
  const classes = c.classes.filter((cl) => num(cl.level) > 0);
  const level = classes.reduce((t, cl) => t + num(cl.level), 0);
  const babBase = classes.reduce((t, cl) => t + babFor(cl.bab, num(cl.level)), 0);
  const acro = (c.skills || []).find((s) => s.key === 'acrobatics');
  const eff = collectEffects(c, { bab: babBase, acrobaticsRanks: num(acro?.ranks), cl: casterLevel(c) });
  const mods = [...collectMods(c), ...featMods(c, level), ...raceMods(c), ...traitMods(c), ...classMods(c), ...favoredMods(c), ...itemMods(c), ...eff.mods,
    ...(c.pet?.calc?.mods || []), ...petMasterMods(c)];
  const over = c.pet?.calc?.over;   // a familiar borrows its master's BAB, saves and hit points
  const pick = (...targets) => mods.filter((m) => targets.includes(m.target));
  const baseIdx = Math.max(0, SIZES.findIndex((s) => s.key === sizeOf(c.size).key));
  const size = SIZES[Math.min(SIZES.length - 1, Math.max(0, baseIdx + eff.flags.sizeStep))];
  const D = { level, size, flags: eff.flags, effects: eff.active };

  // Abilities
  D.abilities = {};
  for (const a of ABILITIES) {
    const r = combine([base('Base score', num(c.abilities[a].base)), fixed(c.raceInfo?.n || 'Race', num(raceAb(c)[a])), ...pick(a)]);
    D.abilities[a] = { score: r.total, mod: mod(r.total), total: mod(r.total), parts: r.parts };
  }
  const M = (a) => D.abilities[a].mod;

  // Gear: worn armor and shields, carried weight and load
  const G = gearStats(c, D.abilities.str.score, size.key);
  mods.push(...G.mods);
  D.gear = G;
  D.carry = G.cap;

  // BAB and base saves
  D.bab = combine(over ? [base('Master’s base attack', over.bab)] : classes.length
    ? classes.map((cl) => base(`${cl.name || 'Class'} ${cl.level}`, babFor(cl.bab, num(cl.level))))
    : [base('No class levels', 0)]);
  const baseSave = (s) => (over ? [base(over.saves[s] > (s === 'will' ? 0 : 2) ? 'Master’s base save' : 'Familiar base save', over.saves[s])]
    : classes.map((cl) => base(`${cl.name || 'Class'} ${cl.level}`, saveFor(cl[s], num(cl.level), isPrestige(cl)))));

  // Hit points
  const conHp = M('con') * level;
  const hp = combine(over ? [base('Half the master’s hit points', over.hp), ...pick('hp')] : [
    base(c.pet ? `Hit dice (${level}d${num(c.classes[0]?.hd) || 8}, average)` : 'Hit dice (rolled)', num(c.hp.rolled)),
    fixed(`Con ${signed(M('con'))} × ${level} levels`, conHp),
    fixed('Favored class', (c.classes || []).reduce((t, cl) => t + num(cl.fc?.hp), 0)),
    fixed('Other (feats, extra)', num(c.hp.misc)),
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
  // Max Dex: the lowest of armor, shield, load and any old hand-entered limit.
  const caps = [];
  if (c.defense.maxDex !== '' && c.defense.maxDex != null) caps.push([num(c.defense.maxDex), 'armor']);
  if (G.armorMaxDex != null) caps.push([G.armorMaxDex, G.maxDexBy || 'armor']);
  if (G.loadMaxDex != null) caps.push([G.loadMaxDex, `${G.load === 'over' ? 'overloaded' : G.load + ' load'}`]);
  const cap = caps.length ? caps.reduce((a, b) => (b[0] < a[0] ? b : a)) : null;
  const maxDex = cap ? cap[0] : null;
  D.maxDex = maxDex;
  const dexAC = maxDex == null ? M('dex') : Math.min(M('dex'), maxDex);
  const dexLabel = maxDex != null && M('dex') > maxDex ? `Dex (capped at ${signed(maxDex)} by ${cap[1]})` : 'Dex';
  const acMods = pick('ac');
  // Losing your Dex bonus to AC also loses dodge bonuses; a Dex penalty still counts.
  const lose = eff.flags.loseDex;
  const acDex = lose ? fixed('Dex (bonus lost)', Math.min(0, dexAC)) : fixed(dexLabel, dexAC);
  const acKeep = (m) => !(lose && m.type === 'dodge' && m.value > 0);
  D.ac = combine([base('Base', 10), acDex, { label: 'Size', value: size.mod, type: 'base' }, ...acMods.filter(acKeep)]);
  D.touch = combine([base('Base', 10), acDex, { label: 'Size', value: size.mod, type: 'base' },
    ...acMods.filter((m) => !NOT_TOUCH.has(m.type) && acKeep(m))]);
  D.flat = combine([base('Base', 10), fixed('Dex (only a penalty counts)', Math.min(0, dexAC)), { label: 'Size', value: size.mod, type: 'base' },
    ...acMods.filter((m) => m.type !== 'dodge')]);

  // Combat maneuvers
  const cmbAbility = c.cmbUsesDex || size.special <= -2 || hasFeat(c, 'Agile Maneuvers') ? 'dex' : 'str';
  const dct = hasFeat(c, 'Defensive Combat Training') ? Math.max(0, level - D.bab.total) : 0;
  // Maneuver training (the original monk): monk levels count in place of the monk's base attack for CMB.
  const monkI = over ? null : monkInfo(c), mt = monkI?.maneuver ? monkI.level - monkI.bab : 0;
  D.cmb = combine([base('BAB', D.bab.total), fixed('Maneuver training (monk level)', mt), fixed(cmbAbility === 'dex' ? 'Dex' : 'Str', M(cmbAbility)),
    fixed('Size', size.special), ...pick('cmb')]);
  const cmdAc = acMods.filter((m) => m.value < 0 || CMD_FROM_AC.has(m.type));
  D.cmd = combine([base('Base', 10), base('BAB', D.bab.total), fixed('Str', M('str')),
    lose ? fixed('Dex (bonus lost)', Math.min(0, M('dex'))) : fixed('Dex', M('dex')),
    fixed('Size', size.special), fixed('Defensive Combat Training', dct), ...cmdAc.filter(acKeep), ...pick('cmd')]);
  D.cmdFlat = combine([base('Base', 10), base('BAB', D.bab.total), fixed('Str', M('str')),
    fixed('Dex (only a penalty counts)', Math.min(0, M('dex'))), fixed('Size', size.special), fixed('Defensive Combat Training', dct),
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
  // Bonuses on every concentration check and on the save DC of channeled energy (feats, traits, effects).
  D.conc = combine(pick('concentration')); D.channelDc = combine(pick('channel'));
  D.confirm = combine(pick('confirm'));   // on top of the attack bonus when confirming a crit (Critical Focus, Anatomist)
  D.sneakInfo = sneakInfo(c); D.sneak = D.sneakInfo.dice; D.vital = vitalStrike(c);
  if (!D.init.parts.length) D.init.parts.push({ label: 'Dex', value: 0, type: 'base', applied: true });

  // Speed
  const baseSpeed = num(c.speed.base);
  const slowBy = G.slowed && !c.raceInfo?.steady ? slowedSpeed(baseSpeed) - baseSpeed : 0;
  D.speed = combine([base('Base speed', baseSpeed),
    fixed(G.cat === 'medium' || G.cat === 'heavy' ? `Slowed by ${G.cat} armor` : `Slowed by ${G.load} load`, slowBy),
    fixed('Fleet', hasFeat(c, 'Fleet') && G.cat !== 'medium' && G.cat !== 'heavy' && G.load === 'light' ? 5 : 0), ...pick('speed')]);
  if (G.load === 'over') {
    D.speed.parts.push({ label: 'Overloaded: only a 5-ft step', value: 5 - D.speed.total, type: 'base', applied: true });
    D.speed.total = 5;
  }
  D.run = G.run;
  if (eff.flags.halfSpeed) {
    const half = Math.floor(D.speed.total / 2 / 5) * 5;
    D.speed.parts.push({ label: 'Half speed (condition)', value: half - D.speed.total, type: 'base', applied: true });
    D.speed.total = half;
  }

  // Attacks
  const iter = (bonus) => {
    const n = D.bab.total >= 16 ? 4 : D.bab.total >= 11 ? 3 : D.bab.total >= 6 ? 2 : 1;
    return Array.from({ length: n }, (_, i) => bonus - 5 * i);
  };
  const generic = (kind) => combine([base('BAB', D.bab.total), fixed(kind === 'melee' ? 'Str' : 'Dex', M(kind === 'melee' ? 'str' : 'dex')),
    fixed('Size', size.mod), ...pick('attack', 'attack.' + kind)]);
  D.melee = generic('melee');
  D.ranged = generic('ranged');
  D.classRolls = classRolls(c, D);
  D.attacks = (c.attacks || []).map((w) => {
    const kind = w.kind === 'ranged' ? 'ranged' : 'melee';
    const ab = w.ability || (kind === 'melee' ? 'str' : 'dex');
    const enh = num(w.enh), mat = material(w), props = w.props || [];
    const hit = combine([
      base('BAB', D.bab.total),
      fixed(ab.toUpperCase().slice(0, 1) + ab.slice(1), M(ab)),
      fixed('Size', size.mod),
      { label: enh ? `Weapon +${enh}` : 'Masterwork', value: Math.max(enh, w.mw || mat.mw || props.length ? 1 : 0), type: 'enhancement' },
      fixed('Not proficient', w.proficient === false ? -4 : 0),
      fixed('Secondary natural attack', w.sec ? (hasFeat(c, 'Multiattack') ? -2 : -5) : 0),
      fixed(w.offHand ? 'Two-weapon fighting (off hand)' : 'Two-weapon fighting', num(w.twf)),
      ...weaponFeatMods(c, w).filter((m) => m.hit).map((m) => fixed(m.label, m.hit)),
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
      fixed(mat.name, mat.dmg || 0),
      ...weaponFeatMods(c, w).filter((m) => m.dmg).map((m) => fixed(m.label, m.dmg)),
      ...pick('damage', 'damage.' + kind).map((m) => (m.scale && mult !== 1
        ? { ...m, value: Math.floor(m.value * mult), label: `${m.label} ×${mult}` } : m)),
    ]);
    const monk = w.fromClass === MONK_UNARMED && monkI;
    const dice = monk ? monkDice(monkI.level, size.key) : (w.dice || '').trim();
    const extra = props.filter((p) => p.dmg && !COND_PROPS[String(p.n || '').toLowerCase()]).map((p) => ' + ' + p.dmg).join('')
      + condProps(props).map((p) => ` (+${p.dice}${p.flat ? ' +' + p.flat : ''} ${p.vs})`).join('');
    return {
      id: w.id, name: w.name || 'Weapon', kind, base: w.base || '', twoHand: w.slot === 'both', hit, dmg, attacks: w.natural ? [hit.total] : w.offHand ? [0, 5, 10].slice(0, w.offHand).map((k) => hit.total - k) : iter(hit.total), dice,
      extra: [...props.filter((p) => p.dmg && !COND_PROPS[String(p.n || '').toLowerCase()]).map((p) => String(p.dmg)), ...(w.riders?.dice || [])], props: props.map((p) => ({ n: p.n || '', dmg: p.dmg || '' })),
      damageText: (dice ? dice + (dmg.total ? ' ' + signed(dmg.total) : '') : signed(dmg.total)) + extra + (w.riders?.dice || []).map((x) => ` + ${x}`).join('') + (monk && w.nonlethal ? ' nonlethal' : ''),
      // On-hit riders (0.64); a poison's save DC is 10 + half its Hit Dice + its Con modifier. poisoned: a poison put on the weapon (0.69).
      riders: w.riders || null, poisonText: w.poison || '', poisoned: w.coated || null, poisonDc: w.riders?.poison ? 10 + Math.floor(num(D.level) / 2) + M('con') : null,
      crit: props.some((p) => p.keen) ? keenCrit(w.crit || '20/×2') : w.crit || '20/×2',
      notes: monk ? [w.notes, w.nonlethal ? 'nonlethal' : 'lethal', kiStrike(monkI).length ? `ki strike: counts as ${listAnd(kiStrike(monkI))} against DR while you have ki` : ''].filter(Boolean).join(' · ') : w.notes || '',
      confirm: D.confirm.total, ...(monk ? { monk: true, nonlethal: !!w.nonlethal } : {}),
    };
  });

  // Skills
  // Armor and load check penalties don't add together: the worse one counts.
  const armorAcp = Math.abs(num(c.defense.acp)) + G.armorAcp;
  D.acp = Math.max(armorAcp, G.loadAcp);
  D.acpFrom = G.loadAcp > armorAcp ? `${G.load === 'over' ? 'overloaded' : G.load + ' load'}` : 'armor';
  const acp = -D.acp;
  D.skills = c.skills.map((e) => {
    const def = { ...skillDef(e.key) };
    def.ability = traitSkillAbility(c, e) || def.ability;
    const cs = isClassSkill(e, classes, c);
    const ranks = num(e.ranks);
    const r = combine([
      base('Ranks', ranks),
      fixed(def.ability.toUpperCase().slice(0, 1) + def.ability.slice(1), M(def.ability)),
      fixed('Trained class skill', cs && ranks > 0 ? 3 : 0),
      fixed(`Check penalty (${D.acpFrom})`, def.acp ? acp : 0),
      fixed('Size', e.key === 'fly' ? size.fly : e.key === 'stealth' ? size.stealth : 0),
      { label: 'Other', value: num(e.misc), type: 'untyped' },
      ...pick('skill', 'skill.' + e.key, 'skill@' + def.ability, 'skill#' + e.id),
    ]);
    const name = def.multi ? `${def.name}${e.sub ? ' (' + e.sub + ')' : ''}` : def.name;
    return { id: e.id, key: e.key, name, ability: def.ability, cs, ranks, trained: !!def.trained,
      unusable: !!def.trained && ranks === 0, acp: !!def.acp, overMax: ranks > level, total: r.total, parts: r.parts };
  });
  const intForRanks = mod(abilityBase(c, 'int'));
  const raceRanks = raceTraits(c).reduce((t, x) => t + x.ranks, 0) * level;
  const favoredRanks = classes.reduce((t, cl) => t + num(cl.fc?.skill), 0);
  const available = classes.reduce((t, cl) => t + Math.max(1, (archRanks(cl) ?? num(cl.ranks)) + intForRanks) * num(cl.level), 0)
    + num(c.extraRanks) + raceRanks + favoredRanks;
  D.ranks = { used: c.skills.reduce((t, e) => t + num(e.ranks), 0), available, race: raceRanks, favored: favoredRanks };

  return D;
}

// How much each number on the sheet moved because of active buffs and conditions.
// Returns { key: difference } for anything that changed; key names match the sheet.
export function effectDeltas(c, D = compute(c)) {
  if (!D.effects.length) return {};
  const B = compute({ ...c, conditions: {}, buffs: (c.buffs || []).map((b) => ({ ...b, active: false })) });
  const out = {};
  const put = (k, now, was) => { if (now !== was) out[k] = now - was; };
  for (const a of ABILITIES) put('ab.' + a, D.abilities[a].score, B.abilities[a].score);
  for (const k of ['ac', 'touch', 'flat', 'cmb', 'cmd', 'cmdFlat', 'init', 'speed', 'melee', 'ranged']) put(k, D[k].total, B[k].total);
  for (const s of ['fort', 'ref', 'will']) put('save.' + s, D.saves[s].total, B.saves[s].total);
  put('hp', D.hp.max, B.hp.max);
  D.attacks.forEach((w, i) => { put('hit.' + w.id, w.hit.total, B.attacks[i].hit.total); put('dmg.' + w.id, w.dmg.total, B.attacks[i].dmg.total); });
  D.skills.forEach((s, i) => put('skill.' + s.id, s.total, B.skills[i].total));
  if (D.size.key !== B.size.key) out.size = SIZES.indexOf(D.size) - SIZES.indexOf(B.size);
  return out;
}

// A buff copied from the library, ready to store on a character.
export function buffFromPreset(key) {
  const p = PRESETS[key];
  if (!p) return { id: uid(), preset: 'custom', name: 'New effect', active: true, rounds: '', trackerId: '', cl: '', durRounds: '', effects: [{ target: 'attack', type: 'untyped', value: 1 }], notes: '' };
  return { id: uid(), preset: key, name: p.name, active: true, rounds: '', trackerId: '', cl: '', durRounds: '',
    effects: p.dynamic ? [] : p.effects.map((e) => ({ ...e })), notes: '' };
}

// ---------- New characters ----------
export const uid = () => Math.random().toString(36).slice(2, 10);

export function newSkills() {
  return SKILLS.map((s) => ({ id: uid(), key: s.key, sub: '', ranks: 0, cs: false, misc: 0 }));
}

export function newClass(preset = 'fighter') {
  const p = CLASSES[preset];
  return p
    ? { id: uid(), preset, name: p.name, level: 1, hd: p.hd, bab: p.bab, fort: p.fort, ref: p.ref, will: p.will, ranks: p.ranks, fc: newFc(), arch: [], picks: [] }
    : { id: uid(), preset: 'custom', name: 'Custom', level: 1, hd: 8, bab: '3/4', fort: 'poor', ref: 'poor', will: 'poor', ranks: 2, fc: newFc(), arch: [], picks: [] };
}

export function newCharacter(name = 'New hero') {
  const abilities = {};
  for (const a of ABILITIES) abilities[a] = { base: 10, enh: 0 };
  return {
    schema: 2, id: uid(), name, player: '', race: '', raceInfo: null, alignment: '', deity: '', size: 'M',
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
    conditions: {},
    condRounds: {},
    combat: { on: false, round: 0, used: {} },
    actions: [],
    hiddenActions: [],
    gear: [],
    money: { pp: 0, gp: 0, sp: 0, cp: 0 },
    casters: [],
    trackers: [],
    feats: [],
    traits: [],
    pets: [],
    crest: '',      // your own crest letters (up to 3); empty = from the name
    label: '',      // your own line for the Characters list; empty = race, classes and HP
    booksOff: [],   // books switched off for this character (BOOKS keys); Core never
    xp: 0,
    xpTrack: 'medium',
    updated: Date.now(),
  };
}

// Fill in anything missing from an older or hand-edited save.
export function normalize(c) {
  const fresh = newCharacter(c.name || 'Hero');
  const out = { ...fresh, ...c };
  for (const k of ['hp', 'speed', 'defense', 'misc']) out[k] = { ...fresh[k], ...(c[k] || {}) };
  out.crest = typeof c.crest === 'string' ? c.crest.replace(/\s+/g, '').slice(0, 3) : '';
  out.label = typeof c.label === 'string' ? c.label.slice(0, 120) : '';
  out.alignment = alignKey(c.alignment);
  if (typeof c.portrait !== 'string' || !c.portrait.startsWith('data:image/')) delete out.portrait;
  out.usesOff = Array.isArray(c.usesOff) ? c.usesOff.filter((x) => typeof x === 'string') : [];
  out.booksOff = Array.isArray(c.booksOff) ? [...new Set(c.booksOff.filter((b) => BOOKS.includes(b) && b !== 'Core'))] : [];
  out.abilities = {};
  for (const a of ABILITIES) out.abilities[a] = { ...fresh.abilities[a], ...((c.abilities || {})[a] || {}) };
  out.classes = Array.isArray(c.classes) ? c.classes.map((cl) => ({ ...newClass(cl.preset), ...cl, id: cl.id || uid(),
    fc: { ...newFc(), ...(cl.fc || {}) }, arch: Array.isArray(cl.arch) ? cl.arch.filter((a) => a && a.n).map(archFromEntry) : [],
    picks: Array.isArray(cl.picks) ? cl.picks.filter((x) => x && x.n && x.k) : [] })) : fresh.classes;
  out.skills = Array.isArray(c.skills) && c.skills.length
    ? c.skills.filter((s) => skillDef(s.key)).map((s) => ({ id: uid(), sub: '', ranks: 0, cs: false, misc: 0, ...s }))
    : fresh.skills;
  for (const def of SKILLS) if (!out.skills.some((s) => s.key === def.key)) out.skills.push({ id: uid(), key: def.key, sub: '', ranks: 0, cs: false, misc: 0 });
  out.attacks = Array.isArray(c.attacks) ? c.attacks.map((w) => ({ id: uid(), proficient: true, slot: '', ...w, props: cleanProps(w.props),
    material: MATERIALS[w.material] ? w.material : '' })) : [];
  for (const w of out.attacks) if (!HAND_SLOTS.includes(w.slot)) w.slot = '';
  out.buffs = Array.isArray(c.buffs) ? c.buffs.map((b) => ({ id: uid(), preset: 'custom', name: 'Effect', active: false, effects: [], notes: '',
    rounds: '', trackerId: '', cl: '', durRounds: '', ...b })) : [];
  out.condRounds = c.condRounds && typeof c.condRounds === 'object' ? { ...c.condRounds } : {};
  out.combat = { on: !!c.combat?.on, round: num(c.combat?.round),
    used: c.combat?.used && typeof c.combat.used === 'object' ? { ...c.combat.used } : {} };
  const took = Array.isArray(c.combat?.took) ? c.combat.took.filter((x) => x && x.id && ACTION_TYPES[x.type]) : [];
  if (took.length && out.combat.on) out.combat.took = took;
  out.actions = Array.isArray(c.actions) ? c.actions.map((a) => ({ ...newAction(), ...a, id: a.id || uid() })).filter((a) => ACTION_TYPES[a.type]) : [];
  out.weaponProf = { auto: c.weaponProf?.auto !== false, groups: Array.isArray(c.weaponProf?.groups) ? c.weaponProf.groups : [], names: c.weaponProf?.names || '' };
  out.raceInfo = c.raceInfo && typeof c.raceInfo === 'object' && c.raceInfo.n ? { ...raceFromEntry({}), ...c.raceInfo,
    ab: c.raceInfo.ab === 'any' ? 'any' : { ...(c.raceInfo.ab || {}) }, traits: (c.raceInfo.traits || []).map((t) => newTrait(t)) } : null;
  out.hiddenActions = Array.isArray(c.hiddenActions) ? c.hiddenActions.filter((k) => typeof k === 'string') : [];
  out.conditions = c.conditions && typeof c.conditions === 'object' ? { ...c.conditions } : {};
  out.gear = Array.isArray(c.gear) ? c.gear.map((g) => ({ ...newGear(), ...g, id: g.id || uid(),
    effects: Array.isArray(g.effects) ? g.effects.filter((e) => e && typeof e.target === 'string') : [],
    props: cleanProps(g.props), material: MATERIALS[g.material] ? g.material : '' })) : [];
  // 0.31: names from the books went to title case. Gear and attacks still named as they came from the list follow;
  // ones the player renamed keep their name.
  for (const x of [...out.gear, ...out.attacks]) {
    if (typeof x.base !== 'string' || !x.base) continue;
    const t = titleCase(x.base);
    if (t !== x.base) { if (x.name === x.base) x.name = t; x.base = t; }
  }
  // Before slots, armor and shields were just "worn": give them their natural slot.
  for (const g of out.gear) {
    if (g.worn && !g.slot) g.slot = defaultSlot(g) || 'body';
    if (!SLOT_NAMES[g.slot]) g.slot = '';
    g.worn = !!g.slot;
    if (!Array.isArray(c.gear.find((x) => x.id === g.id)?.fits)) { g.fits = guessFits(g); g.fitsAuto = true; }
    g.fits = g.fits.filter((k) => TAG_NAMES[k]);
  }
  out.money = { pp: 0, gp: 0, sp: 0, cp: 0, ...(c.money || {}) };
  out.casters = Array.isArray(c.casters) ? c.casters.map((k) => ({ ...newCaster(), ...k, id: k.id || uid(),
    perDay: pad10(k.perDay, ''), used: pad10(k.used, 0),
    spells: Array.isArray(k.spells) ? k.spells.map((sp) => ({ ...newSpell(), ...sp, id: sp.id || uid(), notes: typeof sp.notes === 'string' ? sp.notes : '',
      mm: Array.isArray(sp.mm) ? sp.mm.map(String) : [], heighten: sp.heighten ?? '',
      ...(sp.d && typeof sp.d === 'object' ? { d: spellDetails(sp.d) } : {}) })) : [] })) : [];
  out.trackers = Array.isArray(c.trackers) ? c.trackers.map((t) => ({ ...newTracker(), ...t, id: t.id || uid() })) : [];
  out.feats = Array.isArray(c.feats) ? c.feats.filter((f) => f && typeof f.name === 'string').map((f) => ({ ...newFeat(), ...f, id: f.id || uid() })) : [];
  out.traits = Array.isArray(c.traits) ? c.traits.filter((t) => t && typeof t.n === 'string').map(charTrait) : [];
  out.pets = Array.isArray(c.pets) && !c.pet ? c.pets.filter((p) => p && p.pet?.kind && PET_KINDS[p.pet.kind]).map((p) => ({ ...normalize({ ...p, pets: [] }),
    pet: { lvl: '', inc: [], tricks: '', hpRoll: '', ...p.pet, inc: Array.isArray(p.pet.inc) ? p.pet.inc.filter((a) => ABILITIES.includes(a)) : [],
      ...(p.pet.kind === 'eidolon' ? { evo: Array.isArray(p.pet.evo) ? p.pet.evo.filter((x) => x && typeof x.n === 'string').map((x) => ({ ...newEvolution(x.n), ...x })) : [],
        cs: Array.isArray(p.pet.cs) ? p.pet.cs.slice(0, 4) : ['', '', '', ''], small: !!p.pet.small } : {}) } })) : [];
  out.xp = num(c.xp);
  out.xpTrack = XP_TRACKS[c.xpTrack] ? c.xpTrack : 'medium';
  // Version 1 kept armor and shield as plain numbers on the Build tab; turn them into worn gear.
  if ((c.schema || 1) < 2) {
    const d = out.defense;
    if (num(d.armor) || (d.maxDex !== '' && d.maxDex != null) || num(d.acp)) {
      out.gear.push(newGear({ name: 'Armor (moved from Build)', kind: 'armor', cat: 'light', worn: true, slot: 'armor',
        ac: num(d.armor), maxDex: d.maxDex ?? '', acp: Math.abs(num(d.acp)), notes: 'Check the category and weight.' }));
    }
    if (num(d.shield)) out.gear.push(newGear({ name: 'Shield (moved from Build)', kind: 'shield', worn: true, slot: 'left', ac: num(d.shield), cat: '' }));
    out.defense = { ...d, armor: 0, shield: 0, maxDex: '', acp: 0 };
    out.schema = 2;
  }
  out.id = c.id || uid();
  syncClasses(out);
  return out;
}
