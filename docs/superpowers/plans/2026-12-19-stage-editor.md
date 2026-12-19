# Stage Editor (Block Ground) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the Sandbox and Simulator, the player shapes the yard's ground from rock blocks (add, drag, resize, raise, lower, remove). The ground saves with the design.

**Architecture:** Rocks are plain `Box` entries kept in `Siege.rocks` with a new `shape: 'custom'`. `siegeScenario()` turns them into `Scenario.terrain`, which physics, pathing and placement already read. While editing, `store.ground` holds the siege as it was. Live edits change `siege.rocks` without refitting the castle. **Done** refits once and records one undo step; **Cancel** restores the siege.

**Tech Stack:** TypeScript, React 19, zustand, three / React Three Fiber, node:test.

Spec: [[2026-12-19-stage-editor-design]] (`docs/superpowers/specs/2026-12-19-stage-editor-design.md`).

**Two corrections to the spec, from reading the code:**
- The "A gap" and "A stair" shoulders are 4.8 m tall, so the height limit is **5 m**, not 4 m.
- Out-of-range rocks are **clamped into place** (pushed back out of the entry strip, shrunk to fit), not dropped. The only drops are entries that aren't boxes and rocks beyond the 24th.

---

## Files

| File | Change |
| --- | --- |
| `src/game/ground.ts` | **New.** Pure rock rules: `ROCKS`, `fitRock`, `readRocks`, `moveRock`, `sizeRock`, `newRock`, `bellOn`. |
| `tests/stage.test.ts` | **New.** Tests for `ground.ts` and the siege changes. |
| `src/game/siege.ts` | `'custom'` shape, `Siege.rocks`, `roomOf`, `shapeRocks`, bell on rock, `readSiege` reads rocks. |
| `src/game/store.ts` | `ground` state; `editGround`, `setRocks`, `groundDone`, `groundCancel`; reset on open; refit when `rocks` change in `setSiege`. |
| `src/game/view/ground-input.ts` | **New.** Pointer and key handling while editing ground. |
| `src/game/view/editor.tsx` | Three wrappers route pointer events to `ground-input.ts` first. |
| `src/game/view/ground-marks.tsx` | **New.** Outlines every rock while editing, the picked one in ochre. |
| `src/game/Scene.tsx` | Mounts `<GroundMarks />`. |
| `src/game/ui/Ground.tsx` | **New.** The ground bar that replaces the dock while editing. |
| `src/game/ui/Lab.tsx` | Ground row gets **Custom** and an **Edit ground** button. |
| `src/game/ui/Build.tsx` | `Build()` shows nothing while editing ground. |
| `src/game/Game.tsx` | The ground bar replaces the dock; keys route to `groundKey`; Esc is Done; Ctrl+Z is off while editing. |
| `src/app/globals.css` | A few lines for `.dock.ground`. |

Run single tests with:

```bash
node --experimental-strip-types --no-warnings --test tests/stage.test.ts
```

The full `npm test` takes more than 5 minutes; run it once, in the background, at the end.

---

### Task 0: Worktree setup

The worktree `game-stage` on `feature/stage-editor` has no `node_modules`.

- [ ] **Step 1: Clone node_modules from the main checkout (APFS copy-on-write, instant)**

```bash
cp -cR ../game/node_modules node_modules
```

- [ ] **Step 2: Check the existing siege code loads**

Run: `node --experimental-strip-types --no-warnings -e "import('./src/game/siege.ts').then(m=>console.log(m.SHAPES))"`
Expected: `[ 'open', 'mouth', 'stair' ]`

---

### Task 1: Rock rules (`src/game/ground.ts`)

**Files:**
- Create: `src/game/ground.ts`
- Test: `tests/stage.test.ts`

- [ ] **Step 1: Write the failing tests**

