# Standard attributes (`a` on table rows; hero-ledger-sources/attrs/<table>.jsonl)

Every entry with rules text (class features, archetype features, class choices and their powers, feats, traits, racial
traits, items, magic weapon/armor abilities, spells, evolutions) can carry the same attribute object `a`, read from its
rules text by `tools/extract_attrs.py` (patterns) and corrected by hand or by helpers in `tools/attr_fixes.jsonl`
(a fix line replaces the fields it names). Data, not wording: OGL rules facts, our own short labels.
Dice stay where they are (`r`, format in tools/spell_rolls.md / tools/power_rolls.md).

| field | meaning | example |
| --- | --- | --- |
| `act` | action to use it: `standard`, `move`, `swift`, `immediate`, `free`, `full` (full-round), `none` (always on) | `"swift"` |
| `use` | how often, the class-feature counter format: `{base, perLevel, at, ability, rounds, t}`: base + perLevel × level + ability modifier, plus 1 for each level in `at` reached (uses that step up at set levels; a level listed twice adds 2), per day (`rounds`: rounds per day); `t` the phrase in short | `{"base":3,"ability":"wis","t":"3 + Wis a day"}` |
| `sv` | saving throw: `{s: fort/ref/will, e: half/negates/partial/""}` | `{"s":"will","e":"negates"}` |
| `dc` | save DC: an ability key for 10 + ½ level + that ability, or a number | `"cha"`, `15` |
| `atk` | attack it needs: `mt` melee touch, `rt` ranged touch, `m` melee, `r` ranged | `"rt"` |
| `rng` | range in feet (number) or `touch`, `personal`, `close`, `medium`, `long`, `sight` | `30` |
| `area` | area: `30-ft cone`, `20-ft radius`, `60-ft line` | `"30-ft cone"` |
| `dur` | duration, short: `1 round`, `1 round/level`, `Cha rounds`, `1 min/level`, `instant`, `permanent` | `"1 round/level"` |
| `cond` | conditions it causes (condition keys) | `["shaken"]` |
| `ends` | conditions it removes or ends | `["fatigued"]` |
| `bon` | static bonuses it grants: `[value, type, on]` (text-form; the sheet does not apply them yet) | `[[2, "morale", "Will saves"]]` |

Leave out what doesn't apply. `act`, `use` and `sv` are what the sheet acts on first (Combat actions, automatic
counters, save DCs); the rest feeds the compendium's filters.
