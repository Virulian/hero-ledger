// Small line icons, drawn on a 24×24 grid in the same style as the tab bar (stroke only, round ends).
// Each icon has its own outline so it reads without colour; colour (blue defence, orange offence) only groups them.
// Our own drawings: no icon set, no licence.
const HAND = 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V12M17 12V8.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L4 15.5a1.6 1.6 0 0 1 2.5-2L8 15';
const SHIELD = 'M12 3l8 3v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6Z';
const HEART = 'M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z';
const BOOT = 'M8 3h5v9.5l5.3 2.2a2.6 2.6 0 0 1 1.7 2.4V20H5.5V3H8ZM5.5 16.5H20M5.5 6.5H13';
const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

export const ICONS = {
  // Ability scores
  str: 'M7 11V8.5a1.5 1.5 0 0 1 3 0V11M10 10V7.5a1.5 1.5 0 0 1 3 0V10.5M13 10.5V8a1.5 1.5 0 0 1 3 0v3M16 11a1.5 1.5 0 0 1 3 0v3.5a6.5 6.5 0 0 1-6.5 6.5H12a6 6 0 0 1-6-6v-2a2 2 0 0 1 2-2h2.5a1.5 1.5 0 0 1 0 3H9',
  dex: 'M20 3C11 3 6 9 6 16v5M6 16h5c6 0 9-6 9-13M9.5 11.5h5.5',
  con: HEART + 'M6.5 12.5h3l1.5-3 2.2 4.5 1.3-1.5h3',
  int: 'M3 5.5c3-1 6-1 9 1v13c-3-2-6-2-9-1ZM21 5.5c-3-1-6-1-9 1v13c3-2 6-2 9-1Z',
  wis: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z' + circle(12, 12, 3),
  cha: 'M3.5 17.5h17l1-10-5 3.5L12 4.5 7.5 11l-5-3.5ZM3.5 20.5h17',
  // Defence
  hp: HEART,
  shield: SHIELD + 'M12 6.5v12M7.5 10.5h9',
  touch: SHIELD,                       // drawn dashed: armour doesn't count
  flat: SHIELD + 'M4 4l16 16',
  fort: 'M6 21V9h12v12ZM6 9V4.5h2.5v2h2v-2h3v2h2v-2H18V9M10.5 21v-3.5a1.5 1.5 0 0 1 3 0V21',
  ref: 'M4 19c5 0 7-13 14-13M15 3l3 3-3 3M3 10h4M3 14h3',
  will: 'M15 21v-3h2a2 2 0 0 0 2-2v-2.5l1.5-.6L19 10A7 7 0 1 0 8 16v5M11.5 6.5l.9 1.8 1.8.9-1.8.9-.9 1.8-.9-1.8-1.8-.9 1.8-.9Z',
  anchor: 'M12 6v14.5M8.5 9.5h7M5 14a7 7 0 0 0 14 0M3.5 15.5 5 13.5l2 1.5M20.5 15.5 19 13.5l-2 1.5' + circle(12, 4.2, 1.8),
  // Offence and movement
  init: circle(12, 13.5, 7.5) + 'M12 13.5V10M10 2.5h4M12 2.5V6M18.5 6.5 20 5',
  bab: circle(12, 12, 8.5) + circle(12, 12, 4.5) + 'M12 11.9v.2',
  cmb: 'M3 12h6.5M7 9l3 3-3 3M21 12h-6.5M17 9l-3 3 3 3',
  speed: BOOT,
  melee: 'M4 4h3.5l10 10-3.5 3.5L4 7.5ZM12.5 19.5l7-7M16.5 16.5l4 4',
  ranged: 'M4 4c9 0 16 7 16 16M4 4l16 16M5 19 18 6M18 6h-4M18 6v4',
  // Gear kinds and slots
  d20: 'M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9ZM12 2.5 7.5 14.5h9ZM3.5 7.5l4 7M20.5 7.5l-4 7M7.5 14.5 12 21.5l4.5-7',
  // Skill tags (0.45): class skill = shield with a tick, armor penalty = breastplate with a down arrow, trained only = a scholar's cap
  classSkill: SHIELD + 'M8.5 12l2.5 2.5 4.5-5',
  acp: 'M8 3.5 4 5.5v6l2.5 1V20h11v-7.5l2.5-1v-6l-4-2c-.7 2-2.2 3-4 3s-3.3-1-4-3ZM12 11.5v5.5M9.5 14.5 12 17l2.5-2.5',
  trained: 'M2 9.5 12 5l10 4.5L12 14ZM6 11.3V16c3 2.5 9 2.5 12 0v-4.7M22 9.5V15',
  armor: 'M8 3.5 4 5.5v6l2.5 1V20h11v-7.5l2.5-1v-6l-4-2c-.7 2-2.2 3-4 3s-3.3-1-4-3ZM6.5 12.5h11',
  ammo: 'M5 19 18 6M18 6h-4.5M18 6v4.5M5 19l-2.5-.5M5 19l.5 2.5M7.5 16.5l-2.5-.5M7.5 16.5l.5 2.5',
  potion: 'M10 3h4M10.5 3v5L6 15.5A3.5 3.5 0 0 0 9 21h6a3.5 3.5 0 0 0 3-5.5L13.5 8V3M7.6 14h8.8',
  scroll: 'M8 4h10.5a2 2 0 0 1 0 4H17v10a2.5 2.5 0 0 1-2.5 2.5H5.5a2 2 0 0 1 0-4H7V6a2 2 0 0 1 2-2M7 16.5h7.5a2 2 0 0 0 0 4M10 9h4M10 12.5h4',
  wand: 'M4 20 15 9M17 3v3M15.5 4.5h3M20.5 8.5v2M19.5 9.5h2M12.5 4v1.5',
  bag: 'M9 6.5 7.5 3.5h9L15 6.5M7 8.5C5 10.5 4 13.5 4 16c0 3 2.5 5 8 5s8-2 8-5c0-2.5-1-5.5-3-7.5ZM8.5 6.5h7',
  head: 'M4 16a8 8 0 0 1 16 0v4h-5v-4H9v4H4Z',
  headband: 'M3.5 13c0-2 3.8-3.5 8.5-3.5s8.5 1.5 8.5 3.5-3.8 3.5-8.5 3.5S3.5 15 3.5 13ZM12 4.5l1.6 2.2L12 9 10.4 6.7Z',
  eyes: circle(7, 14, 3.5) + circle(17, 14, 3.5) + 'M10.5 14h3M3.5 14 2 9.5M20.5 14 22 9.5',
  neck: 'M5 3c0 5 3 8 7 8s7-3 7-8M12 11v1.5M12 12.5l3.5 4-3.5 4.5-3.5-4.5Z',
  shoulders: 'M9 3.5h6l1 2.5 3.5 14.5H4.5L8 6ZM9.5 6.5h5',
  body: 'M8 3h8l2 4.5-2 1 2 12.5H6l2-12.5-2-1ZM12 3v18',
  chest: 'M8.5 3 5 5v15h6.5V9.5M15.5 3 19 5v15h-6.5V9.5M8.5 3l3 6.5M15.5 3l-3 6.5',
  belt: 'M2.5 9.5h19v5h-19ZM9.5 8h5v8h-5ZM12 10.5v3',
  wrists: 'M7 4h10l-1 16H8ZM7.4 9h9.2M7.7 15h8.6',
  hands: HAND + 'M6 19.5 4.5 22',
  ring: circle(12, 15, 6) + 'M12 9 9.5 6l1.5-2.5h2L14.5 6Z',
  feet: BOOT,
  held: HAND,
  // Daily uses
  rage: 'M12 21c-4 0-6.5-2.7-6.5-6 0-4 3.5-5.5 3.5-10 3 1.5 5.5 4.5 5.5 8 1-1 1.5-2.5 1.5-3.5 2 1.5 2.5 4 2.5 5.5 0 3.3-2.5 6-6.5 6Z',
  performance: 'M9 18V5l11-2v13' + circle(6.5, 18, 2.5) + circle(17.5, 16, 2.5),
  channel: circle(12, 12, 4) + 'M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8',
  layOnHands: HAND + 'M19 2.5v4M17 4.5h4',
  smite: 'M14.5 3.5l6 6-3 3-6-6ZM11.5 9.5 3.5 17.5l3 3 8-8',
  ki: circle(12, 12, 9) + 'M12 3a4.5 4.5 0 0 1 0 9 4.5 4.5 0 0 0 0 9M12 7.4v.2M12 16.4v.2',
  stunning: 'M12 3l2 5.5 5.5.5-4.2 3.6 1.4 5.4L12 15l-4.7 3 1.4-5.4L4.5 9 10 8.5Z',
  grit: 'M3 7.5h15v4.5h-5l-1.2 2.5h-2.6L8.5 20H5l1.5-8H3ZM18 8.5h3M10.5 12v2.5',
  bombs: circle(10.5, 14.5, 6.5) + 'M15 10l2.5-2.5M17.5 7.5l.5-2.5M17.5 7.5l2.5-.5M19.5 4l1-1',
  rest: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10Z',
  combat: 'M4 4h3l8.5 8.5-3 3L4 7ZM20 4h-3l-8.5 8.5 3 3L20 7ZM5 15.5l3.5 3.5M15.5 19l3.5-3.5M6.75 17.25 4 20M17.25 17.25 20 20',
  levelUp: 'M6 12.5l6-6 6 6M6 18.5l6-6 6 6',
  leaf: 'M5 19C5 9.5 11 4 20 4c0 9.5-5.5 15-15 15ZM5 19l8.5-8.5',
  paw: 'M12 12.5c2.3 0 4.2 1.7 4.2 3.8S14.3 20 12 20s-4.2-1.6-4.2-3.7 1.9-3.8 4.2-3.8Z' + circle(6, 10.5, 1.7) + circle(9.5, 6.5, 1.7) + circle(14.5, 6.5, 1.7) + circle(18, 10.5, 1.7),
  // Card headings
  coin: 'M4 8c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 8v4c0 1.7 3.6 3 8 3s8-1.3 8-3V8M4 12v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4',
  sparkle: 'M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21M5.6 5.6l2.5 2.5M15.9 15.9l2.5 2.5M5.6 18.4l2.5-2.5M15.9 8.1l2.5-2.5' + circle(12, 12, 2.2),
  spiral: 'M12 12.5a1.5 1.5 0 1 1 1.5-1.5 3 3 0 0 1-3 3A4.5 4.5 0 0 1 6 9.5a6 6 0 0 1 6-6 7.5 7.5 0 0 1 7.5 7.5 9 9 0 0 1-9 9',
  share: circle(6, 12, 2.5) + circle(18, 6, 2.5) + circle(18, 18, 2.5) + 'M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8',
  save: 'M12 4v10M7.5 9.5 12 14l4.5-4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
  phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM11 18h2',
  info: circle(12, 12, 9) + 'M12 11v6M12 7.5v.5',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  people: circle(9, 8, 3.2) + circle(17, 9, 2.5) + 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15.5 14.2c3 .1 5.5 2.4 5.5 5.8',
  counter: 'M5 5v14M9 5v14M13 5v14M17 5v14M3 15.5l16-6',
  // Characters card tools and the header gear (0.88.4)
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
  copy: 'M9.5 9h9a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 19.5v-9A1.5 1.5 0 0 1 9.5 9ZM16 9V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8',
  trash: 'M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5',
  gear: circle(12, 12, 3) + 'M9.95 5.31L10.42 2.53L13.58 2.53L14.05 5.31L15.29 5.82L17.57 4.18L19.82 6.43L18.18 8.71L18.69 9.95L21.47 10.42L21.47 13.58L18.69 14.05L18.18 15.29L19.82 17.57L17.57 19.82L15.29 18.18L14.05 18.69L13.58 21.47L10.42 21.47L9.95 18.69L8.71 18.18L6.43 19.82L4.18 17.57L5.82 15.29L5.31 14.05L2.53 13.58L2.53 10.42L5.31 9.95L5.82 8.71L4.18 6.43L6.43 4.18L8.71 5.82Z',   // 8 even teeth (0.89)
};
// Blue for defence, orange for offence; the rest take the text colour.
const TONE = { hp: 'def', shield: 'def', touch: 'def', flat: 'def', fort: 'def', ref: 'def', will: 'def', anchor: 'def',
  init: 'off', bab: 'off', cmb: 'off', melee: 'off', ranged: 'off' };