```ts
// Stage editor: the rules for rock blocks and the custom ground. Run: node --experimental-strip-types --test tests/stage.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROCKS, bellOn, fitRock, moveRock, newRock, readRocks, sizeRock } from '../src/game/ground.ts';
import type { Box } from '../src/sim/model.ts';

const room = { yard: { x0: -10, x1: 10, z0: -10, z1: 11 }, entry: { x0: -7, x1: 7, z0: 8, z1: 11 } };
const rock = (x: number, z: number, w = 2, tall = 1, d = 2): Box => ({ c: [x, tall / 2, z], h: [w / 2, tall / 2, d / 2] });

test('a rock that fits is kept as it is', () => {
  assert.deepEqual(fitRock(rock(0, 0), room), rock(0, 0));
});
test('a rock stands on the floor, whatever height it was saved at', () => {
  assert.equal(fitRock({ c: [0, 3, 0], h: [1, 0.5, 1] }, room)!.c[1], 0.5);
});
test('an oversized rock shrinks to the limits', () => {
  const b = fitRock(rock(0, -3, 40, 9, 40), room)!;
  assert.equal(b.h[0] * 2, ROCKS.wide[1]); assert.equal(b.h[1] * 2, ROCKS.tall[1]);
  assert(b.c[2] + b.h[2] <= room.entry.z0 - ROCKS.gap + 1e-9, 'clear of the entry');
});
test('a rock in the entry strip is pushed back out of it', () => {
  const b = fitRock(rock(0, 9.5), room)!;
  assert.equal(b.c[2] + b.h[2], room.entry.z0 - ROCKS.gap);
});
test('a rock past the yard edge is pulled inside', () => {
  const b = fitRock(rock(11, 0), room)!;
  assert.equal(b.c[0] + b.h[0], room.yard.x1);
});
test('anything that is not a box is dropped, and only 24 rocks are read', () => {
  assert.equal(fitRock({ c: [0, 0], h: [1, 1, 1] }, room), null);
  assert.equal(fitRock({ c: [0, NaN, 0], h: [1, 1, 1] }, room), null);
  assert.equal(fitRock('rock', room), null);
  assert.equal(readRocks(Array.from({ length: 30 }, (_, i) => rock(-8 + (i % 8) * 2, -8 + Math.floor(i / 8) * 3)), room).length, ROCKS.max);
  assert.deepEqual(readRocks(undefined, room), []);
});
test('moving snaps to a quarter metre and stays in the yard', () => {
  const b = moveRock(rock(0, 0), 1.13, -2.38, room);
  assert.deepEqual([b.c[0], b.c[2]], [1.25, -2.5]);
  assert.equal(moveRock(rock(0, 0), 50, 0, room).c[0], 9);
});
test('resizing goes in quarter metres and keeps the rock on the floor', () => {
  const up = sizeRock(rock(0, 0), 1, 0.25, room);
  assert.equal(up.h[1] * 2, 1.25); assert.equal(up.c[1], up.h[1]);
  assert.equal(sizeRock(rock(0, 0, 0.5), 0, -0.25, room).h[0] * 2, ROCKS.wide[0]);
});
test('a new rock is 2 by 2 by 1 metres where it is asked for', () => {
  assert.deepEqual(newRock(3.1, 2.9, room), rock(3, 3));
});
test('the bell sits on the highest rock under it', () => {
  assert.deepEqual(bellOn([0, 0, -7.5], [rock(0, -7, 4, 1.5), rock(0, -7, 2, 0.5), rock(5, 0, 2, 4)]), [0, 1.5, -7.5]);
  assert.deepEqual(bellOn([0, 0, -7.5], []), [0, 0, -7.5]);
});
```

- [ ] **Step 2: Run the tests to check they fail**

Run: `node --experimental-strip-types --no-warnings --test tests/stage.test.ts`
Expected: FAIL, `Cannot find module '.../src/game/ground.ts'`.

- [ ] **Step 3: Write `src/game/ground.ts`**

```ts
// The rules for rock blocks a player shapes the Sandbox ground from. Pure, no store.
import { clamp } from '../sim/math.ts';
import type { Box, Rect, V3 } from '../sim/model.ts';

/** max rocks; size step in metres; full height and full width or depth limits; space kept clear in front of the raiders' entry */
export const ROCKS = { max: 24, step: 0.25, tall: [0.25, 5], wide: [0.5, 12], gap: 0.5 } as const;
export interface Room { yard: Rect; entry: Rect }
const snap = (v: number) => Math.round(v / ROCKS.step) * ROCKS.step;
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Fits a rock to the rules: on the floor, within size limits, inside the yard and clear of the entry. null if it is not a box at all. */
export function fitRock(raw: unknown, r: Room): Box | null {
  const b = raw as Box;
  if (!b || !Array.isArray(b.c) || !Array.isArray(b.h) || b.c.length !== 3 || b.h.length !== 3 || ![...b.c, ...b.h].every(real)) return null;
  const back = r.entry.z0 - ROCKS.gap, lo = ROCKS.wide[0] / 2, hi = (room: number) => Math.min(ROCKS.wide[1], room) / 2;
  const hx = clamp(b.h[0], lo, hi(r.yard.x1 - r.yard.x0)), hz = clamp(b.h[2], lo, hi(back - r.yard.z0)), hy = clamp(b.h[1], ROCKS.tall[0] / 2, ROCKS.tall[1] / 2);
  return { c: [clamp(b.c[0], r.yard.x0 + hx, r.yard.x1 - hx), hy, clamp(b.c[2], r.yard.z0 + hz, back - hz)], h: [hx, hy, hz] };
}
/** Reads saved rocks: what is not a box is dropped, the rest is fitted, at most ROCKS.max. */
export const readRocks = (raw: unknown, r: Room): Box[] =>
  (Array.isArray(raw) ? raw : []).map(b => fitRock(b, r)).filter((b): b is Box => b !== null).slice(0, ROCKS.max);
/** The rock with its centre moved to x, z, snapped to the step. */
export const moveRock = (b: Box, x: number, z: number, r: Room): Box => fitRock({ c: [snap(x), b.c[1], snap(z)], h: b.h }, r)!;
/** The rock made bigger or smaller along one axis (0 width, 1 height, 2 depth) by a full size of `by` metres. */
export function sizeRock(b: Box, axis: 0 | 1 | 2, by: number, r: Room): Box {
  const h = [...b.h] as V3; h[axis] = snap(h[axis] * 2 + by) / 2;
  return fitRock({ c: b.c, h }, r)!;
}
/** A 2 × 1 × 2 m rock centred at x, z. */
export const newRock = (x: number, z: number, r: Room): Box => fitRock({ c: [snap(x), 0.5, snap(z)], h: [1, 0.5, 1] }, r)!;
/** The bell lifted onto the highest rock under it. */
export function bellOn(bell: V3, rocks: Box[]): V3 {
  let y = bell[1];
  for (const b of rocks) if (Math.abs(bell[0] - b.c[0]) <= b.h[0] && Math.abs(bell[2] - b.c[2]) <= b.h[2]) y = Math.max(y, b.c[1] + b.h[1]);
  return [bell[0], y, bell[2]];
}
```

