# Spell roll data (`tools/spell_rolls.tsv` → `r` in data/spells.js)

One line per spell whose damage or healing the sheet should roll: `Spell Name<TAB>{json}`. Lines starting with `#` are
comments. Spells whose dice are not damage or healing (durations, distances, random effects, summoned numbers) get no line.
`tools/build_spells.py` copies the JSON into the spell's `r` field. Read from the rules text; it is data, not wording.

## Fields

| field | meaning |
| --- | --- |
| `k` | `"dmg"` damage, `"heal"` healing, `"temp"` temporary hit points |
| `d` | the dice of one step, `"1d6"`, `"4d6"`, `"1d4"` |
| `per` | the dice grow with caster level: groups = floor(CL / per) (1d6 per level → 1; per two levels → 2). Leave out for fixed dice |
| `from` | with `per`: the first group comes at this level and one more every `per` levels after (groups = 1 + floor((CL − from) / per)) |
| `max` | most groups (1d6 per level, maximum 10d6 → 10) |
| `plus` | flat number added (magic missile 1d4+1 → 1) |
| `lvl` | add caster level × this (cure light wounds: 1) |
| `lvlMax` | cap on the `lvl` part (cure light wounds: 5) |
| `lvlDiv` | add caster level ÷ this, rounded down, capped by `lvlMax` (spiritual weapon: 3, max 5) |
| `t` | damage type in plain words: `"fire"`, `"cold"`, `"acid"`, `"electricity"`, `"sonic"`, `"force"`, `"negative energy"`, `"positive energy"`, `"bludgeoning"`, `"untyped"`, `"fire and divine"`, `"nonlethal"` |
| `atk` | needs an attack roll: `"rt"` ranged touch, `"mt"` melee touch, `"r"` normal ranged, `"m"` normal melee, `"bw"` its own attack of your base attack bonus + Wisdom modifier, with extra attacks at −5 each (spiritual weapon) |
| `n` | several rays, missiles or strikes, each rolled on its own: `{"base": 1, "from": 1, "every": 2, "max": 5}` → count = min(max, base + floor((CL − from) / every)) at CL ≥ from (magic missile). Fixed count: `{"base": 3}` |
| `undead` | `true` when the spell heals the living and harms undead, or the reverse (cure and inflict spells) |
| `x` | extra parts rolled alongside, each `{d, per?, from?, max?, plus?, t}` (ice storm: 3d6 bludgeoning + x 2d6 cold) |
| `note` | at most 10 words of our own for what the dice leave out ("then 1 round of 1d4 acid", "per round while in the cloud", "x2 vs undead") |

The save (half, negates) is already in `sv`; don't repeat it. When a spell's dice change by a target type (more vs undead),
give the usual case and say the other in `note`. Pick the main damage when a spell has several modes and name the rest in `note`.

## Examples

```
Fireball	{"k":"dmg","d":"1d6","per":1,"max":10,"t":"fire"}
Scorching Ray	{"k":"dmg","d":"4d6","t":"fire","atk":"rt","n":{"base":1,"from":3,"every":4,"max":3}}
Magic Missile	{"k":"dmg","d":"1d4","plus":1,"t":"force","n":{"base":1,"from":1,"every":2,"max":5}}
Cure Light Wounds	{"k":"heal","d":"1d8","lvl":1,"lvlMax":5,"t":"positive energy","undead":true,"atk":"mt"}
Shocking Grasp	{"k":"dmg","d":"1d6","per":1,"max":5,"t":"electricity","atk":"mt"}
Ice Storm	{"k":"dmg","d":"3d6","t":"bludgeoning","x":[{"d":"2d6","t":"cold"}]}
Acid Arrow	{"k":"dmg","d":"2d4","t":"acid","atk":"rt","note":"more 2d4 each round, 1 round per 3 levels"}
```

(`atk` on a cure spell means the touch attack only matters against an unwilling target, such as undead.)
