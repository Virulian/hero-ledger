// What changed in each version, newest first, in plain words for the people using the app.
// The app shows the new entries once after an update (menu → What's new keeps them all).
export default [
  { v: '0.47.0', date: '2026-12-10', title: 'Attack rolls and damage', notes: [
    'Taking an attack on the Combat tab now rolls it, after the target question (Hatred and the like). A full attack rolls every attack at once, one row each. Tapping a weapon’s to-hit on the Sheet rolls it too, without using an action.',
    'A roll in the weapon’s crit range is a critical threat: the confirmation roll is made for you and shown beside it. A natural 1 misses; a natural 20 always hits.',
    'Only your GM knows the target’s AC, so you say how each attack went: It hit · crit, Just a hit, or Missed. Then the damage rolls: “3d12 [5, 9, 2] + 30”. A crit multiplies the weapon dice and bonus; extra dice like flaming are added once.',
    'Rolling your own? Enter my rolls asks for each d20 in turn (and the confirmation), and for damage you type what your dice came to; the sheet adds the bonuses.',
    'Attacks, confirmations and damage all go in the roll log, ready to copy for the GM.',
  ] },
  { v: '0.46.0', date: '2026-12-10', title: 'Roll the dice', notes: [
    'Tap a skill, save, initiative, CMB or ability score to roll it. The d20, your bonus and the total show at once, with a star for a natural 20 and a cross for a natural 1.',
    'Rolling your own dice? Tap Enter my roll and pick the number your die showed; the sheet adds the rest. Or set Menu → Look → Dice to I roll my own, so that comes first. Off brings back the old tap, which shows how a number adds up.',
    'Bonuses that only count sometimes are chips on the roll: tap Stonecunning and the total changes for this roll only. Tap one of their lines on the Skills tab first, and it waits for your next roll of that skill.',
    'Skills offer Take 10 and Take 20 with their totals.',
    'Every roll goes in a log on the Combat tab (the last 50 for each character). Tap one to copy it for the GM, or Copy all.',
    'Attacks and damage come next.',
  ] },
  { v: '0.45.0', date: '2026-12-10', title: 'Skills that show their working', notes: [
    'Each skill now spells out its total: “3 ranks · +3 class · +5 Str · −5 armor”. No more tapping to find out where a number comes from.',
    'Tags with icons show the ability a skill uses, class skills, armor check penalty (with the actual penalty from what you’re wearing) and trained-only skills.',
    'Bonuses that only count sometimes sit under the skill they change, worked out for you: “+1 noticing unusual stonework · Stonecunning · +2”. Tap one to count it everywhere. Pride moved here from the Combat tab.',
    'New switches for racial bonuses like these: dwarf Stonecunning and Greed, the strix in dim light, the grippli and leshy in forests and swamps, and more (17 in all). Characters you already have get them automatically.',
    'By ability groups your skills under Strength, Dexterity and so on. Prefer a paper-sheet table with columns? Menu → Look → Skills → Table.',
    'The ranks counter now shows the most ranks a skill can have at your level.',
  ] },
  { v: '0.44.0', date: '2026-12-10', title: 'Initiative gets its sometimes-bonuses', notes: [
    'Bonuses to initiative that only count somewhere (the Tunnel Fighter trait underground, a terrain druid’s home ground) now sit beside your initiative on the Combat tab, worked out like the defenses: “Init +5 underground · Tunnel Fighter”. They’re no longer mixed in with your attack switches.',
    'When a sometimes-bonus would change nothing because a bonus of the same type already counts, the line says so: “No change · doesn’t stack with Reactionary” (two trait bonuses don’t add up).',
  ] },
  { v: '0.43.0', date: '2026-12-10', title: 'Who are you attacking?', notes: [
    'Bonuses that depend on your target, like a dwarf’s Hatred against orcs and goblinoids, are now asked about on every attack: “Hatred (vs orcs or goblinoids): does it apply to this target?” The buttons show your to-hit both ways.',
    'Your answer counts for that one attack only, so nothing is left switched on for the next foe.',
    'Fixed: on a phone, the ▲ and ▼ marks on the Combat tab’s narrow defense boxes no longer cover the numbers.',
  ] },
  { v: '0.42.0', date: '2026-12-10', title: 'The Combat tab', notes: [
    'Actions and Effects are now one Combat tab, with what a fight needs from top to bottom: hit points and initiative, your defenses, what’s on you, and your turn.',
    'Defenses show AC, touch and flat-footed, CMD and flat-footed CMD, and your saves. Beside each row are the bonuses that only count sometimes, worked out for you: “AC 25 fighting giants · Defensive Training”. Tap one to count it everywhere.',
    'On you lists the spells, effects and conditions on you, with the rounds left and an × to end each. Apply condition opens the list of conditions, then asks how long; Add effect opens your saved buffs and the list to add from.',
    'Your turn shows which actions you have left, your attacks, full attack and combat maneuver, and your switches (Power Attack, Hatred). Every action is still there under All actions.',
    'Five tabs now: Sheet, Combat, Gear, Daily and Skills. Swipe between them as before.',
  ] },
  { v: '0.41.0', date: '2026-12-10', title: 'Switches named for their source', notes: [
    'The switches under On your attacks are named for the racial trait, trait, class feature or feat they come from: Hatred, Defensive Training, Pride, Power Attack.',
    'Hover over one, or press and hold it on a phone, to see where it comes from, when it applies and what it gives. A tap still switches it on or off.',
  ] },
  { v: '0.40.0', date: '2026-12-10', title: 'The 5-foot step', notes: [
    'The 5-foot step now follows the rule: once a round, and only in a round when you don’t otherwise move. After you step, Move, Run, Charge and Withdraw show ⊘ with the reason; after you walk, run, charge or withdraw, the 5-foot step does.',
    'Your move action stays open after a step, for anything that doesn’t move you: drawing a weapon, standing up, getting an item out. Full attack plus a 5-foot step works as it should.',
    'A step you took shows with a ✓; tap it to undo.',
  ] },
  { v: '0.39.0', date: '2026-12-10', title: 'Actions you took', notes: [
    'The Actions tab lists Full-round first, then Standard, Move, Swift or immediate, and Free.',
    'During a fight, an action you take is marked with a blue fill and a ✓. Once a section has nothing left for the round, it folds up to show just what you took, or why it’s closed (“traded for a second move”).',
    'Tap a taken action to undo it: the action comes back, and so does what it used, like a smite, a spell slot or a drawn weapon. Anything else that changed since stays as it is.',
  ] },
  { v: '0.38.0', date: '2026-12-10', title: 'Your own list label', notes: [
    'Build › Identity has a new List label field. What you type there shows under the name in your Characters list, in place of race, classes and HP, so you can tell your Monday night character from your Saturday one.',
    'Sample characters now show race and classes the same way your own characters do, with any archetype after a dot, and what each one shows off on a second line.',
  ] },
  { v: '0.37.0', date: '2026-12-10', title: 'Filling the gaps', notes: [
    'We checked every list against the ten books. 229 spells printed on another spell’s page were missing and are now in: Summon Monster 2–9, Summon Nature’s Ally 2–9, Beast Shape II–IV, Protection from Chaos, Good and Law, and the Mass, Greater, Lesser and Communal versions, each with a summary.',
    'The 22 improved familiars (imp, quasit, pseudodragon, homunculus and the rest) are in the familiar list, with the caster level they need.',
    'Favored class options: 39 that were missing are in, the last option on each race’s list (a wizard now has options for 18 races, not only dwarves).',
    'New in the lists: the unarmed strike and firearm bullets, pellets and cartridges; the Favored Son/Daughter and Outlander traits; Bag of Tricks, the Ultimate Wilderness kits, armor and shield spikes and the locked gauntlet.',
    'Fortification and spell resistance armor abilities now come one per grade, each with its own price.',
    'Trappers get boxes for their ranger traps at 5th level and every two levels after, and bloodline and domain spells now name the spell as the spell list does.',
    'Fixed: Golem manuals, figurines, crossbow bolts and Black Sheep showed the wrong book page.',
  ] },
  { v: '0.36.0', date: '2026-12-10', title: 'Class choices', notes: [
    'Build has a new Class choices card with a box for every choice your class makes: rage powers, rogue, slayer, ninja, investigator and vigilante talents, hexes, discoveries, exploits, magus arcana, mercies, cruelties, bloodlines, domains and subdomains, inquisitions, blessings, mysteries, curses and revelations, orders, spirits, patrons, arcane schools, shifter aspects, favored enemies and terrains, fighter weapon training groups and versatile performances.',
    'Tap an empty box to pick from its list, which shows only what that box takes: an oracle’s revelation box shows her mystery’s revelations, and a rogue’s advanced talents appear from her 10th-level box on. 1,475 choices from our ten books, each with a short summary.',
    'Picks show what they need: a rage power that builds on another, or one above the level of its box, gets a ▲. Tap a pick to see its powers, bonus spells, class skills and bonus feats, change it or remove it.',
    'Your bloodline’s bonus feats now fill the list for a sorcerer’s or bloodrager’s bloodline feat slots.',
    'Optional picks (bard masterpieces, wizard arcane discoveries, cleric variant channeling, monk vows, gunslinger and swashbuckler dares) have a + Add box of their own.',
    'Menu → Compendium has a Class choices list too, with a Kind menu to narrow it.',
  ] },
  { v: '0.35.0', date: '2026-12-10', title: 'Bonus feat lists', notes: [
    'Class bonus feat slots now open the right list: a monk’s slot shows only the monk bonus feats for that level, and the feats come without their prerequisites, as the class allows.',
    'Rangers pick a combat style on the class card (Build → Classes & levels). The combat style slots then show that style’s feats, growing at 6th and 10th; prerequisites are waived.',
    'Archetypes change the lists too: a Zen Archer’s slots use its archery list, an Ironskin Monk swaps in Power Attack and the sunder feats, a Wave Warden gets its aquatic slots at every level they come, and so on for every archetype in our books.',
    'Feats a class or archetype hands you by name now fill their box for you: an alchemist’s Brew Potion and Throw Anything, a monk’s Improved Unarmed Strike and Stunning Fist, a gunslinger’s Gunsmithing and many more.',
    'Sorcerers get bloodline feat slots at 7th, 13th and 19th, and bloodragers at 6th and every three levels after.',
    'When a slot waives prerequisites, the feat list stops flagging them and says so: “(not needed: Ranger 2 waives them)”.',
  ] },
  { v: '0.34.0', date: '2026-12-10', title: 'The Advanced Race Guide', notes: [
    'The Advanced Race Guide is now in the feat, spell, item and weapon lists, as it already was for races and archetypes: 184 more feats (like Adaptive Fortune and Elven Battle Training), 90 more spells, 114 more items, 14 more weapons and 5 more magic weapons, armors and abilities, each with a summary.',
    'Feats that need a race now check it: an elf feat on a dwarf shows “▲ You’re missing: Elf”. Half-elves and half-orcs count as human too, and drow as elves.',
    'The feat list has a “My race” button that shows only your race’s feats.',
    'New race gear in the weapon list: dwarven longaxes and longhammers, the ratfolk tailblade, claw blades for catfolk and tail attachments for kobolds with Tail Terror.',
    'Fixed: Cutthroat’s Apprentice, a magic short sword from Ultimate Equipment, was missing from the weapon list.',
  ] },
  { v: '0.33.0', date: '2026-12-10', title: 'Feat slots', notes: [
    'Build → Feats now shows a box for every feat slot you have, labelled with what gives it: Level 1, Level 3, your race’s bonus feat, Fighter 2 and so on.',
    'Tap an empty box to pick its feat. A class bonus slot opens the list showing only the kind it takes (“✓ Combat feats only ×”); tap the × to see everything. A feat that isn’t the right kind gets a ▲, but it doesn’t stop you.',
    'Feats your class or race hands you, like a wizard’s Scribe Scroll or a ranger’s Endurance, fill their box for you.',
    'Your feats were placed into slots for you. Feats that don’t fit an open slot wait under “Not in a slot” with a ▲; tap one to move it, or keep it there if it came from an item or your GM.',
    'Tap a feat to see it, change it, or move it to another slot. Menu → Look → Feat slots: Boxes (grouped by where they come from) or List (one row per slot).',
  ] },
  { v: '0.32.0', date: '2026-12-10', title: 'A welcome, moving numbers and friendlier empty spots', notes: [
    'A first visit opens a welcome screen: make your own hero, or try one of the sample heroes (each with its crest). Menu → About → Show the welcome screen brings it back.',
    'Numbers on the Sheet count up or down when they change, with a short glow (blue going up, orange going down), and the HP bar slides. Menu → Look → Motion turns it off; it’s always off if your phone is set to reduce motion.',
    'Empty spots (no weapons, an empty pack, no daily uses, no buffs, no spell lists, nothing active) show a small drawing in your class colour and what to do next.',
    'Fixed: a brand-new hero’s Build tab could fail to draw.',
  ] },
  { v: '0.31.0', date: '2026-12-10', title: 'A proper display font', notes: [
    'Character names, card titles, crests and the loading screen now use Cinzel, carved capitals in the style of a fantasy book cover.',
    'Menu → Look → Display font: Cinzel, Alegreya, IM Fell English, Marcellus, Cormorant, Uncial or the phone’s own book serif. Each choice is shown in its own font, and all of them work offline.',
    'Item, weapon and magic ability names are now in title case: “Brass Knuckles”, “Bag of Holding”, “Bec de Corbin”.',
    'Gear you already carry follows along if it still has the name it came with; anything you renamed keeps your name.',
  ] },
  { v: '0.30.0', date: '2026-12-10', title: 'Ribbons and the Hero Ledger mark', notes: [
    'Every card has a heading with its own icon on a bookmark ribbon hanging from the top edge, in your character’s class colour (blue when Class colours are off).',
    'The Menu button is now the Hero Ledger book-and-d20 mark. It still opens the Menu.',
    'A short loading screen with the mark while the app starts.',
    'Menu → Look: Card headings (Ribbon, Tab or Plain) and App mark (on the Menu button, or at the left of the top bar with the usual menu button).',
  ] },
  { v: '0.29.0', date: '2026-12-10', title: 'Hero banner', notes: [
    'The top of the Sheet is now your character’s banner: a crest, the name in a book-style lettering, race, class and deity, the HP bar, and AC, initiative and speed.',
    'The crest is a shield with your character’s initials and a badge for their class (a sun for clerics, a book for wizards, a paw for companions). It shows in your character list too.',
    'Build → Identity: type your own crest letters (up to 3), or add a picture from your phone to use instead of the crest. Pictures stay on your phone and in backups; share links leave them out.',
    'Each class family has its own colour on the crest and banner: gold for divine casters, steel for fighters, violet for arcane, green for nature, rose for skill classes, red for ragers, sky blue for monks. It’s only decoration.',
    'Multiclass characters get a split shield: a line from corner to corner, with the second class’s colour on one side. A one-level dip, or two classes of the same family, keeps one colour.',
    'Menu → Look: a Compact banner (one row, more of the sheet on screen) and Class colours on or off.',
  ] },
  { v: '0.28.1', date: '2026-12-10', title: 'Tidying the look', notes: [
    'One set of corner roundings, text sizes and weights across every screen.',
    '“Use” and “Cast” buttons now look the same everywhere, and are easier to read in the dark theme.',
    'The Actions tab’s buttons are calmer: a blue edge instead of a full blue outline (your own actions get a double edge).',
    'Rest, Start combat and Add a level have proper icons. Add a level no longer uses ▲, which in this app means “outside the usual rules”.',
    'Counters you made yourself (Channel Energy, Rage and so on) get the matching icon from their name.',
  ] },
  { v: '0.28.0', date: '2026-12-10', title: 'Tap feedback', notes: [
    'Buttons press in while your finger is on them, and every tap leaves a quick blue ripple where you touched.',
    'On phones that allow it (most Android phones), each tap gives a short buzz, a little firmer for a card’s main button. Menu → Look → Vibrate on taps turns it off. iPhones don’t let web apps vibrate, so they get the ripple only.',
  ] },
  { v: '0.27.0', date: '2026-12-10', title: 'Paper doll', notes: [
    'The Worn card on the Gear tab now has a figure in the middle, with the slots down each side at about the height they’re worn.',
    'Whatever is worn lights up on the figure in blue: helmet, headband, cloak, armour, belt, rings, boots, and what each hand holds. Something worn outside the usual rules shows in orange.',
    'Tap a part of the figure to open that slot, the same as tapping the slot itself.',
  ] },
  { v: '0.26.0', date: '2026-12-10', title: 'Icons', notes: [
    'Small icons make the sheet quicker to scan: a fist for Strength, a feather for Dexterity, a shield for AC, a tower for Fortitude and so on.',
    'Blue icons are defence (AC, saves, HP) and orange ones are offence (attack bonus, weapons, initiative). Each icon also has its own shape, so colour is only a hint.',
    'Gear shows what each item is (armour, shield, potion, scroll, wand, arrows) or where it’s worn (head, neck, ring, feet…). The Worn card’s slots and the Daily tab’s counters have icons too.',
    'This “What’s new” note, shown once after each update. Menu → What’s new lists every version.',
  ] },
  { v: '0.25.0', date: '2026-12-10', title: 'Book choices', notes: [
    'Menu → Books: switch off books your game doesn’t use. Their feats, spells, gear, classes, races and the rest leave that character’s lists.',
    'Each character keeps its own choice, so two campaigns can differ. A choice can be copied from another character.',
    'Anything a character already has from a switched-off book stays, marked ▲.',
  ] },
  { v: '0.24.1', date: '2026-12-10', title: 'Two fixes', notes: [
    'Armour, shields and weapons made for a Small character weigh half as much (and more for Large).',
    'Daily uses count headbands and other worn ability bonuses, but not spells or conditions.',
  ] },
  { v: '0.24.0', date: '2026-12-10', title: 'Summoner’s eidolon', notes: [
    'Summoners get “+ Eidolon”: pick a base form, then spend evolution points from a list of 67 evolutions.',
    'New sample character: Tibbet Larkspur, a gnome summoner, with his eidolon Bramblejack.',
  ] },
  { v: '0.23.0', date: '2026-12-10', title: 'Homebrew', notes: [
    'Menu → Homebrew: make your own feats, spells, gear, weapons, traits, companions and familiars. They appear in the lists beside the official ones.',
    'Send your homebrew to your players as a file; importing it adds the entries to their lists.',
  ] },
  { v: '0.22.0', date: '2026-12-10', title: 'Compendium', notes: [
    'Menu → Compendium: browse every list without adding anything.',
    'Every list can be sorted (by level, cost, weight and so on).',
  ] },
  { v: '0.21.0', date: '2026-12-10', title: 'Companions', notes: [
    'Animal companions, mounts and familiars with their own sheets. The paw button in the top bar switches between you and them.',
  ] },
  { v: '0.20.1', date: '2026-12-10', title: 'Report a problem', notes: [
    'Menu → Report a problem: describe what went wrong and send it from your phone, with the character attached if you like.',
  ] },
  { v: '0.20.0', date: '2026-12-10', title: 'Sample characters', notes: [
    'Menu → Sample characters: ready-made heroes to try the app with.',
  ] },
];