- [ ] **Step 4: Run the tests to check they pass**

Run: `node --experimental-strip-types --no-warnings --test tests/stage.test.ts`
Expected: PASS, 10 tests.

- [ ] **Step 5: Commit**

```bash
git add src/game/ground.ts tests/stage.test.ts
git commit -m "Stage editor: rules for rock blocks"
```

---

### Task 2: Custom ground in the siege (`src/game/siege.ts`)

**Files:**
- Modify: `src/game/siege.ts` (the `SHAPES` line, `Siege`, `SIEGE0`, `siegeScenario`, `readSiege`)
- Test: `tests/stage.test.ts`

- [ ] **Step 1: Add the failing tests to the end of `tests/stage.test.ts`**

Add to the imports at the top:

```ts
import { SIEGE0, readSiege, shapeRocks, siegeScenario } from '../src/game/siege.ts';
```

Then append:

```ts
test('custom rocks become the yard terrain and lift the bell', () => {
  const s = siegeScenario({ ...SIEGE0, shape: 'custom', rocks: [rock(0, -7.5, 4, 1.5)] });
  assert.deepEqual(s.terrain, [rock(0, -7.5, 4, 1.5)]); assert.equal(s.bell[1], 1.5);
});
test('starting from a shape gives the same terrain as the shape', () => {
  for (const shape of ['open', 'mouth', 'stair'] as const) {
    const x = { ...SIEGE0, shape }, rocks = shapeRocks(x);
    assert.deepEqual(siegeScenario({ ...x, shape: 'custom', rocks }).terrain, siegeScenario(x).terrain, shape);
  }
});
test('a custom siege keeps its rocks; an old save has none', () => {
  assert.deepEqual(readSiege({ ...SIEGE0, shape: 'custom', rocks: [rock(0, 0), { c: 1 }] }).rocks, [rock(0, 0)]);
  const old = readSiege({ shape: 'mouth', moat: true }); assert.deepEqual(old.rocks, []); assert.equal(old.shape, 'mouth');
});
test('rocks are fitted to the large yard when it is on, and the small one when it is off', () => {
  const far = rock(12, 0);
  assert.equal(readSiege({ ...SIEGE0, large: true, shape: 'custom', rocks: [far] }).rocks[0].c[0], 12);
  assert.equal(readSiege({ ...SIEGE0, large: false, shape: 'custom', rocks: [far] }).rocks[0].c[0], 9);
});
```

- [ ] **Step 2: Run to check they fail**

Run: `node --experimental-strip-types --no-warnings --test tests/stage.test.ts`
Expected: FAIL, `shapeRocks` is not exported.

- [ ] **Step 3: Change `src/game/siege.ts`**

1. Imports: after `import { clamp } from '../sim/math.ts';` add

```ts
import { bellOn, readRocks, type Room } from './ground.ts';
```

2. Replace

```ts
export const SHAPES = ['open', 'mouth', 'stair'] as const;
```

with

```ts
export const SHAPES = ['open', 'mouth', 'stair', 'custom'] as const;
```

3. In `interface Siege`, replace

```ts
  shape: (typeof SHAPES)[number]; moat: boolean; large: boolean;
```

with

```ts
  shape: (typeof SHAPES)[number]; moat: boolean; large: boolean;
  /** the player's own ground, used when shape is 'custom' */
  rocks: Box[];
```

4. In `SIEGE0`, replace `shape: 'open', moat: false,` with `shape: 'open', rocks: [], moat: false,`.

5. Just above `export function siegeScenario`, add

```ts
const BIG = { yard: { x0: -14, x1: 14, z0: -11, z1: 18 }, build: { x0: -11, x1: 11, z0: -6, z1: 7 }, entry: { x0: -11, x1: 11, z0: 14.5, z1: 18 } };
/** The yard and entry strip rocks must fit in. */
export const roomOf = (large: boolean): Room => (large ? BIG : SCENARIOS.sandbox);
```

