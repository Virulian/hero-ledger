# Hero Ledger

A phone-first character sheet for first-edition d20 fantasy play, built on the open (OGL) rules.
It's a progressive web app: open the site once in Chrome on Android, choose **Add to Home screen**
(or **Install app**), and it runs offline from then on.

## What it does (v0.89)
- Live math: ability modifiers, HP (with Con × level), AC / touch / flat-footed, saves, initiative,
  BAB, CMB / CMD, attack bonuses with iterative attacks, damage, skill totals, carrying capacity.
- Bonus stacking: same-type bonuses don't add up (dodge, untyped and circumstance do); penalties always add.
- Tap any number to see how it adds up.
- HP tracker with temp HP and nonlethal damage.
- Monks (0.88): `rules.js syncMonk` keeps an Unarmed strike row (`fromClass: 'monk|unarmed'`, no hand slot) for original and
  unchained monks, with monk dice by level and size worked out in compute; `flurryOf` gives the flurry attacks (original:
  −2, monk levels as BAB, two-weapon extra attacks; unchained: one or two extra at the top bonus) for the unarmed strike or a
  held monk weapon; a ki chip in the attack drawer adds an attack and spends 1 ki. Ki strike notes and maneuver training too.
- Class ability rolls (0.53): R.classRolls works out Channel Energy (cleric, warpriest, paladin and antipaladin channels), Lay on Hands with mercies, Touch of Corruption, Fervor, alchemist bombs (splash, DC, discoveries that change a bomb) and Smite Evil/Good. Combat actions and Daily Use roll them in the spell drawer; Heal me (and your companions); a smite adds a chip to attack rolls.
- Class choice power rolls (0.54): tools/power_rolls.tsv (format in tools/power_rolls.md) puts roll data `r` on domain, bloodline, school and other powers and on revelations, hexes and exploits; the Combat tab lists the ones your class level has reached and rolls them in the spell drawer with the class level as caster level.
- Data foundation (0.55): `tools/books.json` is the one book list every fetch/build script reads (via `tools/books.py`; the OGL Section 15 book lines come from it). `python -I -X utf8 tools/build_all.py [--fetch] [--only …]` rebuilds every `data/*.js` table from the downloaded pages, which live outside the repo in `../hero-ledger-sources/aon` (never committed). Builders hand each entry's full rules text to `tools/textstore.py` (→ `../hero-ledger-sources/text/<table>.jsonl`; feat and equipment pages from `tools/fetch_details.py`). `tools/audit.py` writes `../hero-ledger-sources/ledger.sqlite` (every table plus child tables and the text, for SQL checks; the app never reads it) and `audit.md` (broken links, per-book coverage against the rules site, dice without roll data, text coverage).
- Rules text and attributes (0.56): the builders fill a rules-text store (`hero-ledger-sources/text`); `tools/extract_attrs.py` reads the standard attributes of `tools/attributes.md` (action, uses a day, save and DC, attack, range, area, duration, conditions, bonuses) by pattern, with corrections in `tools/attr_fixes.jsonl`; `tools/ship_rules.py` writes `data/text/<list>.js` (full text plus attributes, keyed as the app looks them up) and `data/text/index.js` (content hashes). The lists load them lazily; the service worker keeps them in their own cache across releases. Every list's picker shows the text, attribute tags and rules filters.
- Counters from the rules text (0.57): `tools/ship_rules.py` also writes `data/text/uses.js` (uses a day of feats, traits, racial traits, class/archetype features, class choices and their powers, by lower-case name); `rules.js syncRuleUses` adds a counter for each one the character has (`fromRule`), skipping hand-made class/race/trait counters, adopting a same-name counter, and keeping deleted ones in `c.usesOff`. `trackerMax` rounds down after the base; uses that step up at set levels list those levels in `at` (0.74: about 160 stepped counts checked one by one against their rules text, in `tools/attr_fixes.jsonl`). A rule counter follows later corrections unless the player changed its numbers (`ruleU` keeps the numbers it was made with).
- Combat actions from the rules text (0.58): `data/text/uses.js` entries carry `u` (uses), `a` (action), `s` (save) and `d` (DC); `rules.js ruleThingsFor` lists what the character has, `ruleDc` works out 10 + ½ level + ability; app.js `allActions` adds a `rule:` action for each one with an action type (immediate goes in the swift section), skipping any a built-in action already covers by name or counter.
- Wands, scrolls and potions (0.52): using a wand's charge (Combat or Daily), or Use/Drink on a scroll or potion in Gear, rolls the spell inside it, found by name ("Wand of Magic Missile (CL 3)"). Without a caster level in the name it uses the lowest for the spell's level, and the lowest save DC.
- Spell attacks and concentration (0.51): rays and touch spells roll an attack for each ray (ranged touch from your ranged bonus, melee touch from melee, +1 for Weapon Focus (ray)); you say hit or miss, a confirmed 20 doubles the dice and bonuses. A concentration check with the DC for each distraction (defensively, hurt, grappled, weather…), Combat Casting's +4 where it counts.
- Spell rolls (0.50): 284 spells know their damage, healing or temporary hit point dice (tools/spell_rolls.tsv), scaled by caster level with caps, several rays/missiles, extra parts; casting rolls them, with the save DC, a spell resistance check, Empower/Maximize/Intensified chips, Surprise Spells, Heal me, and your own dice. Combat maneuver rolls CMB.
- More damage chips (0.49): Knife Master d8s/d4s, Accomplished Sneak Attacker, ranged-only and firearm-only sneak attacks, archetype sneak attack progressions, Bold Strike and Extreme Prejudice d8s, Studied Strike, Precise Strike, Vital Strike, and holy/unholy/axiomatic/anarchic/bane/valiant weapons as chips (bane adds its +2 to hit).
- Sneak attack and burst dice (0.48): sneak attack dice counted from every class that has them (stacking); a chip on each attack roll, or a line on the Combat tab that waits for your next attack; never multiplied on a crit. Burst weapons (flaming, icy, shocking, corrosive) add their d10s on a crit, thundering its d8s.
- Attack rolls (0.47): taking an attack or full attack on the Combat tab (or tapping a weapon's to-hit on the Sheet) rolls each attack after the target question; a crit threat comes with its confirmation roll; you say hit, crit or miss (only the GM knows the AC) and damage rolls, multiplied on a crit (extra dice like flaming once). Your own dice: tap each d20, then type what your damage dice came to.
- Dice (0.46): tap a skill, save, initiative, CMB or ability to roll it (Settings → Look → Dice: Roll for me, I roll my own, Off). Your own d20 can be typed in instead; sometimes-bonuses are chips on the roll, or queued for the next roll from their line; Take 10 / Take 20 for skills; a roll log (last 50 per character) on the Combat tab to copy for the GM.
- Skills tab (0.45): each skill spells out its total ("3 ranks · +3 class · +5 Str · −5 armor") with tags for its ability, class skill, armor penalty and trained only; bonuses that only count sometimes (Pride, Stonecunning, a druid's home terrain) as lines under the skill; a By ability toggle; a paper-sheet table in Settings → Look → Skills.
- Combat tab (0.42, replacing the Actions and Effects tabs): hit points, defenses with the bonuses that only count sometimes beside each row (AC vs giants, CMD vs trip, saves vs poison), what's on you (Apply condition, Add effect) and your turn. Its effects part: switch buffs, combat options and conditions on and off. A starter list of common spells,
  rage, inspire courage, Power Attack and friends (their numbers follow your BAB), 18 conditions with
  their rule effects (lose Dex to AC, half speed, size change), and your own custom effects.
  Changed numbers on the sheet get a ▲ or ▼ mark.
- Gear tab: inventory with weights, worn armor and shields (AC, max Dex, check penalty, spell failure,
  slower speed), carried load with its penalties, money with gain/spend and change-making, and ammunition
  you can count down from the Sheet. A starter list covers the standard armor, shields, ammo and kit. Armor, shields
  and weapons weigh by their wearer's size (half for Small, double for Large): the weight box keeps the Medium weight.
- Daily tab: a Rest button (heals, refills uses and slots, ends buffs, eases fatigue, with Undo), daily-use
  counters worked out from level and ability (rage, channel energy, ki, bombs, wand charges, your own; a worn headband
  or belt counts, a spell like eagle's splendor doesn't), and
  spell lists for prepared or spontaneous casters with bonus spells, save DCs and concentration.
- XP with slow/medium/fast tracks, and an Add a level button that picks the class (yours first, then
  multiclass options) and records the HP you rolled.
- The menu button in the header opens the menu: characters (each in its own box, the open one with a double border, with
  Edit (0.89), Books, Duplicate, Share (0.88.5), Export and Delete icons; New character, Export all and Import below, with a reminder when a backup is overdue),
  the party, samples, compendium and homebrew. The gear beside it (0.88.4) opens the settings: Look (theme, text
  size), Screen (keep the screen on, dimming), What's new, Report a problem and About.
- Deletes happen at once with Undo instead of pop-ups (since 0.88.1 an undo arrow in the header until your next
  change; the message itself fades after a few seconds); swipe left or right to change tabs.
- Menu cards fold (0.88.2): tap a heading to open or close it; Characters starts open, and each card remembers its state.
  The whole header strip is the tap target (0.88.3).
- Several characters, saved on the device, with JSON backup export and import.
- Worn slots on the Gear tab: a paper doll with the standard magic-item slots plus right and left hands.
  Two-handed weapons fill both hands. A full slot offers Swap or Wear both (flagged ▲, for GM exceptions).
- Slot tags on every item (guessed from the name and kind, editable), a Wondrous items list of common magic
  items, and the carried list grouped by slot or sorted by name or weight. Items worn outside their tags are flagged ▲.
- Combat rounds: Start combat, Next round and End. Spell buffs ask for the caster level and count down; songs and rage
  spend their daily rounds each round; one-round options (charge, fighting defensively, total defense) switch off on the
  next round; conditions can last a set number of rounds. Ending a fight switches timed effects off or keeps them paused.
- Combat tab, All actions: what you can do this turn, sorted into standard, move, full-round, swift and free, one action to a row,
  your own actions first, then the built-in ones simplest first. Attacks come from the
  weapons in your hands; Draw or swap picks another from your gear or improvises one (−4). Taps do the thing (spend a
  wand charge, cast from your spell list, start a song, charge) and, during a fight, grey out that action type until
  Next round, with Undo. Trading a standard action for a second move is handled. Add your own actions that show a skill,
  CMB or attack, switch on a buff or spend a counter; hide built-in ones you never use.
- The Build page opens from the Edit pencil on each character's box in the menu (0.89; it was a header button before) and is laid out
  as 9 numbered steps in the order you make a character: Name, Ability scores, Race, Alignment and deity, Class (levels, class
  choices, companions), Skills (ranks), Feats and traits, Weapons and gear (armor from the item list), Finishing touches (HP, AC,
  other bonuses, look, notes). `BUILD_STEPS` + `buildParts(c)` in app.js feed both the page and New character, which walks the
  same steps one screen at a time (tab `create`, `settings.wizard {id, step}`; Finish later keeps the place, resumed from the
  Sheet strip or the menu). The bottom bar is for play.
- Weapon list: every weapon from the Core Rulebook, the Advanced Player's, Advanced Class and Advanced Race Guides and
  the six Ultimate books (the ten books), searchable and filterable (simple / martial / exotic / firearms, melee / ranged, ones you're proficient with).
  Picking one fills in the attack line (damage for your size, crit, two-handed Str, range and specials in the notes),
  and a "Full rules" link opens its Archives of Nethys page. Also on the Combat tab: Draw or swap → Pick up a weapon.
- Weapon proficiency worked out from your class (bard, rogue, monk, wizard and druid named weapons included), or set by
  hand for custom classes; weapons you aren't proficient with are marked and take −4.
- Feat list: all 1,301 feats from the ten books, each with a one-line summary in our own words, searchable and
  filterable (combat / general / metamagic / teamwork / style, counted for you, ones you qualify for). Prerequisites are
  checked against your scores, BAB, level, caster level, skill ranks, other feats and your race (half-elves and half-orcs
  count as human too), with ▲ for what's missing; class features are shown but not checked. "My race" lists your race's feats. Common feats count themselves (Toughness, Improved Initiative,
  the save and skill-pair feats, Dodge, Skill Focus, Weapon Focus and Specialization, Agile Maneuvers, Defensive Combat
  Training, Fleet, the Extra-use feats on daily counters), and Power Attack, Deadly Aim, Combat Expertise, Piranha Strike,
  Arcane Strike, Point-Blank Shot and Rapid Shot add their switch to the Combat tab. Make your own for anything else.
- Gear list on the Gear tab: armor, shields, ordinary gear, ammunition, and the wondrous items, rings, rods and staves
  from the ten books, searchable and filterable. Armor brings its numbers; magic items bring their slot and a
  one-line summary in our own words. "Add and wear it" puts an item straight into its slot.
- Magic items count while worn: resistance cloaks, protection rings, natural armor amulets, bracers of armor, ability
  belts and headbands, and items with a plain always-on bonus (such as +5 competence on Stealth). Bonuses of the same
  type don't stack, so a cloak and a resistance number typed on Build don't add up. Any item can be given bonuses by hand.
- Magic weapons and armor: give a weapon or armor special abilities from a list (flaming, keen, shadow, fortification…)
  and a material (mithral, adamantine, darkwood, cold iron, silver, dragonhide). Extra damage shows in the attack line,
  keen widens the critical range, armor abilities with a plain bonus count while worn, and mithral and darkwood change
  the armor's numbers and weight. Warns when abilities lack a +1 or go past +10, and shows what the magic costs.
  Specific magic weapons (flame tongue, frost brand…) are in the weapon list and magic armor and shields (elven chain,
  mithral shirt…) in the gear list.
- Spell list: add spells from the ten books, filtered to your class's list (including classes you typed in, like
  Skald) and by level. Tap a spell on the Daily tab for its details worked out at your caster level (close, medium and
  long ranges in feet, durations like "8 hours"), its save DC, a one-line summary in our own words, and your own notes.
  Spells you typed in by name get their details automatically when the name matches the list.
- Race list: 40 races from the Core Rulebook, Advanced Race Guide and Ultimate Wilderness (Build → Identity). Picking
  one sets size and speed and adds its ability adjustments (asking first whether the scores you typed already have
  them). Racial traits show a summary in our own words; always-on bonuses are counted, situational ones (+4 AC against
  giants) become switches on the Combat tab, once-a-day powers become counters on the Daily tab, and weapon
  familiarity, a bonus feat and extra skill ranks are counted too. Tap Swap next to a trait to see only the
  alternate racial traits that replace it, from those books,
  the Advanced Player's Guide and the Ultimate books.
- Class list: all 34 classes from the books (the unchained and occult classes come later). Each class card on Build
  lists the features you have at your level with a summary in our own words and what the app does with each:
  always-on bonuses are counted (fast movement, nature sense), situational ones become switches on the Combat tab
  that scale with level (rage, inspire courage, judgments), daily pools become counters on the Daily tab (ki,
  grit, lay on hands, channel energy), and bonus feats raise the feat count. A counter or switch you already made
  is taken over instead of doubled. A custom class named after one in the list can switch to it in one tap.
- Report a problem (settings): describe it, optionally include the character as a link, and send it through the phone's
  share sheet (or copy it). The app adds its version, the phone and browser, the tab you were on and the last few errors
  it hit, which it keeps on the phone only. Nothing is uploaded.
- Animal companions, mounts and familiars (Build → Companions & familiars), from 79 companions and 80 familiars in our
  books. Each gets its own sheet (the paw at the top switches) with Sheet, Combat and Skills tabs. A companion's
  Hit Dice, saves, Str/Dex bonus, natural armor, feats, tricks and its 4th- or 7th-level advancement follow its master's
  effective druid level (druid, hunter, ranger −3, cavalier, samurai, paladin from 5th; or set it by hand). A familiar
  takes half its master's hit points, their base attack and better saves, and the better of its own or their skill ranks;
  its Intelligence and natural armor grow with the master's level, and the master gets its gift (+3 Stealth for a cat…)
  and an Alertness switch. Natural attacks are counted: one attack adds 1½ Str, secondary ones −5 and ½ Str, no extra
  attacks for a high base attack.
- The summoner's eidolon (Build → Companions & familiars → + Eidolon): biped, quadruped, serpentine or aquatic, Small if
  you like, on its own sheet. Hit Dice (d10), base attack, saves, armor bonus, Str/Dex bonus, feats, skill ranks, ability
  increases, Devotion and Multiattack follow the summoner's level. Evolutions come from a list of the 67 in our books:
  the form's free ones are already there, the card shows points spent against the pool and natural attacks against the
  most allowed, and ▲ flags going over, a level or form it needs, or a missing evolution it builds on (claws need limbs).
  Natural attacks, ability increases, natural armor, improved damage, Skilled, legs, climb/swim/fly/burrow speeds, reach,
  energy attacks and Large or Huge are counted; the rest are reminders with a one-line summary. The unchained eidolon and
  the avian and tauric forms (books outside the ten) aren't in.
- A compendium (menu → Compendium): browse every rules list without a character in mind (feats, spells, gear and magic
  items, weapons, special abilities, traits, races, archetypes, companions, familiars, eidolon forms and evolutions), with search, filters and a
  Sort by choice (price, weight, level, damage, size, book… high to low or low to high), and add an entry to the open
  character from there. Every "Add from the list" picker gets the same sorting, and long lists show 60 more at a tap.
- Homebrew (menu → Homebrew, or "+ Make your own" under any list): your own feats, gear and magic items, weapons,
  spells, traits, animal companions and familiars, made in a form with that list's fields (an item's kind and slot, a
  spell's classes and levels, a companion's attacks, scores and growth…) and bonus lines like the Combat tab's. They join
  the lists with a Homebrew tag and filter, are counted like book entries, can be edited or deleted (with Undo), go in
  Export all, and can be sent as a file that adds them to another phone's lists. Characters keep their own copy.
- Book choices (the book icon on each character's box in menu → Characters, 0.88.4), per character, since one player may be in several campaigns: switch off any of the ten
  books but the Core Rulebook, and its classes, races, archetypes, feats, spells, gear, weapons, special abilities,
  traits, companions and eidolon evolutions leave that character's lists and the Compendium. Reprints stay while any
  of their books is on, and homebrew always stays. Each list ends with "Show N more from books switched off", which
  brings them back marked ▲. Anything the character already has from a switched-off book stays, with a ▲ on its card
  and a list in its Books drawer. Another character's choice can be copied over; it rides along in share links and backups.
- Icons (0.26): small line icons in the tab bar's style on the ability scores, HP, AC, saves, CMD, initiative, BAB,
  CMB, speed and attacks, on gear rows (by kind, name or slot), the Worn card's slots, weapon cards and daily counters.
  Each has its own shape; blue marks defence and orange offence, as a hint only. Our own drawings, in `icons.js`.
- Paper doll (0.27): the Worn card puts a figure between two columns of slots, each about the height it's worn.
  Filled slots light up blue on the figure (orange when outside the usual rules); tapping the figure opens that slot.
- Tap feedback (0.28): buttons press in while held, every tap leaves a short ripple (drawn outside the redrawn
  content, so it survives the redraw), and phones that allow it buzz briefly (8 ms; 16 ms for a card's main button).
  Taken on click, so scrolling never buzzes. Settings → Look → Vibrate on taps; reduced-motion keeps a plain fade.
- Look (0.28.1): style tokens for corners (--r-md 12px controls, --r-sm 6px tags, --radius 14px cards) and text on blue
  (--on-blue); weights 600/700/800 only. One tinted style for Use and Cast; Actions rows have a blue edge (double for
  your own). Text symbols in buttons replaced by icons; ▲ is kept for "outside the usual rules" only.
- Hero banner (0.29): the Sheet opens with the character's banner: crest or picture, name in a system serif, race,
  class and deity, HP bar, and AC / initiative / speed tiles. Crests (icons.js crestSvg) are a shield with initials
  (titles skipped; your own up to 3 letters in Build → Identity) and a class badge; the highest-level class picks one
  of seven families, each with a decorative colour (Settings → Look → Class colours, off = all blue). Multiclass: the next class
  with 2+ levels in another family splits the shield per bend (a light line, each half's fill and edge in its colour). A picture is cropped
  to 192 px JPEG, kept in the character and backups, and stripped from share links. Settings → Look → Sheet banner: Full
  or Compact. The Menu's character list shows each crest.
- Ribbons and mark (0.30): every card heading goes through head(title, icon) in app.js: a bookmark ribbon hanging
  from the card's top edge in the class colour (--tint, set on the page by applyTint), a tinted icon tab, or plain
  (Settings → Look → Card headings). The book-and-d20 mark (icons.js markSvg) is the Menu button, or sits at the left
  (Look → App mark). index.html has a loading screen with the mark; app.js fades it after the first draw (at least
  0.55 s from page start), and a CSS fallback fades it after 4 s if the app never starts.
- Display font (0.31): names, card titles, crests and the loading screen use var(--serif): Cinzel by default, or
  Alegreya, IM Fell English, Marcellus, Cormorant Garamond, Uncial Antiqua or the phone's book serif (Settings → Look →
  Display font; html[data-font], set early by a one-line script in index.html so the loading screen matches). The
  fonts are self-hosted Latin subsets in fonts/ (about 150 KB together, cached for offline), each under the SIL Open
  Font License with its OFL.txt beside it.
- Title case (0.31): item, weapon and magic-ability names in data/ are title case; rules.js titleCase() holds the rules
  (small words and units stay lower) and normalize() moves saved gear and attacks along when their name still matches
  their base entry.
- Welcome (0.32): a first visit (no saved store) sets settings.welcomed false and shows welcomeView() in place of
  the app (top bar and tabs hidden): Make my hero, the samples with crests, or "I have a backup". A sample picked
  there replaces the untouched blank hero (settings.blank remembers its id and stamp). Settings → About shows it again.
- Motion (0.32): after each render animateNumbers() counts changed numbers on the Sheet from old to new with a blue
  (up) or orange (down) glow and slides the HP bar; same tab and character only. Settings → Look → Motion; always off
  under prefers-reduced-motion.
- Empty spots (0.32): emptyState(icon, title, text) draws a class-tinted icon in a dashed ring with a short title.
- New heroes (0.32): freshHero() runs newCharacter through normalize, so a new hero has every field (it had no
  weaponProf before, and the Build tab failed to draw).
- Feat slots (0.33): rules.js featSlotList() lists every slot (character level, race traits with feat, class and
  archetype features with feat, a companion's Hit Dice) with what gives it and its kind, read from the feature's
  description by slotKind() (types such as Combat or Teamwork, or one named feat). placeFeats() runs in recalc once
  data/feats.js has loaded: feats keep feat.slot; unplaced ones go to a named slot, then a slot of their type, then an
  any-feat slot; named slots add their feat (feat.granted) and drop it when the slot goes; 'extra' means set aside.
  Build shows the slots as grouped boxes or one row per slot (Settings → Look → Feat slots); an empty slot opens the feat
  list filtered to its kind (removable), and a feat's card can change it or move it to another slot.
- Advanced Race Guide (0.34): the tenth book is in every list: 184 feats, 90 spells, 114 items, 14 weapons (with the
  "special" race gear: claw blades for catfolk, kobold tail attachments with Tail Terror), 3 magic abilities and 2 specific magic weapons, each
  with our own summary. Feat prerequisites name races (q.race), read by tools/build_feats.py; featUnmet() checks them
  with raceCountsAs() (half-elf and half-orc count as human, drow as elf, duergar as dwarf, svirfneblin as gnome). The
  weapons list also reads the site's Special table; weapon modifications are left out (a companion book). Item, weapon
  and ability names go through tools/titlecase.py in the build, so a rebuild keeps 0.31's title case.
- Bonus feat lists (0.35): tools/feat_grants.jsonl, curated from every class and archetype feature that mentions a
  bonus feat, says what each gives: fg grants (levels plus a named feat, a list by level ("choose"), feat types, the
  ranger's combat style or the bloodline list; np when prerequisites are waived) and fm changes to the class's own
  bonus feats (add to the list, set a new list, add types). tools/featgrants.py applies it in build_classes.py and
  build_archetypes.py, which also take --dumpall folder to write every feature's rules text for curation. Combat styles
  come from tools/combat_styles.json (the eleven from our books). rules.js grantKind() turns a grant into a slot with
  list/listName/noPrereq; slotFits() checks it, and the app hides unmet prerequisites a slot waives. Sorcerer and
  bloodrager bloodline feat slots are counted; their list waits for the bloodline choice.
- Class choices (0.36): data/choices.js (tools/fetch_choices.py downloads the Archives of Nethys list and detail pages;
  tools/build_choices.py keeps our ten books and takes summaries from tools/choice_summaries.tsv; --dump writes the rules
  text for summary writers). Entries: k kind, n, src, lv, pre/req, parent (mystery, domain, spirit), and for bloodlines,
  domains, mysteries and the like feats/spells/powers/skills. Which class feature hands out which kind at which levels is
  tools/choice_grants.json, applied as feature.ch by tools/featgrants.py in the class and archetype builds. rules.js
  choiceSlotList() makes the boxes, choiceFits()/choiceUnmet() check a pick, picks live on the class (cl.picks, copied
  with pickFromEntry so the sheet needs no data file), placePicks() frees picks whose box went. Build → Class choices
  shows them like the feat slots; the picker is list 'choices'.
- Audit (0.37): every list was compared with the Archives of Nethys source pages for the ten books. Fixed in the builders:
  build_spells.py reads every spell block on a page (variants share a page), build_companions.py reads the improved
  familiar table, build_traits.py every trait in a block, build_weapons.py short ammunition rows and the unarmed strike,
  build_arms.py one fortification / spell resistance entry per grade, build_items.py the missing gear and book pages.
  Left out on purpose: weapon modifications, siege engines, poisons (added in 0.69), trade goods, mounts and lodging, NPC classes.
- What's new: after an update the Sheet shows what changed since the version last seen, once ("Got it" hides it);
  settings → What's new lists every version. New installs start with it seen.
- Nine sample characters (menu → Sample characters), our own builds for trying the app: a dwarf two-handed fighter 6, an
  elf evoker 7, a human cleric 8 of Sarenrae, a gnome arcane duelist bard 5, a half-elf fighter 1 / wizard 5 /
  eldritch knight 4, a half-orc druid 6 with a wolf, a gnome summoner 6 with a four-armed eidolon, a level 20 grippli
  skald 9 / hunter 6 / duelist 5 riding a capybara, and a human
  unchained monk 6. Each is built fresh from the rules lists, as a new copy.
- Character traits and drawbacks (238, nearly all from Ultimate Campaign) on the Build tab. Steady bonuses are counted
  (trait bonuses don't stack with each other), "always a class skill" is ticked for you, situational ones become switches
  on the Combat tab and once-a-day ones get a daily counter. ▲ flags more traits than you get (two, plus one per
  drawback), two from the same category, a race trait for another race and a religion trait for another deity than the
  one on your sheet; taking them anyway is allowed. Traits that ask you to choose get a drop-down (which skill, which
  option, which class for Magical Knack's caster levels, Adopted's race) and the pick is counted; spell and school picks
  are noted. Make your own for traits from other books.
- Prestige classes from the Core Rulebook and the Advanced Player's Guide (18), taken from the Add a level drawer. Their
  requirements show on the class card and in the drawer: ✓ met, ▲ not met (naming what's missing), ? when the app can't
  check it (alignment, a deed). Taking one anyway is allowed. They use the prestige save table, add caster levels to the
  casting class you pick (spells per day, spells known and caster level follow), and their levels stack with base class
  features where the rules say so (channel energy, inspire courage, bombs). Option lists (defensive powers, mutagen
  discoveries) are listed rather than counted.
- Archetypes from the same books (plus the Advanced Race Guide), added on each class card. Features an archetype
  replaces are crossed out and stop counting (only at the levels it names, when it names some); features it changes
  stay and say so; its own features show with summaries and are counted like class features. Class skill, weapon
  proficiency, skill rank and diminished spellcasting changes are applied. Two archetypes that touch the same feature
  are allowed, since a GM may approve the pairing, but the card and the list flag the clash with ▲.
- Spells per day fill in from the class table at your class level; type a number to use your own instead.
- Favored class bonus on each class card: count +1 HP, +1 skill rank or your race's option, and the app adds them
  (race options that raise a bonus or a daily pool are counted too). Adding a level asks which one you take.
- Share a character as a link or QR code (the share icon on the character's box in menu → Characters). The whole character is packed into the part of
  the link after `#`, which browsers never send to the server; opening the link offers to add it.

## Files
- `rules.js`: rules math only (no UI). `tests.html` checks it; open it in a browser.
- `samples.js`: the sample characters as short recipes, and the builder that turns one into a character. `tests.html`
  builds each and checks its key numbers, so a change that moves one shows up.
- `icons.js`: the line icons (24×24 paths) and which icon a stat, gear item, slot or daily counter gets.
- `changes.js`: the patch notes, newest first. Add an entry with every release.
- `fonts/`: the display fonts (woff2, Latin letters only) and each one's licence (`*-OFL.txt`, SIL Open Font License).
- `homebrew.js`: the homebrew editor's fields per list, the checks every homebrew entry goes through (from the editor,
  a saved store or an imported file), and merging an imported file.
- `report.js`: the problem report text and the small error log kept on the phone.
- `share.js`: packs a character into a link. `qr.js`: a small QR code maker written from the QR spec.
- `data/`: rules lists (Open Game Content), loaded only when a list is opened. `weapons.js`, `feats.js`, `items.js`,
  `arms.js`, `spells.js`, `races.js`, `classes.js`, `archetypes.js`, `traits.js`, `companions.js`, `pet_tables.js` (the animal
  companion and familiar progression tables, built with `companions.js`; loaded at start like `eidolon.js`) and `eidolon.js` (the
  eidolon's base forms and evolutions, from `tools/fetch_eidolon.py` and `tools/build_eidolon.py`, summaries in
  `tools/evolution_summaries.tsv`) are built (plus `feat_fx.js`, the feats' bonuses from the codes in the third column of
  `tools/feat_summaries.tsv`, read with `tools/fxcode.py`, and `choice_fx.js`, the bonuses of class choices and their powers
  from `tools/choice_fx.tsv` via `tools/build_choice_fx.py`; both loaded at start so the math has them) from the Archives of Nethys tables and pages with `tools/` scripts;
  rule numbers and game terms only, and feat, item, magic arms, spell, racial trait, class feature and favored class
  option and archetype summaries in our own words. `classes.js` (base and prestige classes; prestige requirement checks
  are ours, in `tools/prestige_requirements.tsv`) is loaded at start, since the rules math needs it.
- `app.js`, `index.html`, `style.css`: the app.
- `sw.js`, `manifest.webmanifest`, `icons/`: offline and install support.
- `tools/make_icons.py`: redraws the icons (needs Pillow).
- `tools/bump.py X.Y.Z`: sets the version. **Run it before every release**, or phones won't notice the update.

## Local testing
`python -m http.server 8765` in this folder, then open http://localhost:8765.
Offline caching is off on localhost so edits show up straight away; add `?sw` to the URL to test it.

## Roadmap
1. ~~Core sheet~~
2. ~~Buffs, conditions and situational modifiers you can switch on and off~~
3. ~~Inventory: weight and load, worn armor feeding AC / max Dex / armor check penalty, money, ammo~~
4. ~~Spells and slots, daily-use counters, rest button, XP~~
5. ~~Polish~~
6. ~~Share characters by link and QR code~~
7. ~~Worn-gear slot view on the Gear tab~~
8. ~~Round tracker: song and buff durations count down~~ (0.8)
8b. ~~Actions tab: what you can do this turn, by action type, greyed out once used~~ (0.9)
9. ~~Feats as their own list, with switches for their bonuses~~ (0.11)
10. ~~Spell details: range, duration, save and your own notes~~ (0.14)
11. ~~Races from a list: ability adjustments, size, speed, languages, and racial traits with their bonuses counted~~ (0.15)
12. ~~Classes as a whole: every class from the books, with class features by level, their bonuses and daily uses,
    spells per day from the class tables, and favored class options~~ (0.16)
13. ~~Archetypes: pick one or more per class, with clashes flagged~~ (0.17)
14. ~~Prestige classes: requirements checked, spellcasting advanced, levels stacked~~ (0.18)
15. ~~Traits from a list, with their bonuses counted~~ (0.19)
16. ~~Companion sheet: animal companion and familiar~~ (0.21); ~~the eidolon, with evolutions~~ (0.24)
16b. ~~Compendium: every list to browse, search, filter and sort, with add-to-character~~ (0.22)
16c. ~~Homebrew: your own feats, gear, weapons, spells, traits, companions and familiars, tagged so they land in the right
    lists, counted like built-in entries, kept in Backup and shareable as a file~~ (0.23)
17. ~~Book choices: turn books on or off, per character, removing their entries from every list~~ (0.25); a finer
    choice per book (its classes, items, races and so on) if a table needs it; then add more books one at a time
18. ~~Icons, first set~~ (0.26) and ~~a paper-doll figure for the Worn card~~ (0.27); next: icons for spell schools,
    conditions and skills, and on the Actions tab
19. Visual identity: ~~hero banner and crests~~ (0.29), ~~the app mark, loading screen and ribbon headings~~ (0.30),
    ~~a display font~~ (0.31), ~~motion when numbers change, a first-run welcome and illustrated empty states~~
    (0.32). All seven ideas are done; next refinements come from what friends say.

Pathfinder Unchained (0.85): the eleventh book. Its barbarian, monk and rogue are classes of their own ("(Unchained)"),
with their own rage powers, ki powers, style strikes, rogue talents and rogue's edge skill unlocks; archetypes of the
original class can go on them, flagged ▲ when they change a feature the unchained class lacks. The unchained summoner
(0.86) has its own eidolon: a subtype (angel, demon, protean…) that picks its base form's free evolutions and adds more
by level, and the unchained evolution list. 0.87 adds its Signature Skill feat (skill unlocks for one skill) and the four
archetypes written for the unchained monk and summoner in our books (Black Asp, Sage Counselor, Fey Caller, Leshy Caller).
Its optional systems (stamina, alignment affirmations, esoteric components, skill unlocks for everyone, variant
multiclassing and the rest) and the feats that belong to them stay out for now. Left out for now: the occult classes; added book by book.

Healer's Handbook (0.90): the twelfth book and the first Player Companion, added whole because a player asked for druidic
herbalism (short code HH). Druidic herbalism is a choice of its own kind ("nature bond") in the druid's Nature bond box.
Replacement warpriest blessings are entries like "Healing (Restoration)" whose parent is the blessing they replace; hexes
only one archetype can take carry `only`. The two kineticist talents are out with the class.

On hold: an opt-in dice roller for players who want one.

## Licensing
Code and design are original. Game mechanics are Open Game Content under the OGL v1.0a; see `OGL.txt`, which holds the
license text, its Section 15 notices and the Open Game Content / Product Identity designation.
