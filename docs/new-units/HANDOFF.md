# Handoff: animating new units for The Last Bell

You are animating new units for a low-poly castle building and defence game that runs in the browser. This is the process that took the existing units from stiff to believable, adapted for a cloud machine: no graphics card, and no outside video critic. You judge your own work, so the steps that keep you honest matter most.

**The owner's bar, in their words:** "Get all the animations as realistic as possible, walking, dueling, bow shooting, etc".

## 1. Fill in before starting (owner)

One block per unit:

- **Name, side (raider or defender), one-line character:**
- **Model:** file, or "needs one"; height or length in metres
- **Body plan:** human, four-legged, or other
- **Moves like (real animal or person; reference video if any):**
- **Weapon and how it attacks:**
- **Special abilities (climbs, swims, carries riders, throws...):**
- **How it dies; can it lose limbs or its head:**
- **Rules:** hp, speed, cost, first wave (or "you propose")
- **Base branch and work branch:**

If something that changes the result is blank, ask all such questions at once, as multiple choice with your recommendation first.

## 2. Start

```bash
npm ci
npx tsc --noEmit -p .
node --experimental-strip-types --no-warnings --test tests/shooting.test.ts
```

- Read `AGENTS.md`, then `DESIGN.md`. This Next.js differs from what you know: its docs are in `node_modules/next/dist/docs/`.
- `node_modules` is not in git. Run the test command above with the `--experimental-strip-types` flag or nothing works.
- Dev server: `npm run dev`. `/?gallery&scene=zombear&only=attack` shows one unit in a made-up recording. All options are in the comment at the top of `src/game/view/gallery.tsx`.
- For pictures: `npm i playwright` in a folder outside the repo, `npx playwright install --with-deps chromium`, then `export PLAYWRIGHT=/that/folder/node_modules/playwright`.
- Run the baseline tests before you change anything and write down what already fails. Known at the start (3b0c6e7): `over-wall`, 'a jump to just after the landing shows the arms on their way too' (being fixed on the Mac).
- You are on `cloud/new-units`. Branch from it for your work, for example `cloud/<unit>`.

## 3. How it works

1. **The simulation decides, the drawing shows.** `src/sim/` runs at 60 ticks a second and is deterministic. It decides who moves where, who is hit and who dies, and writes a recording. `src/game/view/` draws a recording and changes nothing in it.
2. **A pose is a pure function of recording + tick.** Jumping to tick 500 must look the same as playing up to it. No state that depends on having played, no `Math.random()` in poses (use `hash` from `src/sim/math.ts`).
3. **A blow lands at 55% of its strike clip.** Never move that. Bend the drawing so weapon and body meet on that tick.
4. **There are no baked clips on the animals.** Code sets a few numbers (trunk, back, head, each paw) and the legs are solved from the feet up, so a planted foot stays planted.

| What | Where in `src/game/view/` |
|---|---|
| People: drawing, steps, posture | `people.ts`, `gait.ts`, `carriage.ts`, `stance.ts` |
| Fighting, footwork between blows | `combat.ts`, `duels.ts` |
| Bows and crossbows | `shooting.ts` |
| Four-legged skeleton and steps | `beastRig.ts`, `beastPose.ts`, `beastGait.ts`, `animalMotion.ts` |
| Worked examples of big units | `zombearMotion.ts`; `dornakMotion.ts`, `dornakCrew.ts`; `golem.ts`, `golemLimbs.ts` |
| Dying and gore | `deaths.ts`, `gore.ts`, `crush.ts`, `bites.ts`, `wallFall.ts` |
| Dust and blood | `particles.ts` |
| Sounds | `../sound.ts` (which file), `../murmur.ts` (steps), `stage.tsx` (`hear`: blows) |

**Closest example to copy from:** human with a weapon: the orc. Four legs: the zombie bear. Huge, or with riders: the Dornak. Stone or machine: the golem.

## 4. Adding a unit

1. Add its name to `RaiderType` (or `UnitKind`) in `src/sim/model.ts`. Many tables are typed by that name, so `npx tsc --noEmit -p .` lists places that need an entry. It does not find everything: also run `grep -rn "zombear" src tests` and go through each place that names a comparable unit.
2. Rules: `src/sim/roster.ts` (hp, pace, cost), its brain (`raiders.ts`, `defenders.ts` or a file of its own like `zombear.ts`), mass in `units.ts`, waves in `armies.ts` and `survival.ts`.
3. Words and pictures: `story.ts`, `guide/entries.ts`, `guide/demos.ts`, `portraits.ts`, `ui/icons.tsx`, `condition.ts`.
4. Model: `public/actors/<name>.glb`. Animals go through `scripts/pack-beasts.mjs`, which needs Blender (set `BLENDER`). If you cannot get Blender, say so early. Do not fake a rig.
5. Gallery scene with `only=` for walk, attack, special move and death. Build this **before** animating: it is how you will look at everything.
6. Old saves must still load, and battles without the new unit must give exactly the same results. Prove both with tests.

Keep the rules work and the animation work in separate commits. Once the rules are agreed, animation must not touch `src/sim`.

## 5. The loop (one round)

1. **Study the reference first.** Watch or read how the real animal or person does it. Write down five facts you can check: footfall order, how long each foot stays down, what moves first in a blow, where the weight is.
2. **Take pictures** of the same moments from the same cameras every round: walk, turn, start and stop, attack, being hit, special move, death.
3. **Write what a stranger would say is wrong**, one plain sentence per clip, before looking at any code.
4. **Get a cold critic** (section 7).
5. **Check each complaint against the numbers.** About a third of ours were false: perspective, or slow motion. Record the false ones so nobody chases them again.
6. **Fix the top five at the cause.** Five changes anyone can see at normal speed beat twelve small ones. Do not call something done because a number moved.
7. **Add a small test per measurable fix and see it fail on the old code.**
8. **Take the pictures again** from side, front and back. Many fixes looked right from one side only.
9. **Commit**, with a message that says what a player will notice.

