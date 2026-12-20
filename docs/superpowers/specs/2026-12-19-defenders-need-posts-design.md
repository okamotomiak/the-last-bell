# Defenders need posts: design

**Problem.** The game is meant to be about building defences, but bought defenders win on their own. With no castle built at all, defenders alone won 12 of 13 campaign battles and 10 of 14 challenges in the simulator, mostly standing on flat ground. Guards alone won 11 of 13 campaign battles. These are probe runs with `tests/lab.ts` `run()`, 2026-12-19.

**Why**
- Units are cheap (archer 7, about two posts) and, outside Survival, there is no limit on how many you can place. The whole budget goes on bodies.
- Any guard within 1.5 m of the bell stops it from being captured at all (`src/sim/units.ts`, `grab`).
- Arrows that only pass near a raider still build up its fear until it flees. A rain of misses wins on its own (`src/sim/shots.ts`, `whizz` 0.05 per pass).
- A 6-defender cap alone was not enough: units-only still won the early battles.

**Decisions (chosen by the user)**
1. **Defenders need posts.** Where you build decides where you can fight.
2. **Close two loopholes:** the guard bell-lock and misses routing raiders. Raider bowmen's range was left as it is.
3. **All modes except Sandbox.** Sandbox and Simulator stay free-form.

## Rules

| Defender | May stand |
|---|---|
| Archer, Crossbow | On top of something you built, with their feet at least **1 m** above the ground below. That means a deck, wall top, tower top, stair top or gate top. Not on open ground, not on bare rock, not on an engine or a trap. |
| Guard, Knight | Same as archers (on the walls, where they push ladders off), **or** on the ground within **2 m** of a gate or drawbridge, holding it. |
| Mason | Within **2 m** of anything you built, so they can reach it to repair. |
| Villager (Long Siege) | No change. |

- The rule is checked where placement is already checked (`unitError` in `src/sim/model.ts`), so the build screen, saved designs, imports and the simulation all follow it.
- A scenario that is free-form sets a flag (`free: true`). `siegeScenario` sets it for Sandbox and Simulator. Every other scenario gets the rule.
- The rule applies when defenders are placed. If the deck under an archer is smashed during the siege, the archer falls and keeps fighting, as now.
- Survival's existing limit ("your walls shelter N") stays as well.
- If moving a piece leaves a defender with nowhere valid to stand, that defender is taken off the field, as pieces that no longer fit are now. Undo brings it back.

**Messages when placement is refused**
- Archer: "Archers shoot from the castle. Put them on a deck, wall or tower."
- Guard: "Guards hold the walls or a gate. Put them up top, or next to a gate."
- Mason: "Masons work beside the castle. Put them next to something you built."

## Loopholes

- **Bell-lock.** A guard near the bell no longer stops capture outright. A raider holding the bell next to an able guard captures at **one third** of the normal speed: 9 s instead of 3. The guard still fights them, as now.
- **Near misses.** Fear from an arrow passing within 1 m drops from 0.05 to **0.02**. Wounds, allies falling and captains falling are unchanged. Archers win by hitting, not by volume.

## Level data
- Starting defenders placed by levels (campaign `mission(..., people)`, castle challenges, Long Siege) must follow the rule. Any that don't are moved onto the level's existing walls or next to its gate, not exempted.
- Budgets get rebalanced only where the check below needs it, and each change is noted.

## How we know it worked
1. **Units-only fails.** The probe (no castle, defenders only) can place no archer and no guard in any campaign battle or challenge, so it loses everywhere.
2. **Building wins.** Every campaign battle and challenge is still won by a sensible castle within its budget: walls, decks and a gate, with defenders on them. The challenges use the castles in `tests/designs.ts`; the campaign uses one reference castle per battle, kept as a test.
3. **Placement matters.** For at least three battles, the same budget spent on a castle with archers on the side away from the raiders loses, while the same castle with archers facing the raiders wins.
4. The full `npm test` passes. Tests that placed units on open ground are updated to the new rule.
5. Checked in the browser: a refused placement shows its message, and a campaign battle and a challenge play through.

## Not in this change
- Raider bowmen's range (left as it is, by choice).
- Raiders hunting defenders in the open.
- Unit price changes, unless the check above needs them.
- Sandbox and Simulator.
