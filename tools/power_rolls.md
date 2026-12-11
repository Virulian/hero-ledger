# Power roll data (`tools/power_rolls.tsv` → `r` on powers in data/choices.js)

One line per class choice power that the sheet should roll: domain, subdomain, bloodline, school, spirit, blessing and order
powers, plus revelations, hexes and exploits. Format: `Power Name<TAB>{json}`, or `Power Name#class<TAB>{json}` when the
same name works differently for one class (`Brain Drain#oracle`). Lines starting with `#` are comments.
`tools/build_choices.py` copies the JSON into the power's (or the revelation's, hex's, exploit's) `r` field. Read from the
rules text; it is data, not wording.

Only damage, healing and temporary hit points the character deals or gains as their own action get a line. No line for:
natural attacks (claws, bites, gore, tail: those go on the attack list), dice of rounds or durations, distances, random
tables, damage that only adds to weapon attacks, and powers that only change spells.

## Fields

Same as `tools/spell_rolls.md` (`k`, `d`, `per`, `from`, `max`, `plus`, `lvl`, `lvlMax`, `t`, `atk`, `n`, `undead`, `x`,
`note`), where the level is the class level of the class that has the power (domain powers: cleric level), plus:

| field | meaning |
| --- | --- |
| `ab` | add this ability's modifier: `"wis"`, `"cha"`, `"int"`, `"str"`, `"dex"`, `"con"` ("1d6 + your Wisdom modifier") |
| `sv` | the save, in the spell list's words: `"Reflex half"`, `"Fortitude negates"`, `"Will half"` |
| `dc` | the ability in the save DC when it's 10 + ½ class level + that ability: `"wis"`, `"cha"`, `"int"` |
| `u` | how often, at most 6 words: `"3 + Wis a day"`, `"once a day"`, `"at will"`, `"1 round per level a day"` |

`lvl` with a fraction: "+1 for every two cleric levels" → `"lvl": 0.5`. "1d6 per two levels" → `"d": "1d6", "per": 2`.
Leave out what doesn't apply. When the power has several modes, give the main damage and name the rest in `note`.

## Examples

```
Fire Bolt	{"k":"dmg","d":"1d6","lvl":0.5,"t":"fire","atk":"rt","u":"3 + Wis a day"}
Acid Dart	{"k":"dmg","d":"1d6","lvl":0.5,"t":"acid","atk":"rt","u":"3 + Wis a day"}
Breath Weapon	{"k":"dmg","d":"1d6","per":1,"t":"your energy type","sv":"Reflex half","dc":"cha","u":"once a day","note":"30 ft cone; more uses at 17th and 20th"}
Force Missile	{"k":"dmg","d":"1d4","lvl":0.5,"t":"force","u":"3 + Int a day","note":"always hits, like magic missile"}
Rebuke Death	{"k":"heal","d":"1d4","lvl":0.5,"t":"healing","u":"3 + Wis a day","note":"only on a creature below 0 hit points"}
Brain Drain#oracle	{"k":"dmg","d":"1d4","per":1,"t":"untyped","sv":"Will negates","dc":"cha","note":"then a Knowledge check with its bonus"}
Brain Drain#shaman	{"k":"dmg","d":"1d4","per":2,"t":"untyped","sv":"Will negates","dc":"wis","note":"then a Knowledge check with its bonus"}
```