6. In `siegeScenario`, replace

```ts
  const yard = big ? { x0: -14, x1: 14, z0: -11, z1: 18 } : base.yard, build = big ? { x0: -11, x1: 11, z0: -6, z1: 7 } : base.build;
```

with

```ts
  const yard = big ? BIG.yard : base.yard, build = big ? BIG.build : base.build;
```

and replace `entry: big ? { x0: -11, x1: 11, z0: 14.5, z1: 18 } : base.entry,` with `entry: big ? BIG.entry : base.entry,`.

7. Still in the returned object of `siegeScenario`, replace

```ts
    lesson: x.bell ? 'Your yard, your siege' : 'No budget, no bell to lose', bell: x.shape === 'stair' ? [0, 0.9, -6.6] : base.bell,
    terrain: x.shape === 'open' ? [] : [...shoulders(x.shape === 'stair' ? 2.7 : 3.4, x.shape === 'stair' ? 0.5 : -2, yard.z0, 2.4, yard.x1), ...(x.shape === 'stair' ? stair : [])],
```

with

```ts
    lesson: x.bell ? 'Your yard, your siege' : 'No budget, no bell to lose', bell: custom ? bellOn(base.bell, terrain) : x.shape === 'stair' ? [0, 0.9, -6.6] : base.bell,
    terrain,
```

and, as the first lines of `siegeScenario`'s body (before `const base = ...`), add

```ts
  const custom = x.shape === 'custom', room = roomOf(x.large);
  const terrain: Box[] = custom ? readRocks(x.rocks, room) : x.shape === 'open' ? [] : [...shoulders(x.shape === 'stair' ? 2.7 : 3.4, x.shape === 'stair' ? 0.5 : -2, room.yard.z0, 2.4, room.yard.x1), ...(x.shape === 'stair' ? stair : [])];
```

(`room.yard` equals the `yard` the old line used.)

8. After `siegeScenario`, add

```ts
/** The ground a custom shape starts from: the player's rocks if it already is custom, else the blocks of the shape chosen now. */
export const shapeRocks = (x: Siege): Box[] =>
  (x.shape === 'custom' ? x.rocks : siegeScenario(x).terrain).map(b => ({ c: [...b.c], h: [...b.h] }));
```

9. In `readSiege`'s final `return { ... }`, replace `shape: one(x.shape, SHAPES, 'open'),` with

```ts
shape: one(x.shape, SHAPES, 'open'), rocks: readRocks(x.rocks, roomOf(x.large === true)),
```

The old-sandbox branch near the top of `readSiege` spreads `SIEGE0`, so it gets `rocks: []` already.

- [ ] **Step 4: Run the stage tests and the tests that touch the siege**

Run: `node --experimental-strip-types --no-warnings --test tests/stage.test.ts tests/editing.test.ts tests/ui.test.ts`
Expected: PASS for all.

- [ ] **Step 5: Commit**

```bash
git add src/game/siege.ts tests/stage.test.ts
git commit -m "Stage editor: a custom shape whose rocks are the yard terrain"
```

---

### Task 3: Edit state in the store (`src/game/store.ts`)

**Files:**
- Modify: `src/game/store.ts`

There's no store test harness (it needs IndexedDB and a worker), so this task is checked by typecheck here and in the browser in Task 7.

- [ ] **Step 1: Add the state and actions to `interface State`**

Next to `setSiege: (p: Partial<Siege>) => void;` add

```ts
  /** while the player shapes the ground: the siege as it was, and which rock is picked */
  ground: { was: Siege; pick: number | null } | null;
  /** Starts shaping the ground from the current shape. Sandbox and Simulator, while building. */
  editGround: () => void;
  /** Live change while shaping: no refit, no undo step. */
  setRocks: (rocks: Box[], pick?: number | null) => void;
  /** Keeps the new ground: refits the castle once, one undo step. */
  groundDone: () => void;
  /** Puts the ground back as it was. */
  groundCancel: () => void;
```

Add `Box` to the existing `import ... from '../sim/model.ts'` type list in `store.ts`, and `shapeRocks` to the `./siege.ts` import (`import { LIMIT, RETIRED, SIEGE0, fit, readDesign, readSiege, shapeRocks, siegeScenario, type Siege } from './siege.ts';`).

- [ ] **Step 2: Initial value**

In the initial state object (the line containing `siege: SIEGE0, dials: {},`), replace `siege: SIEGE0,` with `siege: SIEGE0, ground: null,`.

- [ ] **Step 3: Reset when a yard opens**

In `open`, the long `set({ sid: id, bp, ...` line contains `siege: own,` exactly once. Replace it with `siege: own, ground: null,`.

- [ ] **Step 4: Refit when rocks change through `setSiege`**

In `setSiege`, replace

```ts
bp = p.shape !== undefined || p.moat !== undefined || p.large !== undefined ? fit(s.bp, sc) : s.bp
```

