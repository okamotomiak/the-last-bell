# Stage editor (block ground) design

**Goal:** in the Sandbox, the player shapes the yard's ground out of rock blocks: add, drag, resize, raise, lower, remove. The ground saves with the design, so Drafts and Export carry it with no new storage.

Decided with Justin on 2026-12-19:

| Question | Choice |
| --- | --- |
| Where it lives | Inside Sandbox, from the "Your siege" panel |
| Controls | Drag to move, buttons to resize and raise or lower |
| Saving | With the Sandbox design |
| Extra | Start from a shape: "A gap" and "A stair" can become editable blocks |
| Not now | Moving the bell, moving where raiders enter, a stage library, a sculpt brush |

## How it works today

- A yard's ground is the flat floor plus `Scenario.terrain`, a list of upright boxes (`Box` in `src/sim/model.ts`).
- Everything already reads that list: where pieces rest (`groundUnder`, `restY`), placement errors ("Embedded in rock"), the physics (`sim.ts` turns each box into a fixed Rapier cuboid), and raider pathing (`nav.ts` keeps a height grid and climbs steps).
- The Sandbox builds its terrain in `siegeScenario()` (`src/game/siege.ts`) from `Siege.shape`: `open`, `mouth` ("A gap") or `stair` ("A stair").

So a custom stage is one more source for that list. The simulation, physics and pathing don't change.

## The player's flow

```mermaid
flowchart LR
  P[Your siege panel] -->|Ground: Custom| E[Edit ground]
  P -->|Edit ground button| E
  E --> S[Tap a rock to pick it]
  S --> D[Drag to move]
  S --> B[Wider / narrower, deeper / shallower, higher / lower]
  S --> R[Remove]
  E --> A[Add rock]
  E -->|Done| F[Ground saved, castle refitted]
  E -->|Cancel| P
```

1. In "Your siege", Ground shows **None, A gap, A stair, Custom**.
2. Choosing **Custom** copies the current shape's blocks (none for None) and opens **Edit ground**.
3. In Edit ground, the dock is replaced by a ground bar: **Add rock, Remove, Width − +, Depth − +, Height − +, Done, Cancel**. The castle stays visible but can't be picked.
4. Tap or click a rock to pick it; it gets an outline. Drag it across the yard. A new rock appears 2 × 2 × 1 m in front of the camera's centre.
5. Keys reuse the existing bindings: arrow keys nudge, E and Z raise and lower, Delete removes, Esc is Done.
6. **Done** saves. Any castle piece now inside rock, or left floating, is dropped by the existing `fit()`, and a toast says how many ("2 pieces were inside rock and were removed"). **Cancel** puts the ground back as it was.

Ground can only be edited while building, never during a siege.

## Rules for a block

| Rule | Value | Why |
| --- | --- | --- |
| Count | at most 24 | Keeps physics and pathing cheap |
| Steps | position and size snap to 0.25 m | Easy to line up; matches piece snapping |
| Size | 0.5 to 12 m wide or deep, 0.25 to 5 m tall | The gap and stair shoulders are 4.8 m tall |
| Place | Fully inside the yard and at least 0.5 m clear of the raiders' entry strip (small yard: z ≤ 7.5; large: z ≤ 14) | Raiders and engines start there |
| Shape | Upright boxes only, no turning | `groundUnder` and pathing assume upright boxes |
| Bell | Stays where it is; if a block is under it, the bell sits on top | Matches "A stair" today |

Blocks may overlap each other, which makes L-shapes and steps easy.

## Data

- `Siege` gains `rocks: Box[]` and `SHAPES` gains `'custom'`.
- `siegeScenario()`: when `shape === 'custom'`, `terrain` is `rocks`, and the bell's height is the top of any rock under it.
- `readSiege()` checks every rock against the table above and clamps the rest into place (shrunk to fit, pushed out of the entry strip) and drops anything that isn't a box or comes after the 24th, as it already does for every other setting. Old saves have no `rocks` and read as before.
- Large yard: rocks are checked against whichever yard is active, so turning "large" off can drop rocks outside the small yard.
- "Start from a shape" reuses the boxes `siegeScenario()` already makes for `mouth` and `stair`.

No change to `Scenario`, `Box`, the worker, saves for other modes, or Export.

## Pieces of work

1. **Model** (`src/game/siege.ts`): `rocks`, `custom`, `readSiege` checks, bell height, and a `shapeRocks(shape)` helper.
2. **Edit mode state** (`src/game/store.ts`): `ground: { rocks, pick } | null` while editing; Done and Cancel.
3. **Picking and dragging** (`src/game/view/editor.tsx`, `src/game/view/pick.ts`): pick a terrain box when editing ground; drag on the floor plane with 0.25 m snapping, mouse and touch.
4. **Ground bar** (`src/game/ui/Build.tsx`, `src/game/ui/Lab.tsx`): Custom choice, Edit ground button, the bar with 44 px buttons on touch.
5. **Drawing**: custom rocks render the same way as the gap and stair rocks now, plus an outline on the picked one.

## Testing

- `tests/editing.test.ts` or a new `tests/stage.test.ts`:
  - `readSiege` keeps a valid rock, clamps an oversized one, pushes one out of the entry strip, drops one past 24, and reads an old save with no rocks unchanged.
  - `siegeScenario` with custom rocks gives that terrain, and the bell sits on a rock placed under it.
  - "Start from a shape" gives the same terrain as the `mouth` and `stair` shapes.
  - A castle piece inside a new rock is dropped by `fit()`.
- In the browser: build on a custom ledge, run a siege, and check that raiders climb a 0.5 m step and go round a 4 m block.

## Risks

- **Walling off the bell.** Raiders may not reach it. That's allowed in the Sandbox, and the siege simply shows it. A warning can come later if it confuses people.
- **Shared files.** Another session is editing campaign files on `main`. This work touches none of them and lives on `feature/stage-editor`.

Estimate: about a day.
