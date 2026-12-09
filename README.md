# Hero Ledger

A phone-first character sheet for first-edition d20 fantasy play, built on the open (OGL) rules.
It's a progressive web app: open the site once in Chrome on Android, choose **Add to Home screen**
(or **Install app**), and it runs offline from then on.

## What it does (v0.5)
- Live math: ability modifiers, HP (with Con × level), AC / touch / flat-footed, saves, initiative,
  BAB, CMB / CMD, attack bonuses with iterative attacks, damage, skill totals, carrying capacity.
- Bonus stacking: same-type bonuses don't add up (dodge, untyped and circumstance do); penalties always add.
- Tap any number to see how it adds up.
- HP tracker with temp HP and nonlethal damage.
- Effects tab: switch buffs, combat options and conditions on and off. A starter list of common spells,
  rage, inspire courage, Power Attack and friends (their numbers follow your BAB), 18 conditions with
  their rule effects (lose Dex to AC, half speed, size change), and your own custom effects.
  Changed numbers on the sheet get a ▲ or ▼ mark.
- Gear tab: inventory with weights, worn armor and shields (AC, max Dex, check penalty, spell failure,
  slower speed), carried load with its penalties, money with gain/spend and change-making, and ammunition
  you can count down from the Sheet. A starter list covers the standard armor, shields, ammo and kit.
- Daily tab: a Rest button (heals, refills uses and slots, ends buffs, eases fatigue, with Undo), daily-use
  counters worked out from level and ability (rage, channel energy, ki, bombs, wand charges, your own), and
  spell lists for prepared or spontaneous casters with bonus spells, save DCs and concentration.
- XP with slow/medium/fast tracks, and an Add a level button that picks the class (yours first, then
  multiclass options) and records the HP you rolled.
- The ☰ button in the header opens the menu: characters, backups (with a reminder when one is overdue),
  theme, text size, and a keep-the-screen-on switch that dims the app after a while.
- Deletes happen at once with Undo instead of pop-ups; swipe left or right to change tabs.
- Several characters, saved on the device, with JSON backup export and import.

## Files
- `rules.js`: rules math only (no UI). `tests.html` checks it; open it in a browser.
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

## Licensing
Code and design are original. Game mechanics are Open Game Content under the OGL v1.0a; see `OGL.txt`, which holds the
license text, its Section 15 notices and the Open Game Content / Product Identity designation.
