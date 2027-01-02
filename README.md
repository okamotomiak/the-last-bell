# The Last Bell

Build a castle from logs and stone, let the siege run, then see what broke first.

## Play

```bash
npm install
npm run build
npx serve out
```

`npm run dev` works too, while editing. The build is a plain folder (`out/`) that any static host can serve. There is no account and no tracking. With `npm run dev`, castles and scores are files on your computer, in `The Last Bell Saves` in your home folder, whichever browser or port you play in. Set `BELL_SAVES` to use another folder. Each player on the title screen has saves of their own, everyone after the first in a folder under `players`. The first change of a day keeps the earlier save under `backups` for a week. The built game has no server, so there the browser keeps them.

For a live playtest, serve `out/` and use `npm run build:preview` for updates. This keeps old worker files available to open tabs and publishes the new start page last. Use `npm run build` for a clean export once playtesting is over.

There is also a Mac app that updates itself after every change on `main`: [[docs/mac-app|the Mac app]].

It plays with a mouse and keyboard, or by touch on tablets and phones held sideways. The waves, the physics and the scores are the same everywhere. Only the drawing gets simpler on a slow device.

| Mode | What it is |
|---|---|
| Campaign | Act I follows the column from Kingsbell to the Greywater through four defenses and an optional stop at Hearth Abbey |
| Challenges | Twelve yards, each with one new idea, then two great castles that are already built |
| Survival | One castle on one of nine maps, fifteen waves, then endless. Easy, Normal and Hard |
| The Long Siege | Run a village while waves never stop. Villagers make the wood, stone and food, a workshop unlocks ideas, and it saves itself |
| Sandbox | Everything unlocked, and you set the siege |
| Simulator | Change gravity, materials and the crowd, then compare two runs |

### Village life in The Long Siege

Select the population count to open **Village**. The siege pauses while you read. Villagers choose work automatically. To guide one person, open **People** and set a job to **Prefer** or **Never**. **Reset to Auto** hands those choices back. **History** shows what they have learned and who they have helped.

Under **Orders**, sound the alarm, manage repairs or decide who can move in. Under **Work area**, drag or tap two corners to mark where villagers take jobs. They can still cross the line to deliver goods or reach shelter.

### Campaign playtest

For development, start with [[docs/campaign-systems|the campaign systems guide]] for code, asset rebuilds, saves and tests.

Choose **Campaign** and **Begin the story**. Drag to orbit the land, scroll to zoom, or use **All Edrun** to see the later regions. The bell marks the next defense. Mist lifts as you advance and Varen’s banner follows behind. The other acts are visible on the map only.

Keep the bell safe until the last cart passes. The carts follow the siege clock on a protected road, including when you scrub the replay. After Millford Bridge, sheltering the monks at Hearth Abbey adds seven credits to each of the last two budgets. You can finish Act I without visiting the abbey.

The game saves story pages, victories and each yard design. A defense restarts from the saved build. **Read opening** and **Read ending** revisit previous scenes. Challenge stars stay separate.

The Field guide, on the title screen and in the menu, has a page with a moving scene for every piece, trap, person and engine. Search it, look up a raider in What beats what, or open it in the middle of a siege, which waits. Its Trap designer pages explain every mechanism with an example trap to open or build step by step.

Every keyboard shortcut is listed in the game under How to play.

## Check

```bash
npm test
```

- `tests/early.test.ts` and `tests/late.test.ts` play every challenge: the starter must lose, the best answer must earn three stars, a second answer must also win, and the tempting wrong ones must fail.
- `?bench` on the page runs the load test: 200 pieces, 20 raiders, 50 boulders.
- `?animations` is the animation room: every unit and engine, move by move, as the game draws it, at any speed and frame by frame, real battles of one kind against another or against a wall, and notes that remember the moment they are about. On localhost the title has a button for it, elsewhere Shift+Alt+A opens it there. Moves are listed in `src/game/view/moves.ts`: a new unit or a new clip needs a line there, which `tests/animation-room.test.ts` checks for new fighters.
- `?gallery` shows every piece, person and engine (`&scene=wounds&gore` for the wounds). `?debug` puts the game's state on `window.lb`.

After changing strengths, prices or waves, see what a plain player makes of survival. It builds, repairs and never gives an order:

```bash
node --experimental-strip-types tests/survival.lab.ts normal 1 4
```

To check Act I alone, run `node --experimental-strip-types --test tests/campaign.test.ts`. This plays both a winning and a losing design for each defense.

## Where things are

- [[campaign-world]] and [[campaign-act1-script]] set the route and dialogue. Rebuild the compact map models from the game’s field kit with `node art/campaign-map.mjs`. THREE.Terrain supplies the seeded wilderness. Hand-shaped terraces, roads and rivers keep the settlements in place.

- `DESIGN.md` is the full set of rules: pieces, people, engines, commands, modes and the challenges.
- `src/sim/` is the game's rules and physics, with no drawing. `tune.ts` has the strengths and limits, `survival.ts` the waves and pay, `challenges/` the twelve yards and, in `castles.ts`, the two castles.
- `src/game/` is everything you see: `view/` draws the world, `ui/` has one file per screen, `store.ts` holds the state, `recording.ts` the replay.
- `public/sfx/` has the sounds, with a list of how each was made.
- `public/fx/` has the fire and smoke picture, from Unity Labs' free CC0 flipbooks; `CREDITS.md` there says how it is packed.
- The physics runs in a worker and only as far ahead as the page has watched, so the live view and the replay are the same recording. Orders are part of that recording.

Rapier does not report the load on a joint. Fastenings are ball joints with springs, and the load is read from how far each spring bends (about 8% accurate in the calibration check). The load view is for comparing pieces, not for real engineering.
