// Sample characters that ship with the app: nine original builds (our own names and stories, Open Game Content rules only)
// for trying the app out and for testing. Each is a short recipe; buildSample() turns it into a full character from the
// rules lists, so a sample always matches the current lists and rules. tests.html checks each one's key numbers.
import * as R from './rules.js';

const LISTS = {};
const list = async (n) => (LISTS[n] ||= (await import(`./data/${n}.js`)).default);

// Recipe fields: ab base scores (point buy 20, level-up increases added, before racial adjustments); pick the ability that
// gets a +2-to-any race bonus; alt alternate racial traits; classes in the order taken (fc 'hp' = favored class hit points
// every level); skills ranks by key (or 'key:sub'); feats [name, choice, notes]; traits [name, pick] (pick 'class:<preset>'
// means that class); weapons/gear [name, { enh, mat, qty, wear, notes }]; spells per class, by level: [name, prepared];
// blurb is the pitch line under the generated race-and-class line; pet { kind, n (from the companion lists, or an eidolon base form), name, inc (ability increases), tricks, skills, feats,
// and for an eidolon evo [name, choice] (bought evolutions; the form's free ones come by themselves) and cs (its four class skills) }.
// Also (0.89.6): per class fc 'hp' | 'skill' | 'alt' (the race's own favored class bonus) and picks [[kind, name]] (class choices,
// put in that class's open boxes in order); crest letters, a list label, xp and xpTrack; pet lvl (a companion level set by hand).
export const SAMPLES = [
  {
    key: 'brannoc', name: 'Brannoc Ironvein', blurb: 'Big axe, heavy armor, Power Attack',
    race: 'Dwarf', alignment: 'LN', deity: 'Torag', ab: { str: 18, dex: 13, con: 14, int: 11, wis: 10, cha: 8 },
    classes: [{ c: 'fighter', lv: 6, arch: ['Two-Handed Fighter'], fc: 'hp' }],
    skills: { climb: 3, intimidate: 6, survival: 3 },
    feats: ['Power Attack', ['Weapon Focus', 'Greataxe'], 'Furious Focus', 'Toughness', 'Cleave', ['Weapon Specialization', 'Greataxe'], 'Great Cleave'],
    traits: ['Reactionary', 'Tunnel Fighter', 'Highlander', 'Pride'],
    weapons: [['Greataxe', { enh: 1, wear: true }], ['Throwing axe', { qty: 3 }], ['Heavy crossbow']],
    gear: [['Full plate', { enh: 1, wear: true }], ['Belt of Giant Strength +2', { wear: true }], ['Cloak of Resistance +1', { wear: true }],
      ['Backpack (common)'], ['Potion of Cure Light Wounds', { qty: 3, kind: 'consumable' }]],
    money: { gp: 412 },
    notes: 'Sample character. Raised in a mountain hold, Brannoc left to repay a debt of honor and never quite stopped swinging.',
  },
  {
    key: 'ilyandre', name: 'Ilyandre Vesh', blurb: 'Evoker: prepared spells, metamagic, magic items',
    race: 'Elf', alt: ['Arcane Focus'], alignment: 'CG', deity: '', ab: { str: 8, dex: 14, con: 14, int: 17, wis: 12, cha: 10 },
    classes: [{ c: 'wizard', lv: 7, fc: 'hp' }],
    skills: { k_arcana: 7, k_planes: 7, k_history: 4, k_dungeoneering: 4, spellcraft: 7, perception: 7, linguistics: 2, k_local: 4 },
    feats: ['Scribe Scroll', 'Improved Initiative', ['Spell Focus', '', 'Evocation'], 'Combat Casting', 'Empower Spell', 'Extend Spell'],
    traits: ['Warrior of Old', ['Magical Lineage', 'Fireball']],
    weapons: [['Quarterstaff'], ['Light crossbow']],
    gear: [['Headband of Vast Intelligence +2', { wear: true }], ['Cloak of Resistance +1', { wear: true }], ['Ring of Protection +1', { wear: true }],
      ['Bracers of Armor +1', { wear: true }], ['Spellbook'], ['Spell component pouch'], ['Wand of Magic Missile (CL 1)', { charges: 30 }]],
    money: { gp: 1120 },
    notes: 'Sample character. A scholar of the old elven war-schools who believes the best argument is a well-placed fireball.',
    spells: [{ cls: 'wizard', lv: {
      0: ['Detect Magic', 'Light', 'Prestidigitation', 'Ray of Frost'],
      1: [['Magic Missile', 2], 'Shield', 'Mage Armor', 'Grease', 'Color Spray'],
      2: [['Scorching Ray', 2], 'Mirror Image', 'Glitterdust'],
      3: [['Fireball', 2], 'Haste'],
      4: ['Black Tentacles', 'Dimension Door'] } }],
  },
  {
    key: 'amara', name: 'Sister Amara Dunmoor', blurb: 'Sarenrae’s healer: channel energy, armor and shield',
    race: 'Human', pick: 'wis', alignment: 'NG', deity: 'Sarenrae', ab: { str: 12, dex: 10, con: 14, int: 10, wis: 18, cha: 13 },
    classes: [{ c: 'cleric', lv: 8, fc: 'hp' }],
    skills: { heal: 8, k_religion: 8, diplomacy: 4, sense: 4, spellcraft: 4 },
    feats: ['Selective Channeling', 'Extra Channel', 'Toughness', 'Combat Casting', 'Improved Initiative'],
    traits: ['Flame of the Dawnflower', 'Caretaker'],
    weapons: [['Heavy mace', { enh: 1, wear: true }], ['Light crossbow']],
    gear: [['Breastplate', { enh: 1, wear: true }], ['Heavy steel', { enh: 1, wear: true }], ['Headband of Inspired Wisdom +2', { wear: true }],
      ['Cloak of Resistance +1', { wear: true }], ['Ring of Protection +1', { wear: true }], ['Holy symbol (silver)'],
      ['Wand of Cure Light Wounds', { charges: 32 }]],
    money: { gp: 1835 },
    notes: 'Sample character. Domains: Healing and Sun. A field medic of the Dawnflower who walks into the fight to pull people out of it.',
    spells: [{ cls: 'cleric', lv: {
      0: ['Guidance', 'Stabilize', 'Create Water', 'Light'],
      1: ['Bless', 'Shield of Faith', 'Divine Favor', 'Protection from Evil', ['Cure Light Wounds', 2], 'Sanctuary'],
      2: ['Spiritual Weapon', "Bull's Strength", 'Resist Energy', 'Cure Moderate Wounds', 'Aid', 'Hold Person'],
      3: ['Prayer', 'Dispel Magic', 'Searing Light', 'Cure Serious Wounds', 'Remove Disease'],
      4: ['Freedom of Movement', 'Divine Power', 'Cure Critical Wounds', 'Death Ward'] } }],
  },
  {
    key: 'pip', name: 'Pip Thistlewhit', blurb: 'Rapier, spontaneous spells, bardic performance',
    race: 'Gnome', alt: ['Academician'], alignment: 'CG', deity: 'Desna', ab: { str: 10, dex: 16, con: 13, int: 10, wis: 10, cha: 16 },
    classes: [{ c: 'bard', lv: 5, arch: ['Arcane Duelist'], fc: 'hp' }],
    skills: { 'perform:sing': 5, acrobatics: 5, bluff: 5, diplomacy: 5, perception: 5, stealth: 5 },
    feats: ['Weapon Finesse', 'Arcane Strike', 'Lingering Performance', 'Combat Casting', 'Dodge'],
    traits: ['Rapscallion', ['Talented', 'perform:sing']],
    weapons: [['Rapier', { enh: 1, wear: true }], ['Shortbow']],
    gear: [['Chain shirt', { enh: 1, mat: 'mithral', wear: true }], ['Cloak of Resistance +1', { wear: true }], ['Backpack (common)']],
    money: { gp: 960 },
    notes: 'Sample character. A traveling minstrel who learned that a sharp rapier settles a heckler faster than a sharp tongue.',
    spells: [{ cls: 'bard', lv: {
      0: ['Dancing Lights', 'Mage Hand', 'Message', 'Prestidigitation', 'Ghost Sound', 'Daze'],
      1: ['Hideous Laughter', 'Cure Light Wounds', 'Grease', 'Vanish'],
      2: ['Blur', 'Heroism', 'Invisibility'] } }],
  },
  {
    key: 'kaelen', name: 'Kaelen Marrow', blurb: 'Sword and spells',
    race: 'Half-Elf', pick: 'int', alt: ['Dual Minded'], alignment: 'N', deity: '', ab: { str: 14, dex: 14, con: 14, int: 17, wis: 10, cha: 8 },
    classes: [{ c: 'fighter', lv: 1 }, { c: 'wizard', lv: 5, fc: 'hp' }, { c: 'eldritch knight', lv: 4 }],
    skills: { k_arcana: 10, spellcraft: 10, perception: 10, climb: 5, intimidate: 5, k_planes: 10, k_engineering: 5, linguistics: 5 },
    feats: ['Power Attack', ['Weapon Focus', 'Longsword'], 'Combat Casting', 'Arcane Strike', 'Improved Initiative', 'Toughness', 'Extend Spell', 'Dodge', 'Intensified Spell'],
    traits: ['Elven Reflexes', ['Magical Knack', 'class:wizard']],
    weapons: [['Longsword', { enh: 1, wear: true }], ['Composite longbow']],
    gear: [['Chain shirt', { enh: 1, mat: 'mithral', wear: true }], ['Headband of Vast Intelligence +2', { wear: true }], ['Cloak of Resistance +2', { wear: true }],
      ['Ring of Protection +1', { wear: true }], ['Belt of Giant Strength +2', { wear: true }], ['Spellbook'], ['Spell component pouch']],
    money: { gp: 2210 },
    notes: 'Sample character. A former caravan guard who found a wizard’s spellbook in a ruin and taught himself to use both.',
    spells: [{ cls: 'wizard', lv: {
      0: ['Detect Magic', 'Light', 'Ray of Frost', 'Mage Hand'],
      1: ['Shield', 'True Strike', 'Enlarge Person', 'Magic Missile', 'Feather Fall', 'Color Spray'],
      2: ['Mirror Image', 'Blur', "Bull's Strength", 'Scorching Ray'],
      3: ['Haste', 'Fireball', 'Displacement', 'Lightning Bolt'],
      4: ['Stoneskin', 'Dimension Door', 'Black Tentacles'] } }],
  },
  {
    key: 'rusk', name: 'Rusk Ashgrove', blurb: 'Wolf companion, wild shape, nature spells, a second sheet',
    race: 'Half-Orc', pick: 'wis', alignment: 'N', deity: 'Gozreh', ab: { str: 14, dex: 14, con: 14, int: 10, wis: 16, cha: 8 },
    classes: [{ c: 'druid', lv: 6, fc: 'hp' }],
    skills: { k_nature: 6, perception: 6, survival: 6, handle: 6 },
    feats: [['Spell Focus', '', 'Conjuration'], 'Augment Summoning', 'Natural Spell'],
    traits: ['Resilient', 'Indomitable Faith'],
    weapons: [['Scimitar', { enh: 1, wear: true }], ['Sling']],
    gear: [['Hide', { enh: 1, wear: true }], ['Heavy wooden', { enh: 1, wear: true }], ['Headband of Inspired Wisdom +2', { wear: true }],
      ['Cloak of Resistance +1', { wear: true }], ['Backpack (common)'], ['Wand of Cure Light Wounds', { charges: 20 }]],
    money: { gp: 980 },
    notes: 'Sample character. Rusk keeps the old grove at the edge of the burned lands, and Ember keeps Rusk.',
    spells: [{ cls: 'druid', lv: {
      0: ['Create Water', 'Detect Magic', 'Guidance', 'Stabilize'],
      1: ['Entangle', 'Faerie Fire', 'Cure Light Wounds', 'Produce Flame', 'Longstrider'],
      2: ['Barkskin', 'Flaming Sphere', "Bull's Strength", 'Resist Energy'],
      3: ['Call Lightning', 'Spike Growth', 'Cure Moderate Wounds'] } }],
    pet: { kind: 'animal', n: 'Wolf', name: 'Ember', inc: ['str'], tricks: 'attack, come, defend, down, guard, heel, seek, track',
      skills: { perception: 4, stealth: 2 }, feats: ['Power Attack', ['Weapon Focus', 'Bite'], 'Toughness'] },
  },
  {
    key: 'tibbet', name: 'Tibbet Larkspur', blurb: 'Four-armed eidolon, evolutions, summoning, a second sheet',
    race: 'Gnome', alignment: 'CG', deity: '', ab: { str: 12, dex: 14, con: 12, int: 10, wis: 11, cha: 17 },
    classes: [{ c: 'summoner', lv: 6, fc: 'hp' }],
    skills: { k_planes: 6, spellcraft: 6 },
    feats: [['Spell Focus', '', 'Conjuration'], 'Augment Summoning', 'Improved Initiative'],
    traits: ['Reactionary', 'Classically Schooled'],
    weapons: [['Light crossbow'], ['Dagger']],
    gear: [['Bracers of Armor +1', { wear: true }], ['Headband of Alluring Charisma +2', { wear: true }], ['Cloak of Resistance +1', { wear: true }],
      ['Backpack (common)'], ['Wand of Mage Armor', { charges: 25 }]],
    money: { gp: 640 },
    notes: 'Sample character. Tibbet found Bramblejack in a dream of thorns and has not had a quiet night, or a lonely one, since.',
    spells: [{ cls: 'summoner', lv: {
      0: ['Acid Splash', 'Detect Magic', 'Guidance', 'Mage Hand', 'Message', 'Read Magic'],
      1: ['Grease', 'Mage Armor', 'Shield', 'Rejuvenate Eidolon, Lesser'],
      2: ['Haste', 'Glitterdust', "Bull's Strength"] } }],
    pet: { kind: 'eidolon', n: 'Biped', name: 'Bramblejack', inc: ['str'], cs: ['acrobatics', 'climb', 'intimidate', 'survival'],
      evo: [['Limbs', 'arms'], ['Claws'], ['Ability Increase', 'str'], ['Improved Natural Armor'], ['Improved Damage', 'claw'], ['Skilled', 'perception'], ['Resistance', 'fire']],
      skills: { perception: 5, stealth: 5, intimidate: 5, acrobatics: 5 }, feats: ['Power Attack', ['Weapon Focus', 'Claw'], 'Toughness'] },
  },
  {
    key: 'thunderchad', name: 'Baron Von Thunderchad', blurb: 'Level 20 showpiece: three classes, a prestige class, archetypes, rage powers, a capybara',
    race: 'Grippli', alt: ['Princely', 'Jumper'], alignment: 'CG', deity: 'Cayden Cailean', ab: { str: 10, dex: 16, con: 14, int: 10, wis: 10, cha: 19 },
    crest: 'BvT', label: 'The Croaking Baron · 2 ft 3 in of pure thunder', xp: 3600000,
    classes: [{ c: 'skald', lv: 9, arch: ['Bacchanal'], fc: 'alt', picks: [['rage power', 'Raging Leaper'], ['rage power', 'Roaring Drunk'], ['rage power', 'Intimidating Glare']] },
      { c: 'hunter', lv: 6, arch: ['Courtly Hunter'] }, { c: 'duelist', lv: 5 }],
    skills: { 'perform:oratory': 20, intimidate: 20, acrobatics: 10, diplomacy: 10, perception: 10, ride: 8, handle: 6, climb: 4, 'profession:brewer': 4 },
    feats: ['Weapon Finesse', 'Dodge', 'Mobility', ['Weapon Focus', 'Rapier'], 'Dazzling Display', 'Shatter Defenses', 'Agile Tongue', 'Mounted Combat', 'Boon Companion', 'Extra Rage Power'],
    traits: [['Adopted', 'Dwarf'], 'Brewmaster', 'Reactionary', ['Magical Knack', 'class:skald'], 'Vain'],
    weapons: [['Rapier', { enh: 5, wear: true }], ['Shortbow', { enh: 2 }], ['Dagger', { qty: 3 }]],
    gear: [['Chain shirt', { enh: 5, mat: 'mithral', wear: true }], ['Belt of Thunderous Charging', { wear: true }], ['Headband of Alluring Charisma +6', { wear: true }],
      ['Cloak of Resistance +5', { wear: true }], ['Ring of Protection +5', { wear: true }], ['Ring of Freedom of Movement', { wear: true }],
      ['Amulet of Natural Armor +5', { wear: true }], ['Boots of Striding and Springing', { wear: true }], ['Hat of Disguise', { wear: true }], ['Handy Haversack'],
      ['Ornate baronial monocle', { kind: 'item' }], ['Keg of dwarven stout', { kind: 'item', qty: 2 }], ['Potion of Cure Serious Wounds', { qty: 3, kind: 'consumable' }],
      ['Wand of Jump', { charges: 50 }]],
    money: { pp: 40, gp: 212, sp: 7, cp: 3 },
    notes: 'Sample character. Raised by dwarves after they found him napping in a brewing vat, the Baron believes he is seven feet tall, owns no mirrors, and leads every charge from the back of Lady Chonksworth III, who has never once hurried. His fortune stays in a dwarven vault; his confidence goes everywhere.',
    spells: [{ cls: 'skald', lv: {
      0: ['Dancing Lights', 'Daze', 'Ghost Sound', 'Message', 'Prestidigitation', 'Mage Hand'],
      1: ['Hideous Laughter', 'Grease', 'Feather Fall', 'Cure Light Wounds', 'Vanish'],
      2: ['Sound Burst', 'Shatter', 'Heroism', 'Glitterdust'],
      3: ['Haste', 'Good Hope', 'Glibness'] } },
    { cls: 'hunter', lv: {
      0: ['Create Water', 'Detect Magic', 'Guidance', 'Stabilize', 'Know Direction', 'Purify Food and Drink'],
      1: ['Jump', 'Longstrider', 'Entangle', 'Cure Light Wounds'],
      2: ['Barkskin', "Bull's Strength", "Bear's Endurance"] } }],
    pet: { kind: 'animal', n: 'Capybara', name: 'Lady Chonksworth III', lvl: 10, inc: ['str', 'con'], tricks: 'attack, come, defend, down, guard, heel, perform, stay, work',
      skills: { perception: 5, swim: 4 }, feats: ['Toughness', 'Endurance', 'Diehard', 'Iron Will', ['Weapon Focus', 'Bite']] },
  },
  {
    key: 'senna', name: 'Senna Brightwater', blurb: 'Unchained monk: unarmed strikes, flurry of blows, ki',
    race: 'Human', pick: 'wis', alignment: 'LG', deity: 'Irori', ab: { str: 16, dex: 14, con: 12, int: 10, wis: 15, cha: 8 },
    classes: [{ c: 'monk (unchained)', lv: 6, fc: 'hp' }],
    skills: { acrobatics: 6, perception: 6, stealth: 6, sense: 6, climb: 3, k_religion: 3 },
    feats: ['Improved Unarmed Strike', 'Stunning Fist', 'Dodge', ['Weapon Focus', 'Unarmed Strike'], 'Improved Initiative', 'Mobility', 'Combat Reflexes', 'Deflect Arrows', 'Power Attack'],
    traits: ['Reactionary', 'Indomitable Faith'],
    weapons: [['Kama'], ['Shuriken (5)', { qty: 2 }]],
    gear: [['Bracers of Armor +1', { wear: true }], ['Headband of Inspired Wisdom +2', { wear: true }], ['Cloak of Resistance +1', { wear: true }],
      ['Backpack (common)'], ['Potion of Cure Light Wounds', { qty: 2, kind: 'consumable' }]],
    money: { gp: 540 },
    notes: 'Sample character. Senna left the river monastery to walk the roads it only spoke of, and has yet to meet a door she couldn’t kick open.',
  },
];