export function icon(name, cls = '') {
  const d = ICONS[name];
  if (!d) return '';
  return `<svg class="ico ${TONE[name] || ''} ${name === 'touch' ? 'dash' : ''} ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
}

// Which icon a stat on the sheet gets, by its key.
export const STAT_ICON = { ac: 'shield', touch: 'touch', flat: 'flat', 'saves.fort': 'fort', 'saves.ref': 'ref', 'saves.will': 'will',
  cmd: 'anchor', cmdFlat: 'anchor', init: 'init', bab: 'bab', cmb: 'cmb', speed: 'speed', melee: 'melee', ranged: 'ranged', hp: 'hp' };
export const statIcon = (key) => (key.startsWith('abilities.') ? key.slice(10) : STAT_ICON[key] || '');

// A gear item's icon: its kind first (armor, shield, ammo, uses-up), then a guess from the name
// (potion, scroll, wand), then the slot it's worn in, then a bag.
const NAME_ICON = [[/\b(potion|elixir|oil|flask|vial|antitoxin|alchemist)/i, 'potion'], [/\bscroll\b/i, 'scroll'],
  [/\b(wand|rod|staff)\b/i, 'wand'], [/\b(arrows?|bolts?|bullets?|darts?|shot)\b/i, 'ammo']];
export function gearIcon(g) {
  if (g.kind === 'armor') return 'armor';
  if (g.kind === 'shield') return 'shield';
  if (g.kind === 'ammo') return 'ammo';
  const byName = NAME_ICON.find(([re]) => re.test(g.name || ''));
  if (byName) return byName[1];
  if (g.kind === 'consumable') return 'potion';
  const tag = (g.fits || [])[0];
  return tag && ICONS[tag] ? tag : 'bag';
}
export const slotIcon = (k) => (k === 'ring1' || k === 'ring2' ? 'ring' : k === 'right' || k === 'left' || k === 'both' ? 'held' : ICONS[k] ? k : '');
// A daily counter's icon: from the list it came from, else a guess from its name, else a tally.
const TRACKER_NAMES = [[/\brage\b/i, 'rage'], [/perform/i, 'performance'], [/channel/i, 'channel'], [/lay on hands/i, 'layOnHands'],
  [/smite/i, 'smite'], [/\bki\b/i, 'ki'], [/stunning/i, 'stunning'], [/\bgrit\b/i, 'grit'], [/\bbombs?\b/i, 'bombs'], [/\bwand\b/i, 'wand']];
export const trackerIcon = (t) => (ICONS[t.key] ? t.key : TRACKER_NAMES.find(([re]) => re.test(t.name || ''))?.[1] || 'counter');

// ---------- Crests ----------
// Each class belongs to a family with a colour, and gets a badge icon. The colour is decoration only (it never means
// anything), and the setting "Class colours: off" turns every crest blue.
export const FAMILY = { divine: '#e0b04a', martial: '#9aa7bd', arcane: '#9b7cf2', nature: '#4fb38a', cunning: '#d36f9a', fury: '#d9604f', ki: '#5ab0d8' };
const CLASS_LOOK = {
  cleric: ['divine', 'channel'], oracle: ['divine', 'wis'], paladin: ['divine', 'smite'], warpriest: ['divine', 'shield'], inquisitor: ['divine', 'eyes'],
  'holy vindicator': ['divine', 'channel'], 'mystic theurge': ['divine', 'stunning'],
  fighter: ['martial', 'melee'], cavalier: ['martial', 'shield'], samurai: ['martial', 'melee'], brawler: ['martial', 'str'], 'stalwart defender': ['martial', 'shield'],
  'battle herald': ['martial', 'performance'], duelist: ['martial', 'melee'], gunslinger: ['martial', 'grit'], swashbuckler: ['martial', 'melee'],
  wizard: ['arcane', 'int'], sorcerer: ['arcane', 'stunning'], arcanist: ['arcane', 'int'], magus: ['arcane', 'melee'], summoner: ['arcane', 'cha'], witch: ['arcane', 'rest'],
  'arcane archer': ['arcane', 'ranged'], 'arcane trickster': ['arcane', 'wand'], 'eldritch knight': ['arcane', 'melee'], loremaster: ['arcane', 'scroll'],
  druid: ['nature', 'leaf'], ranger: ['nature', 'ranged'], hunter: ['nature', 'ranged'], shaman: ['nature', 'wis'], shifter: ['nature', 'paw'],
  'nature warden': ['nature', 'leaf'], 'horizon walker': ['nature', 'speed'],
  rogue: ['cunning', 'melee'], bard: ['cunning', 'performance'], skald: ['cunning', 'performance'], investigator: ['cunning', 'scroll'], slayer: ['cunning', 'bab'],
  ninja: ['cunning', 'ki'], assassin: ['cunning', 'melee'], shadowdancer: ['cunning', 'rest'], 'master spy': ['cunning', 'eyes'], 'pathfinder chronicler': ['cunning', 'scroll'],
  vigilante: ['cunning', 'cha'], alchemist: ['cunning', 'potion'], 'master chymist': ['cunning', 'potion'],
  barbarian: ['fury', 'rage'], bloodrager: ['fury', 'rage'], 'rage prophet': ['fury', 'rage'], antipaladin: ['fury', 'smite'], 'dragon disciple': ['fury', 'rage'],
  monk: ['ki', 'ki'],
};
// The look of a character's crest: its highest-level class decides (the first one on a tie). Companions get a paw.
// A multiclass character gets a second colour (family2, tint2) for a split shield: the next class with at least 2 levels
// whose family differs from the main one. A one-level dip, or two classes of one family, keeps a single colour.
const lookOf = (cls) => CLASS_LOOK[cls?.preset] || CLASS_LOOK[String(cls?.preset || '').replace(/ \(unchained\)$/, '')] || CLASS_LOOK[String(cls?.name || '').trim().toLowerCase()] || ['martial', 'shield'];
export function crestLook(c) {
  if (c?.pet) return { family: '', tint: '', icon: 'paw' };
  const ranked = [...(c?.classes || [])].filter((x) => Number(x.level) > 0).sort((a, b) => Number(b.level) - Number(a.level));
  const [family, ic] = lookOf(ranked[0]);
  const second = ranked.slice(1).find((x) => Number(x.level) >= 2 && lookOf(x)[0] !== family);
  const family2 = second ? lookOf(second)[0] : '';
  return { family, tint: FAMILY[family], icon: ic, family2, tint2: family2 ? FAMILY[family2] : '' };
}
// Two letters from the name, leaving out titles: "Sister Amara Dunmoor" → AD, "Pip" → P. Your own letters win.
const TITLES = new Set(['sir', 'lady', 'lord', 'dame', 'sister', 'brother', 'father', 'mother', 'master', 'mistress', 'the', 'of', 'de', 'van', 'von', 'la', 'le', 'du', 'captain', 'king', 'queen', 'prince', 'princess']);
export function crestLetters(c) {
  if (c?.crest) return String(c.crest).trim().slice(0, 3).toUpperCase();
  const words = String(c?.name || '').split(/[\s-]+/).filter((w) => /\p{L}/u.test(w));
  const kept = words.filter((w) => !TITLES.has(w.toLowerCase()));
  const use = kept.length ? kept : words;
  if (!use.length) return '?';
  const first = (w) => w.match(/\p{L}/u)[0].toUpperCase();
  return use.length === 1 ? first(use[0]) : first(use[0]) + first(use[use.length - 1]);
}
const CREST_PATH = 'M32 3L60 12V36C60 54 47 64 32 70C17 64 4 54 4 36V12Z';
const CREST_BEND = 'M0 0H64V72Z';   // the upper-right half of a shield split "per bend", top left to bottom right
let crestClip = 0;
const CREST_INNER = 'M32 9L54 16V36C54 50 44 58 32 63C20 58 10 50 10 36V16Z';
// The crest itself: a shield with the letters and a round class badge. size: 'lg' (banner), 'md', 'sm' (lists).
export function crestSvg(c, size = 'lg', esc = (x) => x) {
  const look = crestLook(c), letters = crestLetters(c);
  const id = look.family2 ? `crest-cut-${++crestClip}` : '';
  const split = id ? `<clipPath id="${id}"><path d="${CREST_BEND}"/></clipPath><path class="crest-fill2" clip-path="url(#${id})" d="${CREST_PATH}"/>
      <path class="crest-bend" d="M8 7L58 64" clip-path="url(#${id}b)"/><clipPath id="${id}b"><path d="${CREST_PATH}"/></clipPath>` : '';
  return `<span class="crest ${size}${id ? ' split' : ''}" aria-hidden="true"><svg viewBox="0 0 64 72"><path class="crest-fill" d="${CREST_PATH}"/>${split}<path class="crest-edge" d="${CREST_PATH}"/>${id ? `<path class="crest-edge2" clip-path="url(#${id})" d="${CREST_PATH}"/>` : ''}<path class="crest-inner" d="${CREST_INNER}"/></svg>
    <span class="crest-letters${letters.length > 2 ? ' three' : ''}">${esc(letters)}</span><span class="crest-badge">${icon(look.icon)}</span></span>`;
}

// ---------- The app's mark ----------
// The book and d20 from the app icon, drawn small (readable from 20 px). Its ribbon is the one place orange is decoration.
export function markSvg(px = 28, cls = '') {
  return `<svg class="mark ${cls}" width="${px}" height="${px}" viewBox="0 0 48 48" aria-hidden="true"><rect x="12" y="5" width="28" height="38" rx="3" fill="#dcd8cc"/>
    <rect x="8" y="4" width="29" height="38" rx="3.5" fill="#3d6fd6"/><rect x="8" y="4" width="5.5" height="38" rx="2" fill="#2c55ad"/>
    <g fill="none" stroke="#b9d4ff" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M25 13.2 32.6 17.6V26.4L25 30.8 17.4 26.4V17.6Z"/><path d="M25 17 29.4 24.8H20.6Z"/>
    <path d="M25 13.2V17M17.4 17.6 25 17M32.6 17.6 25 17M17.4 17.6 20.6 24.8M32.6 17.6 29.4 24.8M17.4 26.4 20.6 24.8M32.6 26.4 29.4 24.8M25 30.8 20.6 24.8M25 30.8 29.4 24.8"/></g>
    <path class="mark-rib" d="M28.5 40h4.5v7.5l-2.25-1.9-2.25 1.9Z" fill="#ffa64d"/></svg>`;
}