Stop when two rounds in a row bring nothing visible, or at the limit the owner set.

## 6. Looking without a graphics card

`docs/new-units/film-kit/stills.mjs` takes small low-detail pictures from side, front and back:

```bash
node docs/new-units/film-kit/stills.mjs 3000 /tmp/st "zombear&only=attack" zombear 60,64,68,72,76,80 2.4
ffmpeg -pattern_type glob -i '/tmp/st/*-side.png' -vf "scale=480:-1,tile=6x1" -frames:v 1 /tmp/side.jpg
```

- Tested with software rendering on a Mac: about 1 second a picture after half a minute of loading, and the poses matched those drawn by the graphics chip. **Not tested on Linux or a cloud machine**, which will probably be slower.
- Take a picture every 2 to 4 ticks through a blow, and every 6 to 8 for a walk. Tile them into one strip, so you see movement and not poses.
- Full detail took about 3 seconds a frame even at 640x360. **Do not render full films in the cloud.** Hand the branch back and let the Mac do it.
- `moves.mjs`, `staged.mjs`, `real.mjs` and `cut.film.py` are the full film tools, for the Mac (`GL=metal`). Their clip lists cover the existing units: add the new unit's clips there. `cut.film.py` also needs numpy, Pillow, ffmpeg and a `FONT` path.

Pictures miss jerks and sliding, so **measure those** by painting ticks in a test (see `tests/zombear-motion.test.ts` and `tests/combat.test.ts` for how):

| Check | What to look for |
|---|---|
| Foot sliding | a planted foot moves less than about 2 cm between ticks |
| Ground | no foot, hand or body below the ground or floating above it |
| Jumps | no joint turns or moves far more in one tick than in its neighbours |
| Contact | distance from weapon to body on the hit tick is close to zero |
| Same from cold | jumping to a tick gives the pose that playing gives |
| Copies | two of the same unit are out of step |
| Sound | plays on the tick of contact, not before or after |

## 7. The critic

The original process had an outside video model score each film. Replace it with a **fresh subagent that has seen neither your code nor your reasoning**. Give it only the picture strips, the time between pictures, the reference facts, and this:

> You are a senior game animation director. Judge how REALISTIC each body moves: weight and balance, foot contact (sliding, floating, sinking), steps matching speed, hips driving shoulders, anticipation, contact, follow-through and recovery, and whether this creature moves like itself. For each clip give a score from 0 to 10, exactly what looks wrong and in which picture, and one concrete fix. Then the six most valuable fixes in order. The low-poly style stays. Where bodies stand and when a blow lands cannot change. Score lower if something got worse. Do not be polite.

- Use a new critic each round. Tell it the earlier scores and what changed, but not what you hope it will say.
- It cannot see true motion or hear sound. Say so in your report.
- **Do not compare its scores with the old ones** (gore 92, movement 73, creatures 64). Different judge, different material.
- After the fixes, a second fresh agent tries to **prove them wrong** and may repair real faults. This caught something in nearly every round.

## 8. What usually looks wrong

- **No weight.** The body must sink onto each foot; big things start and stop slowly; the hips move before the arms.
- **Blows that stop short or arrive late.** Reach must be shown on the hit tick, and the victim reacts on that same tick.
- **Flying flat.** A lunge keeps the hind feet pushing. Tonnes of body never hang in the air: one hand or foot always carries the load.
- **Statues.** Anyone waiting breathes, shifts weight and looks around.
- **Twins.** Two of a kind in step look like a copy. Offset by about half a stride.
- **Snap turns.** Turn by stepping, starting earlier in the wind-up.
- **Tidy corpses.** The dead go slack: chest, hips and cheek on the ground, nothing held up.
- **Climbing like a lift.** Heave, pause, heave, with every hold on the wall.
- **Things inside things.** Weapons through shields, heads through skirts, limbs in walls.

## 9. Rules

- **Never push to main or merge without the owner's yes.** Work on your own branch and commit there. If the cloud setup needs a push to hand the work back, push only that branch.
- `PeopleArt.draw` must stay under 61,440 bytes of bytecode (`tests/shooting.test.ts`), and it is almost full. Put new code in functions or files of their own.
- It must run on phones, and the "Reduced effects" setting must keep working. Blood only shows when the gore setting is on.
- No em or en dashes and no film names in game text. The style stays low-poly.
- No paid services or downloads without asking. Check the licence of any motion data; NVIDIA's evaluation-only clips are not allowed.
- **Sounds:** reuse what is in `public/sfx`. If one is missing, list what you want (one line each, with length); it can be generated on the Mac.
- Other people are changing `people.ts`, `gore.ts`, `animalMotion.ts`, `golem*.ts`, `dornak*.ts` and `zombear*.ts` right now. Prefer new files and keep edits in those small.

## 10. Hand back

1. Branch and last commit, and the commit it started from.
2. Per unit: what a player will notice, in plain words.
3. Picture strips for each move, before and after where there is a before.
4. Tests: how many pass, and what fails and why.
5. **What you did not do or could not check.** At least: real motion at full speed, sound by ear, and phones.
6. Clip lines to add to `moves.mjs`, so the Mac can film the units.
7. Sounds wanted.

On the Mac, the units are then filmed at full quality, scored, and shown to the owner in a "notice the change" video: each change pointed out, at normal speed and then in zoomed slow motion.