with

```ts
bp = p.shape !== undefined || p.moat !== undefined || p.large !== undefined || p.rocks !== undefined ? fit(s.bp, sc) : s.bp
```

- [ ] **Step 5: The four actions**

Directly after the `setSiege: p => { ... },` entry, add

```ts
    editGround: () => {
      const s = get(), m = modeOf(s.sid); if (s.ground || s.phase !== 'build' || (m !== 'sandbox' && m !== 'simulator')) return;
      set({ ground: { was: s.siege, pick: null }, siege: { ...s.siege, shape: 'custom', rocks: shapeRocks(s.siege) }, tool: 'select', sel: null, panel: false });
    },
    setRocks: (rocks, pick) => { const g = get().ground; if (g) set({ siege: { ...get().siege, rocks }, ground: { ...g, pick: pick === undefined ? g.pick : pick } }); },
    groundDone: () => {
      const s = get(), g = s.ground; if (!g) return; const siege = readSiege(s.siege), bp = fit(s.bp, siegeScenario(siege)), lost = s.bp.pieces.length - bp.pieces.length;
      set({ ground: null, siege: g.was }); // so the undo step remembers the ground as it was
      remember({ siege, bp: lost || bp.units.length < s.bp.units.length ? bp : s.bp }); keep(`siege:${s.sid}`, siege);
      if (lost) s.say(`${lost} ${lost === 1 ? 'piece was' : 'pieces were'} inside rock and ${lost === 1 ? 'was' : 'were'} removed. Undo brings ${lost === 1 ? 'it' : 'them'} back.`);
    },
    groundCancel: () => { const g = get().ground; if (g) set({ siege: g.was, ground: null }); },
```

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "store.ts|siege.ts|ground.ts" | head`
Expected: no lines. Errors in other files that `main` already has don't count.

- [ ] **Step 7: Commit**

```bash
git add src/game/store.ts
git commit -m "Stage editor: edit state, Done and Cancel in the store"
```

---

### Task 4: Pointer and keys while editing (`src/game/view/ground-input.ts`, `editor.tsx`)

**Files:**
- Create: `src/game/view/ground-input.ts`
- Modify: `src/game/view/editor.tsx` (the `useEffect` start and the listener lines at the end of it)

- [ ] **Step 1: Write `src/game/view/ground-input.ts`**

```ts
// Pointer and keys while the player shapes the ground. A press on a rock picks it and drags it; the castle can't be touched.
import * as THREE from 'three';
import { moveRock, sizeRock } from '../ground.ts';
import { useGame } from '../store.ts';
import type { Box, OBB } from '../../sim/model.ts';
import { live } from './live.ts';
import { rayBox, rayFrom } from './pick.ts';

const AX: OBB['ax'] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], v = new THREE.Vector3();
let cam: THREE.Camera | null = null, drag: { i: number; y: number; dx: number; dz: number } | null = null;
export const bindGround = (c: THREE.Camera) => { cam = c; };
const floor = (r: THREE.Ray, y: number): [number, number] | null => { if (Math.abs(r.direction.y) < 1e-4) return null; const t = (y - r.origin.y) / r.direction.y; return t > 0 ? [r.origin.x + r.direction.x * t, r.origin.z + r.direction.z * t] : null; };
const swap = (rocks: Box[], i: number, b: Box | null) => (b ? rocks.map((r, k) => (k === i ? b : r)) : rocks.filter((_, k) => k !== i));
/** Where the middle of the screen meets the floor, for a new rock. */
export function aimedFloor(): [number, number] { if (!cam) return [0, 0]; cam.getWorldDirection(v); return floor(new THREE.Ray(cam.position.clone(), v.clone()), 0) ?? [cam.position.x, cam.position.z]; }

