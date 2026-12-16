# The Last Bell: full game design

Source plan: castle building + siege, local failure, honest replay. This file is the contract for everyone building it.
Owner's priorities: **bigger collapses, clever puzzles, tense defending**. No community features and no campaign in this round.

## Non-negotiables
1. **Local failure.** Every piece, engine, ladder and unit is its own physical thing. No shared health bars, no scripted wall collapse.
2. **Explainable.** Every loss leaves events a player can follow. Observed facts and inferred causes are separate fields.
3. **Smart people.** Nobody stands around in the open waiting to be hit. See "Raider thinking".
4. **Deterministic for the same inputs.** Use `sim.rand(a, b)` / `hash`. Never `Math.random` or `Date` in `src/sim`.
5. **Fast.** Budget per 60 Hz tick: 6 ms average on an M-series Mac with 400 pieces, 40 units, 4 engines.
6. No gore. People are "down" or "out of it". They slump, then are carried off (fade) after 5 s.
7. `src/sim` has no React and no DOM and runs in Node with `--experimental-strip-types` (no enums, no parameter properties, explicit `.ts` imports).

## World
Metres, y up. Raiders come from +z towards the bell at -z. `timeOf(tick) = (tick - SETTLE) / 60`.
Frames are sampled every 3 ticks as quantised Int16 (`tune.ts`: STRIDE, QP, QQ, QS). Channels per body:
`px py pz qx qy qz qw load aux hp`
- `load` 0..1: relative load for pieces; capture progress for raiders.
- `aux`: wood pieces and engines on fire: 0..1 fire. Units: `anim code + progress(0..0.99)` (ANIM in tune.ts). Engines: arm phase 0..1 (0 rest, 1 fully wound) + 2 when burning. Traps: 0 armed, 1 sprung. Gate/bridge: 0 closed/down .. 1 open/up, + 2 when burning.
- `hp` 1..0: how much strength is left (pieces: 1 - wear).
Arrows are not bodies. They are `Shot`s with an analytic path: `p = from + vel t + acc t²/2` until `end`, then stuck for 4 s.

## Pieces (`SPEC` in model.ts)
post, beam, brace (tilted log), plank (deck), stone, block (big stone), wedge (arch stone, placed 7 at a time by the Arch tool), gate, bridge (drawbridge), ballista, mangonel, rocks (a pile to tip over walls), and traps: caltrops, pit, snare, oil, logroll.
Fastenings: rope, iron (wood to wood, wood to ground), mortar (stone to stone, stone to ground; stiff, brittle).
Traps must be on open ground. Engines and rocks may sit on decks or stone.

## Defenders (`bp.units`, placed before the run, act alone)
| Unit | Cost | Job |
|---|---|---|
| archer | 7 | 24 m range, better from height. Prefers the focus target, then threats: climbers, axemen, engine crews, captains. Needs line of sight and leads moving targets. Fire arrows when ordered or when the target is a wooden engine and the risk to own timber is low |
| guard | 9 | Holds a spot near where they were placed. Intercepts anyone inside, shoves ladders off walls, tips rocks from a `rocks` pile onto enemies below, sallies out on order |
| mason | 8 | Re-ties released fastenings, props worn wood, puts out fires, never walks into obvious danger |
Home engines need one unit within 2.5 m to work (guards and masons will crew them, archers do not). Engines have recoil that loads what they stand on.

## Commands (recorded with the run)
`target` (enemy engine or unit id, or null) · `stance` hold | back (fall back to the bell) · `sally` on/off (guards run out and wreck the focus target or nearest engine, then return) · `fire` on/off (fire arrows) · `gate` open/close one or all.

## Raiders
| Type | hp | Notes |
|---|---|---|
| footman | 3 | Fast, shoves, captures |
| axeman | 3 | Chops posts, beams, planks, gates, bridges. About 6 s per fresh post |
| shield | 5 | Blocks arrows from the front and for those behind. Slower |
| ladder | 3 | Carries a ladder (pairs up when possible), sets it on a wall up to 4.2 m, or across a moat up to 3.2 m wide |
| bowman | 2 | Shoots defenders from behind cover |
| captain | 4 | Steadies nerves within 6 m, picks the breach point |
| crew | 2 | Works engines, pushes rams and towers, joins the attack when their engine is wrecked |