const find = (l, n) => l.find((e) => e.n.toLowerCase() === String(n).toLowerCase());
// Build a sample: { c, missing } (missing lists names the rules lists don't have; the tests keep it empty).
export async function buildSample(r) {
  const [races, archetypes, feats, traits, items, weapons, spells, choices] = await Promise.all(
    ['races', 'archetypes', 'feats', 'traits', 'items', 'weapons', 'spells', 'choices'].map(list));
  const missing = [], need = (l, n, what) => find(l, n) || (missing.push(`${what}: ${n}`), null);
  const c = R.normalize({ ...R.newCharacter(r.name), alignment: r.alignment || '', deity: r.deity || '', notes: r.notes || '', classes: [] });
  for (const a of R.ABILITIES) c.abilities[a].base = r.ab[a] ?? 10;
  Object.assign(c, { crest: r.crest || '', label: r.label || '', xp: r.xp || 0, xpTrack: r.xpTrack || 'medium' });
  // Race and its alternate traits.
  const race = need(races, r.race, 'race');
  if (race) {
    R.setRace(c, R.raceFromEntry(race));
    if (r.pick) c.raceInfo.pick = r.pick;
    for (const n of r.alt || []) { const t = (race.alt || []).find((x) => x.n === n); if (t) R.swapTrait(c, t, true); else missing.push(`alternate trait: ${n}`); }
  }
  // Classes, archetypes and hit points (full die at 1st level, then the average).
  let rolled = 0, first = true;
  for (const k of r.classes) {
    const cl = { ...R.newClass(k.c), level: k.lv };
    if (cl.preset === 'custom') missing.push(`class: ${k.c}`);
    for (const n of k.arch || []) { const a = archetypes.find((e) => e.n === n && e.c === k.c); if (a) cl.arch.push(R.archFromEntry(a)); else missing.push(`archetype: ${n}`); }
    if (['hp', 'skill', 'alt'].includes(k.fc)) cl.fc[k.fc] = k.lv;
    rolled += (first ? cl.hd : Math.floor(cl.hd / 2) + 1) + (k.lv - 1) * (Math.floor(cl.hd / 2) + 1);
    first = false;
    c.classes.push(cl);
  }
  c.hp.rolled = rolled;
  R.syncClasses(c);
  // Class choices (rage powers, domains …), each in the first open box of its class that takes it.
  r.classes.forEach((k, i) => {
    const cl = c.classes[i];
    for (const [kind, n] of k.picks || []) {
      const e = choices.find((x) => x.k === kind && x.n === n);
      if (!e) { missing.push(`${kind}: ${n}`); continue; }
      const slot = R.choiceSlotList(c).find((s) => s.cls === cl.id && !s.opt && s.kinds.includes(kind) && !cl.picks.some((p) => p.slot === s.key));
      if (slot) cl.picks.push(R.pickFromEntry(e, slot.key)); else missing.push(`an open ${kind} box for ${n}`);
    }
  });
  R.syncClasses(c);
  // Skills.
  for (const [k, ranks] of Object.entries(r.skills || {})) {
    const [key, sub] = k.split(':');
    const s = c.skills.find((x) => x.key === key && (!sub || x.sub === sub || !x.sub));
    if (!s) { missing.push(`skill: ${k}`); continue; }
    if (sub) s.sub = sub;
    s.ranks = ranks;
  }
  // Feats and traits.
  for (const f of r.feats || []) {
    const [n, choice = '', notes = ''] = Array.isArray(f) ? f : [f];
    if (need(feats, n, 'feat')) R.addFeat(c, { name: n, choice, notes });
  }
  for (const t of r.traits || []) {
    const [n, pick = ''] = Array.isArray(t) ? t : [t];
    const e = need(traits, n, 'trait');
    if (!e) continue;
    const tr = R.addTrait(c, e);
    tr.pick = pick.startsWith('class:') ? c.classes.find((x) => x.preset === pick.slice(6))?.id || '' : pick;
  }
  R.syncTraits(c);
  // Weapons, armor and gear (worn things go in their usual slot).
  for (const [n, o = {}] of r.weapons || []) {
    const e = need(weapons, n, 'weapon');
    if (!e) continue;
    const w = R.attackFromEntry(e, c.size, c);
    Object.assign(w, o.enh ? { enh: o.enh } : {}, o.mat ? { material: o.mat } : {});
    if (o.qty) w.notes = `${o.qty} carried. ${w.notes}`.trim();
    c.attacks.push(w);
    if (o.wear) R.equip(c, w, R.defaultSlot(w));
  }
  for (const [n, o = {}] of r.gear || []) {
    const e = find(items, n);
    const g = e ? R.gearFromEntry(e) : R.newGear({ name: n, kind: o.kind || 'item', notes: o.charges ? 'Charges are on the Daily tab.' : '' });
    if (!e && !o.kind && !o.charges) missing.push(`item: ${n}`);
    if (o.enh) g.enh = o.enh;
    if (o.mat) g.material = o.mat;
    if (o.qty) g.qty = o.qty;
    c.gear.push(g);
    if (o.charges) c.trackers.push({ ...R.newTracker(c), name: `${n} charges`, base: o.charges, notes: 'Charges left in the wand.' });
    if (o.wear) {
      const tag = g.fits[0];
      const slot = g.kind === 'armor' ? 'armor' : g.kind === 'shield' ? 'left' : tag === 'ring' ? (R.slotOccupants(c, 'ring1', g).length ? 'ring2' : 'ring1') : tag || 'body';
      R.equip(c, g, slot);
    }
  }
  c.money = { ...c.money, ...(r.money || {}) };
  // Spells: prepared casters get these prepared (the number given, else 1); spontaneous casters know them.
  for (const s of r.spells || []) {
    const cl = c.classes.find((x) => x.preset === s.cls);
    const k = R.newCaster(c, cl?.id || '');
    for (const [lv, names] of Object.entries(s.lv)) for (const x of names) {
      const [n, prep = 1] = Array.isArray(x) ? x : [x];
      const e = need(spells, n, 'spell');
      if (!e) continue;
      const sp = R.spellFromEntry(e, s.cls);
      sp.level = Number(lv); sp.prepared = prep;
      k.spells.push(sp);
    }
    c.casters.push(k);
  }
  // A companion from the companion lists, with its own skills, feats and tricks.
  if (r.pet) {
    const db = (await import('./data/companions.js')).default;
    const e = need(r.pet.kind === 'eidolon' ? R.EIDOLON_FORMS : r.pet.kind === 'familiar' ? db.familiars : db.animals, r.pet.n, r.pet.kind);
    if (e) {
      const p = R.addPet(c, r.pet.kind, e);
      if (r.pet.name) p.name = r.pet.name;
      p.pet.inc = [...(r.pet.inc || [])]; p.pet.tricks = r.pet.tricks || '';
      if (r.pet.lvl) p.pet.lvl = r.pet.lvl;   // a level set by hand (Boon Companion and the like)
      if (r.pet.cs) p.pet.cs = [...r.pet.cs];
      for (const [n, choice = ''] of r.pet.evo || []) {
        if (need(R.EVOLUTIONS, n, 'evolution')) p.pet.evo.push(R.newEvolution(n, { choice }));
      }
      R.syncPet(c, p);
      for (const [key, ranks] of Object.entries(r.pet.skills || {})) {
        const s = p.skills.find((x) => x.key === key);
        if (s) s.ranks = ranks; else missing.push(`companion skill: ${key}`);
      }
      for (const f of r.pet.feats || []) {
        const [n, choice = '', notes = ''] = Array.isArray(f) ? f : [f];
        if (need(feats, n, 'companion feat')) R.addFeat(p, { name: n, choice, notes });
      }
      R.syncPet(c, p);
      for (const b of p.buffs) b.active = false;
    }
  }
  for (const b of c.buffs) b.active = false;   // switches start off (Power Attack, Arcane Strike…)
  c.updated = Date.now();
  return { c: R.normalize(c), missing };
}