/** true when ground editing took the press (always, while editing) */
export function groundDown(e: PointerEvent, el: HTMLElement, camera: THREE.Camera): boolean {
  const g = useGame.getState(); if (!g.ground) return false; cam = camera; if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return true;
  const r = rayFrom(e, el, camera), rocks = g.siege.rocks; let best = -1, t = 1e9;
  rocks.forEach((b, i) => { const h = rayBox(r, { c: b.c, h: b.h, ax: AX }); if (h && h.t < t) { t = h.t; best = i; } });
  g.setRocks(rocks, best < 0 ? null : best); if (best < 0) return true;
  const b = rocks[best], y = b.c[1] + b.h[1], f = floor(r, y); if (!f) return true;
  drag = { i: best, y, dx: b.c[0] - f[0], dz: b.c[2] - f[1] }; live.busy = true; el.setPointerCapture(e.pointerId); return true;
}
export function groundMove(e: PointerEvent, el: HTMLElement, camera: THREE.Camera): boolean {
  const g = useGame.getState(); if (!g.ground) return false; if (!drag) return true;
  const f = floor(rayFrom(e, el, camera), drag.y), b = g.siege.rocks[drag.i]; if (!f || !b) return true;
  const nb = moveRock(b, f[0] + drag.dx, f[1] + drag.dz, g.scenario()); if (nb.c[0] !== b.c[0] || nb.c[2] !== b.c[2]) g.setRocks(swap(g.siege.rocks, drag.i, nb));
  return true;
}
export function groundUp(e: PointerEvent, el: HTMLElement): boolean {
  if (!useGame.getState().ground && !drag) return false; drag = null; live.busy = false; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); return true;
}
const ARROW: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
/** A step as seen on screen, turned into the nearest yard axis. */
function screenStep(right: number, ahead: number): [number, number] {
  if (!cam) return [right, -ahead]; cam.getWorldDirection(v); const wx = right * -v.z + ahead * v.x, wz = right * v.x + ahead * v.z;
  return Math.abs(wx) > Math.abs(wz) ? [Math.sign(wx), 0] : [0, Math.sign(wz)];
}
/** Keys while editing: arrows move the picked rock, raise and lower change its height, remove takes it away. true if used. */
export function groundKey(e: KeyboardEvent, id: string | null): boolean {
  const g = useGame.getState(), gr = g.ground; if (!gr) return false; const a = ARROW[e.key], i = gr.pick, rocks = g.siege.rocks, b = i === null ? undefined : rocks[i];
  if (!b || i === null) return !!a; const room = g.scenario(), put = (nb: Box | null) => g.setRocks(swap(rocks, i, nb), nb ? i : null);
  if (a) { const [dx, dz] = screenStep(a[0], a[1]); put(moveRock(b, b.c[0] + dx * 0.25, b.c[2] + dz * 0.25, room)); return true; }
  if (id === 'raise' || id === 'lower') { put(sizeRock(b, 1, id === 'raise' ? 0.25 : -0.25, room)); return true; }
  if (id === 'remove') { put(null); return true; }
  return false;
}
```

- [ ] **Step 2: Route `editor.tsx` pointer events through it**

1. Add the import after `import { hitBody, pickBody, pickBuild, rayFrom } from './pick.ts';`:

```ts
import { bindGround, groundDown, groundMove, groundUp } from './ground-input.ts';
```

2. Inside `useEffect(() => {` in `Pointer`, the first line starts with `const el = gl.domElement, G = () => ...`. Directly after that statement, add

```ts
    bindGround(camera);
```

3. Replace

```ts
    const first = (e: PointerEvent) => { onDown(e); if (live.orbit)
```

with

```ts
    const first = (e: PointerEvent) => { if (!groundDown(e, el, camera)) onDown(e); if (live.orbit)
```

4. Directly after that `const first = ...;` line, add

```ts
    const moved = (e: PointerEvent) => { if (!groundMove(e, el, camera)) onMove(e); }, lifted = (e: PointerEvent) => { if (!groundUp(e, el)) onUp(e); };
```

5. In the `addEventListener` line and the matching `removeEventListener` line, replace `'pointermove', onMove` with `'pointermove', moved` and `'pointerup', onUp` with `'pointerup', lifted` (two places each).

Run: `grep -c "'pointermove', moved" src/game/view/editor.tsx` → Expected `2`. Same for `'pointerup', lifted` → `2`.

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "ground-input|editor.tsx" | head`
Expected: no lines.

- [ ] **Step 4: Commit**

```bash
git add src/game/view/ground-input.ts src/game/view/editor.tsx
git commit -m "Stage editor: pick, drag and nudge rocks"
```

---

### Task 5: Rock outlines (`src/game/view/ground-marks.tsx`, `Scene.tsx`)

**Files:**
- Create: `src/game/view/ground-marks.tsx`
- Modify: `src/game/Scene.tsx`

- [ ] **Step 1: Write `src/game/view/ground-marks.tsx`**

```tsx
'use client';
// While the ground is being shaped: an outline round every rock, the picked one in ochre.
import { useMemo } from 'react';
import * as THREE from 'three';
import { useGame } from '../store.ts';

const UNIT = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
export function GroundMarks() {
  const ground = useGame(g => g.ground), rocks = useGame(g => g.siege.rocks);
  const mats = useMemo(() => [new THREE.LineBasicMaterial({ color: '#fff2d7', transparent: true, opacity: 0.45, depthTest: false }), new THREE.LineBasicMaterial({ color: '#efb961', depthTest: false })], []);
  if (!ground) return null;
  return <>{rocks.map((b, i) => <lineSegments key={i} geometry={UNIT} material={mats[i === ground.pick ? 1 : 0]} position={b.c} scale={[b.h[0] * 2 + 0.04, b.h[1] * 2 + 0.04, b.h[2] * 2 + 0.04]} renderOrder={10} />)}</>;
}
```

- [ ] **Step 2: Mount it in `src/game/Scene.tsx`**

Add `import { GroundMarks } from './view/ground-marks.tsx';` after the `Pointer` import, and replace

```tsx
        <Pointer s={scenario} />
```

with

```tsx
        <Pointer s={scenario} />
        <GroundMarks />
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "ground-marks|Scene.tsx" | head`
Expected: no lines.

- [ ] **Step 4: Commit**

```bash
git add src/game/view/ground-marks.tsx src/game/Scene.tsx
git commit -m "Stage editor: outline rocks while shaping the ground"
```

---

### Task 6: The ground bar and the Custom choice

**Files:**
- Create: `src/game/ui/Ground.tsx`
- Modify: `src/game/ui/Lab.tsx` (the Rock row in `SiegeEditor`)
- Modify: `src/game/ui/Build.tsx` (`Build()`)
- Modify: `src/game/Game.tsx` (dock line, `escape()`, `keys()`)
- Modify: `src/app/globals.css`

- [ ] **Step 1: Write `src/game/ui/Ground.tsx`**

```tsx
'use client';
// Replaces the dock while the player shapes the ground.
import type { Box } from '../../sim/model.ts';
import { ROCKS, newRock, sizeRock } from '../ground.ts';
import { coarse } from '../store.ts';
import { aimedFloor } from '../view/ground-input.ts';
import { usePick, useScenario } from './bits.tsx';

const m = (v: number) => `${+(v * 2).toFixed(2)} m`;
export function GroundBar() {
  const { ground, siege, setRocks, groundDone, groundCancel } = usePick('ground', 'siege', 'setRocks', 'groundDone', 'groundCancel'), s = useScenario();
  if (!ground) return null;
  const rocks = siege.rocks, i = ground.pick, b = i === null ? undefined : rocks[i];
  const put = (nb: Box | null) => { if (i !== null) setRocks(nb ? rocks.map((r, k) => (k === i ? nb : r)) : rocks.filter((_, k) => k !== i), nb ? i : null); };
  const add = () => { const [x, z] = aimedFloor(); setRocks([...rocks, newRock(x, z, s)], rocks.length); };
  const size = (label: string, axis: 0 | 1 | 2) => (
    <div className="count" role="group" aria-label={label} key={label}>
      <span>{label} {b ? m(b.h[axis]) : ''}</span>
      <button type="button" className="btn" disabled={!b} aria-label={`${label}, less`} onClick={() => b && put(sizeRock(b, axis, -ROCKS.step, s))}>−</button>
      <button type="button" className="btn" disabled={!b} aria-label={`${label}, more`} onClick={() => b && put(sizeRock(b, axis, ROCKS.step, s))}>+</button>
    </div>
  );
  return (
    <section className="dock ground" aria-label="Ground">
      <p className="dim" role="status">{b ? `Rock ${i! + 1} of ${rocks.length}. Drag it to move it.` : rocks.length ? `${coarse() ? 'Tap' : 'Click'} a rock to change it.` : 'Add a rock to start.'}</p>
      <button type="button" className="btn" disabled={rocks.length >= ROCKS.max} onClick={add}>Add rock</button>
      {size('Width', 0)}{size('Depth', 2)}{size('Height', 1)}
      <button type="button" className="btn" disabled={!b} onClick={() => put(null)}>Remove</button>
      <button type="button" className="btn" onClick={groundCancel}>Cancel</button>
      <button type="button" className="go start" onClick={groundDone}>Done</button>
    </section>
  );
}
```

- [ ] **Step 2: Add Custom and Edit ground to `SiegeEditor` in `src/game/ui/Lab.tsx`**

1. Replace

```ts
  const { siege: x, setSiege: put } = usePick('siege', 'setSiege'),
```

with

```ts
  const { siege: x, setSiege: put, editGround } = usePick('siege', 'setSiege', 'editGround'),
```

2. Replace

```tsx
<Seg label="Rock" value={x.shape} of={[['open', 'None'], ['mouth', 'A gap'], ['stair', 'A stair']]} go={shape => put({ shape })} /></div>
```

with

```tsx
<Seg label="Rock" value={x.shape} of={[['open', 'None'], ['mouth', 'A gap'], ['stair', 'A stair'], ['custom', 'Custom']]} go={shape => (shape === 'custom' ? editGround() : put({ shape }))} /></div>
        {x.shape === 'custom' && <div className="row"><span className="dim">{x.rocks.length} {x.rocks.length === 1 ? 'rock' : 'rocks'}</span><button type="button" className="btn" onClick={editGround}>Edit ground</button></div>}
```

Check `Seg`'s `of` type in `src/game/ui/bits.tsx` accepts four entries (it's an array). If `Seg` is generic over the value type, the `Siege['shape']` union already includes `'custom'` after Task 2.

- [ ] **Step 3: Hide build panels while editing (`src/game/ui/Build.tsx`)**

Replace

```tsx
export function Build() { const arrival=useGame(g=>g.arrival&&!!chapter(g.sid)); return <>
```

with

```tsx
export function Build() { const arrival=useGame(g=>g.arrival&&!!chapter(g.sid)), ground=useGame(g=>!!g.ground); if (ground) return null; return <>
```

- [ ] **Step 4: Bar, Esc and keys in `src/game/Game.tsx`**

1. Imports: add `import { GroundBar } from './ui/Ground.tsx';` and `import { groundKey } from './view/ground-input.ts';` next to the other `./ui/` and `./view/` imports.

2. Dock: replace

```tsx
{play && (phase === 'build' ? !long && <Dock /> :
```

with

```tsx
{play && (phase === 'build' ? !long && (ground ? <GroundBar /> : <Dock />) :
```

and in the same component's `usePick(...)` call (line with `'phase', 'screen', 'rec', 'loaded', ...`), add `ground` to both the destructuring and the key list: `const { phase, screen, rec, loaded, boot, calm, big, panel, sid, ground } = usePick('phase', 'screen', 'rec', 'loaded', 'boot', 'calm', 'big', 'panel', 'sid', 'ground')`.

3. `escape()`: replace

```ts
  const g = useGame.getState(); if (g.leaving) return g.stay();
```

with

```ts
  const g = useGame.getState(); if (g.ground) return g.groundDone(); if (g.leaving) return g.stay();
```

4. `keys()`: in the `if (mod) { ... }` line, replace `if (g.leaving || g.ending || !open4work(g) ||` with `if (g.ground || g.leaving || g.ending || !open4work(g) ||`.

Then replace

```ts
  if (nudgeKey(e)) return;
```

with

```ts
  if (g.ground) { if (groundKey(e, meaning(e, here(g), g.own, g.single))) e.preventDefault(); return; }
  if (nudgeKey(e)) return;
```

(Space is handled earlier and only says "Press the start button"; that's fine while editing.)

- [ ] **Step 5: Style (`src/app/globals.css`)**

Append at the end of the file:

```css
/* Stage editor: the ground bar sits where the dock does. */
.dock.ground { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px; }
.dock.ground > p { flex: 1 1 100%; margin: 0; }
.dock.ground .count .btn { width: var(--tap); height: var(--tap); }
@media (min-width: 900px) { .dock.ground > p { flex: 1 1 auto; } }
```

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "Ground.tsx|Lab.tsx|Build.tsx|Game.tsx" | head`
Expected: no lines.

- [ ] **Step 7: Commit**

```bash
git add src/game/ui/Ground.tsx src/game/ui/Lab.tsx src/game/ui/Build.tsx src/game/Game.tsx src/app/globals.css
git commit -m "Stage editor: ground bar, Custom ground and Edit ground"
```

---

### Task 7: Check in the browser

**Files:** none changed unless a check fails.

- [ ] **Step 1: Start a dev server for this worktree on port 4350**

Add to the session's `.claude/launch.json` (one folder up from the worktree) an entry `{"name": "stage", "runtimeExecutable": "npm", "runtimeArgs": ["--prefix", "game-stage", "run", "dev", "--", "--port", "4350"], "port": 4350}` and start it with `preview_start` `{name: "stage"}`.

- [ ] **Step 2: Walk the flow at desktop size**

1. Title → Sandbox → open the yard panel → Ground and weather → Rock: **Custom**. Expected: the dock becomes the ground bar; "Add a rock to start."
2. **Add rock** → a rock appears with an ochre outline, "Rock 1 of 1".
3. Drag it → it moves in 0.25 m steps and stops at the yard edge and short of the entry strip.
4. Height + three times → 1.75 m. Arrow keys move it; E and Z change the height; Delete removes it.
5. Choose **A stair** then **Custom** again → the stair becomes 5 editable rocks.
6. Place a post where a rock will go, edit ground, move a rock over it, **Done** → toast "1 piece was inside rock…"; Ctrl+Z brings the post and the old ground back.
7. **Edit ground**, move something, **Cancel** → the ground is back as before.
8. **Start siege** on a custom ledge 0.5 m tall → raiders climb it; a 5 m block → they go round it.
9. Reload the page → the custom ground is still there.

Check `read_console_messages` with `onlyErrors: true` after each step. Expected: none.

- [ ] **Step 3: Phone sideways (844 × 390)**

`resize_window` to 844 × 390. Repeat steps 1 to 4 with taps. Expected: the bar wraps onto two lines and every button is at least 44 px tall. Reset with `resize_window` preset `desktop`.

- [ ] **Step 4: Run the whole test suite in the background**

Run: `npm test` (more than 5 minutes; background).
Expected: the same pass/fail list as `main` plus the 14 new stage tests passing.

- [ ] **Step 5: Commit any fixes**

```bash
git add -A src tests
git commit -m "Stage editor: fixes from the browser check"
```

---

## Not in this plan (from the spec)

- Moving the bell or the raiders' entry, a stage library, a sculpt brush.
- Pinch-zoom on touch while editing ground: the editor's hand-rolled pinch lives in the normal touch handlers, which ground mode bypasses. One-finger orbit still works through the orbit controls. Add it if testers miss it.
- A warning when rocks wall off the bell.