### Raider thinking (the owner asked for this explicitly)
A raider with no way in must do something sensible, never idle at the foot of a wall in a fire lane.
1. If a route exists, go. Weigh danger as well as distance.
2. If not: those who can make a way do it. Axemen choose the wooden piece that opens the cheapest route (chop time + walking + danger). Ladder carriers choose a wall they can top with somewhere to get down behind. Rams go for gates, then wood.
3. Everyone else **musters**: close enough to exploit the breach (3 to 8 m from the planned breach), but out of the lanes their own engines are about to hit, out of archer sight where possible (behind rocks, towers, shields, rubble), spread out, and never under a leaning wall. They rush when the way opens.
4. They know their own engines: each loaded engine publishes its lane and target. They keep 2.5 m clear and step aside for incoming stones.
5. Sprung traps are remembered by everyone and avoided. Fire is avoided.
6. Nerve: losses, fire and near misses drain it. Captains restore it. Broken raiders run for the exit.
7. Nobody walks through walls, teleports or gets permanently stuck.
`nav.danger` is a per-cell cost (Float32Array) rebuilt a few times a second by `units.ts`; modules add to it through `sim.hazards`.

## Enemy engines (visible, crewed, destroyable)
| Type | Throws / does | Cadence |
|---|---|---|
| catapult | 90-190 kg stone, high arc | 8 s |
| trebuchet | 260-420 kg stone, very high arc, long range | 16 s |
| ballista | 18 kg bolt at 38 m/s, flat. Splits one log or knocks one block | 6 s |
| ram | Pushed by 4 crew to a gate or wall, swings every 2 s | |
| tower | Siege tower, 4 crew, rolls to a wall, drops a ramp at the top | |
Scripted shots (`engine.shots`) keep puzzle challenges repeatable. Without shots an engine aims for itself with `aim`, seeded scatter that tightens as it ranges in, and wind correction. Engines stop when their crew is gone (nearby raiders may take over), when wrecked by impact, fire or a sally, or when their footing fails. A wrecked engine falls apart into logs.

## Fire and weather
Burning wood gains wear (about 28 s from lit to failing), lights wood within 0.55 m, is put out by masons, rain and water. Rain: stone friction 0.8 → 0.5, fire spreads and lasts much less, bowstrings lose range. Wind: pushes arrows strongly, stones a little, and biases fire spread.

## Moat
Terrain holes with water 0.35 m below ground. Logs float, stones sink. People who fall in are out of it. Closed bridge = raised.

## Modes
- **12 challenges**, each teaching one idea, each with a tested three star answer and a starter that loses.
- **Survival**: 10 waves with a trebuchet and tower finale, then endless. Easy, Normal, Hard. Damage stays. Between waves: earn credits, clear rubble for half price, repair, rebuild, no timer.
- **Sandbox**: everything unlocked, siege set by the player.
- **Simulator**: sliders for gravity, material strength, friction, crowd traits, wind, rain, fire, with A/B run comparison.

## Files and owners
| File | Holds |
|---|---|
| `sim/model.ts` | Blueprint, scenario types, placement geometry, validation |
| `sim/tune.ts` | Constants and recording types |
| `sim/math.ts` | Quaternion and vector helpers |
| `sim/sim.ts` | World, bodies, joints, damage, splitting, gates, bridges, water, frames, judging |
| `sim/nav.ts` | Walk grid, links (ladders, ramps), danger |
| `sim/units.ts`, `sim/raiders.ts`, `sim/defenders.ts` | People: movement, thinking, combat |
| `sim/engines.ts` | Siege engines both sides, rams, towers |
| `sim/traps.ts`, `sim/fire.ts` | Traps; fire, rain, wind |
| `sim/survival.ts` | Waves, carry over, repair and salvage (pure) |
| `sim/scenarios.ts` | Challenges |
| `game/` | React, three.js, storage, sound |
