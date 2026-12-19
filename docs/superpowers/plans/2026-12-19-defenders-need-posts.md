# Defenders need posts: build plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Building the castle becomes necessary. Defenders may only stand on what you built (or by a gate), a guard no longer locks the bell, and near-miss arrows frighten less. Sandbox and Simulator are unchanged.

**Architecture:** One rule added to `unitError` (`src/sim/model.ts`). Every path already goes through it: placement, `seat` after edits, `fit` on load, and `parseBlueprint` before a run. Free-form scenarios carry `free: true`. Two one-line tuning changes in the sim. Level data and reference answers are moved onto walls, and the existing win/lose tests prove every level still plays.

**Tech stack:** TypeScript, node test runner (`node --experimental-strip-types --no-warnings --test tests/X.test.ts`), Rapier sim. Spec: [[2026-12-19-defenders-need-posts-design]].

Worktree: `game-posts` on `feature/defenders-need-posts`. Never push or merge without the user. Another session edits `src/game/campaign/*` on main; don't touch those files.

---

### Task 0: Dependencies
- [ ] `cp -cR ../game/node_modules node_modules` (worktrees have none), then `npx tsc --noEmit -p .` is clean.

### Task 1: The rule
**Files:** modify `src/sim/model.ts` (Scenario, `unitError`) and `src/sim/scenarios.ts` (sandbox gets `free: true`). Create `tests/posts.test.ts`.

- [ ] **Write the failing tests** in `tests/posts.test.ts`:
```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { unitError, surfaceAt, type Piece, type Unit, type Scenario } from '../src/sim/model.ts';
const s: Scenario = { ...SCENARIOS.timber, terrain: [{ c: [6, 1, 0], h: [1, 1, 1] }] }; // a 2 m rock at x 6
const P = (id: string, kind: Piece['kind'], x: number, y: number, z: number): Piece => ({ id, kind, x, y, z, yaw: 0, roll: 0 } as Piece);
const deck = [P('post-1', 'post', -1, 1.2, 0), P('post-2', 'post', 1, 1.2, 0), P('plank-1', 'plank', 0, 2.47, 0)];
const at = (kind: Unit['kind'], x: number, z: number, pieces: Piece[] = []): Unit => ({ id: `${kind}-1`, kind, x, y: surfaceAt(x, z, pieces, s.terrain), z, yaw: 0 });
test('archers stand on what you built, at least 1 m up', () => {
  assert.match(unitError(at('archer', 0, 0), [], [], s)!, /Archers shoot from the castle/);
  assert.match(unitError(at('archer', 6, 0), [], [], s)!, /Archers shoot from the castle/, 'bare rock is not a post');
  assert.equal(unitError(at('archer', 0, 0, deck), deck, [], s), null);
  const stone = [P('stone-1', 'stone', 0, 0.25, 0)];
  assert.match(unitError(at('archer', 0, 0, stone), stone, [], s)!, /Archers/, 'half a metre is not a wall');
});
test('guards hold the walls or a gate', () => {
  assert.match(unitError(at('guard', 0, 3), [], [], s)!, /Guards hold the walls or a gate/);
  assert.equal(unitError(at('guard', 0, 0, deck), deck, [], s), null);
  const gate = [P('gate-1', 'gate', 0, 1.1, 0)];
  assert.equal(unitError(at('guard', 0, 1.5), gate, [], s), null);
  assert.match(unitError(at('guard', 0, 4.5), gate, [], s)!, /Guards/);
});
test('masons work beside the castle', () => {
  const stone = [P('stone-1', 'stone', 0, 0.25, 0)];
  assert.equal(unitError(at('mason', 0, 1.5), stone, [], s), null);
  assert.match(unitError(at('mason', 0, 4), stone, [], s)!, /Masons work beside the castle/);
});
test('Sandbox stays free', () => assert.equal(unitError(at('archer', 0, 0), [], [], { ...s, free: true }), null));
```
- [ ] Run it and watch it fail (archer on open ground is allowed today).
- [ ] **Implement.** In `Scenario` add `/** free-form yard: defenders may stand anywhere (Sandbox, Simulator) */ free?: boolean;`. In `SCENARIOS.sandbox` add `free: true` (Simulator and Sandbox both reach `siegeScenario`, which spreads it). At the end of `unitError`, before `return null`:
```ts
  if (!s.free && u.kind !== 'villager') { const why = postError(u, pieces, s); if (why) return why; }
```
and the helper beside it:
```ts
const BUILT = (q: Piece) => !isTrap(q.kind) && SPEC[q.kind].mat !== 'engine';
/** Defenders fight from the castle: archers on it, guards on it or by a gate, masons beside it. */
function postError(u: Unit, pieces: Piece[], s: Scenario): string | null {
  const built = pieces.filter(BUILT), up = u.y - surfaceAt(u.x, u.z, [], s.terrain), onTop = Math.abs(surfaceAt(u.x, u.z, built, s.terrain) - u.y) < 0.05 && up >= 0.95;
  // ponytail: "near" is centre distance minus the piece's longest half side, close enough for 2 m
  const near = (q: Piece, m: number) => { const h = aabbHalf(obb(q)); return Math.hypot(q.x - u.x, q.z - u.z) - Math.max(h[0], h[2]) <= m; };
  if (u.kind === 'archer' || u.kind === 'crossbow') return onTop ? null : 'Archers shoot from the castle. Put them on a deck, wall or tower.';
  if (u.kind === 'guard' || u.kind === 'knight') return onTop || (up < 0.05 && built.some(q => (q.kind === 'gate' || q.kind === 'bridge') && near(q, 2))) ? null : 'Guards hold the walls or a gate. Put them up top, or next to a gate.';
  return built.some(q => near(q, 2)) ? null : 'Masons work beside the castle. Put them next to something you built.';
}
```
(Check `surfaceAt` and `Piece` field names against `model.ts` before pasting; `aabbHalf`, `obb`, `isTrap` are already in that file.)
- [ ] Run `tests/posts.test.ts`: passes. Commit: "Defenders need posts: the rule".

