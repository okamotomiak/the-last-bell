# Moving soldiers, stairs, a stockpile and a barracks

Decided with the player on 2026-12-17: barracks only (no weapon workshops), everything is carried to a stockpile that raiders can burn and loot, both sides use stairs, soldiers move in the Long Siege and in Survival.

## What we take from Stronghold
| There | Here |
|---|---|
| Workers' goods go on one stockpile, made larger with more squares | The same. Piles may stand anywhere, not only side by side |
| A soldier costs goods, gold and one idle peasant, who walks to the barracks | The same, without gold |
| Click a soldier, click a place. A red cross means no stairs lead there | The same |
| Stairs are built against a wall | The same |
| Granary, weapon workshops, armoury, gold, popularity, patrols, stances | Left out. Food lies on the stockpile too |

## 1. Moving soldiers (Long Siege and Survival)
- **Select:** click one. Shift and click adds one. Shift and drag draws a box. Double click takes everyone of that kind in view. On a phone: tap one, then an "All archers" button. The panel says how many are selected.
- **Move:** with your own soldiers selected, click or tap the ground or a wall top. They spread out so nobody shares a spot. Esc, or the panel's close button, lets go of them.
- **Marker:** green where they can go. A red cross where they cannot, with the reason ("No way up. Build stairs").
- The place they are sent becomes their post. They return to it after a fight, and it is saved. Someone moved while "Fall back" is on leaves the bell for the new post. "Fall back" again calls everyone.
- Soldiers on an engine leave it when moved away. A guard or mason sent next to an engine works it, as now.
- Works while paused. Villagers cannot be moved: their work decides where they are.
- One new command, `{ type: 'move', ids, x, y, z }`, recorded like the other orders, so replays stay exact. It sets `Person.home`.
- The twelve challenges and both castles are not changed. Moving is refused there.

## 2. Stairs (Long Siege, Survival, Sandbox)
- Two wooden pieces, known from the start: **short stairs** (1.2 m up) and **stairs** (2.4 m up, for a standard post wall or five courses of stone). Steps stay below the 0.45 m people can climb.
- They snap to the side of a wall or deck with the top step level with it. E, Z and the arrow keys work as for other pieces.
- They are real pieces: they carry weight, burn, break and can be sold. If the stairs go, the people above are cut off until you build new ones.
- **Both sides use them.** Raiders count them as a way in like any other ground. Nothing new is needed in how they think.
- Soldiers already on a wall in an old save stay there.

## 3. Stockpile (Long Siege)
- A new building, 2.4 by 2.4 m, flat, wood 10. A new siege starts with one near the bell. Logs, blocks and sacks on it grow and shrink with what you own.
- **Nothing counts until it is set down.** Each worker works at the building, fills an armful, carries it to the nearest stockpile or storehouse and walks back. The instant share (94%) goes.
- Rates go up so that a workplace 6 m from a pile brings in what it does today. Closer earns more, farther earns less.
- Each stockpile holds 250 of each good. A storehouse still adds 150 and also takes deliveries. What you own is one total, spread evenly over your piles by their size.
- **Burnt or wrecked:** you lose that pile's share. Fire takes it bit by bit, so putting it out saves the rest.
- **Looted:** a raider who gets to a pile with no defender near may grab an armful (10) and run for the edge of the yard, three raiders at a time at most. Bring one down and the armful comes back to you.
- If no pile is left, villagers carry goods to the bell as they do now, with room for 60 of each. Nobody gets stuck.
- The farm, woodcutters and stone yard show how far their pile is when you select or place them.

## 4. Barracks (Long Siege)
- A new building, 3.2 by 2.8 m, with a flat battlement roof (for looks, nobody stands on it), wood 20. Known from the start. A new siege does not have one, and the starting guard stays.
- Select it, or open Soldiers in the build bar: a button for each kind with its price. Each press orders one. Goods are paid at once and given back if you cancel.
- The villager with the least to do walks in, is inside while gearing up, and comes out armed. Archer 6 s, mason 6 s, guard 8 s, crossbow 10 s, knight 16 s. One at a time for each barracks, up to 8 waiting. A second barracks halves the wait.
- New soldiers walk to the **flag**, which you place by clicking the ground or a wall top. The flag starts in front of the door.
- Orders go on when raiders are in, so a villager on the way to arms does not hide. If that villager falls, the next one goes.
- No barracks: the Soldiers list says "Build a barracks first". If the barracks falls, what was not finished is paid back.
- Soldiers are no longer placed straight into the yard in the Long Siege. Survival, challenges, castles and the Sandbox still place them.
- "Back to work" stays: a soldier becomes a villager again.

## Old saves
They load. A free stockpile is put on the nearest free ground by the bell. If there is no room, the bell rule above holds until you build one. Soldiers, posts and goods stay. Goods above the new limit are kept until spent.

## Where it goes in the code
| Part | File |
|---|---|
| `move` order, posts, spreading out | `sim/defenders.ts`, `sim/tune.ts` |
| Stair pieces and their shape | `sim/model.ts`, `sim/sim.ts`, `game/view/shapes.ts` |
| Carrying, shares, loot | `sim/realm.ts`, `sim/raiders.ts` |
| Barracks queue and flag | `sim/realm.ts`, `sim/village.ts` (saved) |
| Selecting, marker, barracks panel | `game/view/`, `game/ui/Run.tsx`, `game/ui/Long.tsx` |
| Field guide entries for stairs, stockpile and barracks | `game/guide/` |

Today's hauling code is replaced, not kept beside the new one.

## How we know it works
- One test per rule: a soldier climbs stairs to a new post; no stairs means a red cross and no move; raiders use stairs; goods count only once set down; a burnt pile costs its share; looted goods come back when the looter falls; an order cancelled or cut short is paid back; a villager becomes the soldier ordered; old saves load; replays of moves match exactly.
- Balance: 24 Long Sieges played by the test player before and after. Target: the average wave reached within one wave of today on Normal.
- The existing 286 tests pass. Both screens checked in a browser at desktop and phone size. Game speed stays at 1x.

## Order of work
1. Moving and stairs. 2. Stockpile and carrying. 3. Barracks. 4. Balance, guide, phone. The playable copy is updated after each of the first three.

## Left out on purpose
Stone stairs, patrols, stances, numbered groups, weapon workshops, a separate granary. Each can be added later without undoing this.