### Task 2: Test yards stay free
Behaviour tests (people, hazards, polish and others) put defenders on open ground in made-up yards. They test fighting, not the rule.
- [ ] Add `free: true` to the yard builders in `tests/people.lab.ts` (`yard`) and to any other test-only scenario that fails only because of the new message. Never add it to a real level.
- [ ] Run the whole suite in the background (`npm test > <scratchpad>/posts-1.txt 2>&1`, about 10 min). List the failures by cause: test yard (fix here), level data (Task 4), reference answer (Task 4), bell-lock (Task 3). Commit the yard fixes.

### Task 3: The loopholes
**Files:** `src/sim/units.ts` (`grab`, ~line 555), `src/sim/shots.ts` (`whizz` call).
- [ ] **Test first** in `tests/posts.test.ts`: one footman, a free yard, a guard standing 1 m from the bell and frozen (or with hp so high it survives). Assert the bell is captured, and not before 8 s. Today it is never captured.
- [ ] **Implement.** In `grab`, replace the line that sets `reach = false` when a guard is near with a flag:
```ts
      // a guard in the ring slows the hold to a third, and fights whoever holds it
      guarded = reach && this.list.some(g => g.side === 'home' && isBlade(g.type) && able(g) && dist(this.at(g), p) < 1.5);
```
(declare `let guarded = false` with `reach`), and change `u.cap += 1 / HZ;` to `u.cap += (guarded ? 1 / 3 : 1) / HZ;`.
- [ ] In `shots.ts` change `S.units.whizz(p1, 1, 0.05, ...)` to `0.02`.
- [ ] Run `tests/posts.test.ts`, `tests/people.test.ts` and any test that mentions capture or morale. A test that asserted the old lock is updated to the new timing, with the reason in the commit. Commit: "Guards slow the bell, near misses frighten less".

### Task 4: Levels follow the rule
**Files:** `src/sim/campaign.ts` (mission `people` lists at lines ~144, 218, 243, 415, 451, and `defense()` ~line 250), `tests/campaign-designs.ts`, `tests/designs.ts` (challenge answers), castle levels in `src/sim/scenarios.ts`, and Long Siege if it fails.
- [ ] Write `tests/posts.lab.ts`: for each real scenario (campaign, challenges, castles), parse the starter and every reference answer, and print each defender `unitError` refuses, with the nearest valid spot within 3 m (reuse the ring search from `seat` in `src/game/editing.ts`) or "none".
- [ ] For each refused defender:
  - If it has a valid spot, move it there in the data.
  - If not, add the smallest build that gives it a post (a deck on two posts, or a gate) inside the level's budget.
  - Note each change.
- [ ] Rerun the level tests: `early`, `late`, `castles` and `campaign`. Each level's starter must still lose, its answers must still win, and its tempting answers must still fail.
  - If an answer now loses, make the castle better first.
  - Raise the budget only if no castle fits. Record the old and new budget in the commit message.
- [ ] Commit: "Levels: defenders on the walls".

### Task 5: Proof that units alone no longer win
- [ ] Add to `tests/posts.test.ts`: for every campaign and challenge scenario (not Sandbox), on a 1 m grid over the build area with no pieces, `unitError` refuses an archer and a guard at every point. This is fast, with no simulation.
- [ ] Run the probe (`/private/tmp/claude-501/s/407607966325/scratchpad/probe.ts`) on the branch and keep its output for the report. Expected: every units-only plan places 0 defenders and loses.

### Task 6: Placement matters (check, then test if it holds)
- [ ] For 3 campaign battles (fields, wolf, bridge), take `defense(s)` and move its archers to the deck spots farthest from the raiders' entry. Run both versions.
  - Expected: the original wins and the moved one loses or drops stars.
  - If it holds, add it as a test. If it doesn't, report it honestly and don't tune to force it.

### Task 7: Words in the game
- [ ] `grep -rn "Archer\|Guard\|Mason" src/game/ui src/sim/fortifications.ts` for help and how-to-play text that says defenders stand anywhere. Update it in plain words, with no dashes.
  - "Archers shoot from decks, walls and towers. Guards hold the walls or a gate. Masons work beside the castle."
- [ ] Commit.

### Task 8: Check it all
- [ ] Run `npm test` in the background; it must be green.
- [ ] Add a launch entry `posts` (port 4360) and check in the browser:
  1. Placing an archer on open ground shows the message.
  2. The same archer on a deck is accepted.
  3. One campaign battle and one challenge play to a win.
  4. Sandbox still takes an archer on open ground.
- [ ] Report to the user: what changed, budget edits, the probe before and after, the placement check, and anything still wrong. Don't merge or push.

## Not in this plan
- Bowman range.
- Raiders hunting defenders in the open.
- Price changes.
- A warning when a saved design loses defenders on load. `fit` already drops them, and Undo is there in build mode.
