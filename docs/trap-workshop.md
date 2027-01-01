# Trap Workshop

## Where to play

Open **Trap designer** from the title screen for a clean bench or from a yard to return with the completed build. In The Long Siege pause and use its tile in the build bar. Use **Fasten → Draw ropes, pulleys and tripwires** for the separate in-yard rope tool.

- Set a post's dimensions in **Materials**, place two posts, then click each end of a **Brace**. The quote includes the fastenings. Select several parts with Shift-click or **Select several**. **Mirror** keeps internal links together. Reconnect any highlighted external links.
- **E** and **Z** raise or lower by 25 cm. Hold Shift for 5 cm. **R** turns, **G** toggles snapping and **F** focuses the selection. Right-drag in **Angle** to orbit, above or below the ground. **Under** goes straight below, so you can set spikes on the bottom of a part without raising or turning it. Middle-drag or use **Pan** to slide, and scroll to zoom. Use **Fit** to frame tall work.
- The inspector changes actual size, mass and price. Changing a support carries attached parts with it. Edit a rope's length separately. A pulley shares one length between its two sides. A red connection identifies what limited an edit.
- **Test with raider** runs a soldier, squad, zombies or a troll. **Gravity only** checks the structure by itself. Use **Stress** and **Path**, then **First failure** to review a break. **Edit** restores the design from before the test.
- Under **Mechanisms**, place a trigger and a device. Choose **Cord**, then the trigger and then the recipient. Each output has its own cord. Choose a **Lever** in battle and dispatch a guard or mason. A contact alarm needs the actual moving part to reach the switch. A rail gate follows group orders only if enabled in its inspector.
- **Save** stores a named design. **Place in yard** creates an independent instance. The standard yard continues to use standard parts. Existing fixed-castle and part restrictions still apply.

## The guide to every mechanism

The field guide has a **Trap designer** group with a page for each trigger, device and line tool. **How these work** in the designer opens it. The design on the bench is set aside and comes back when the guide closes. Each page has an example trap that the player can open whole or build step by step.

- The examples are in `src/game/mechanismPlans.ts`, under the id of the page. The picture on the page, the designer and the tests all use the same plan.
- Add three illustrated moments to `src/game/guide/stories.ts` for each example. Link them to events in the demo so that the pictures still jump to the right action if the timing changes. `tests/guide.test.ts` checks the artwork and plays each demo to verify the order of those events.
- A new kind in `fittings` needs a page in `entries.ts`, an example and a demo. `tests/mechanism-guide.test.ts` fails until it has them, and runs every example from several starting places.
- Raiders walk round anything that hangs below head height, so hold a swinging load higher than that.

## Pulley systems

**Lessons → Pulley systems** teaches six rigs: single whip, gun tackle, luff tackle, twofold purchase, gyn tackle and a tackle on a tackle. The frame and stones stand ready. The player adds the ropes and wheels with numbered steps, or alone with a coach that says what is still missing.

- `src/game/tackles.ts` holds the rigs. The drawing, the steps, the coach and the guide page **Block and tackle** all come from the same plan. To add a rig, add a line to `TACKLES`.
- `purchaseOf` reads any rope the player draws and names it in the inspector. It counts the ropes that pull up on the load, and refuses ropes that pull sideways.
- Success is measured from the recording. `tests/tackles.test.ts` checks that every rig really lifts at its stated ratio, and that the same stone fails on a single whip.

**Lessons → Swivel traps** teaches three traps that only work with a swivel: a tipping tray, a flail and a sweeping arm. The timber stands ready. The player adds the swivels, the rope that holds the trap back and the trip line. The sweeping arm also needs its tilt locked.

- `src/game/swivels.ts` holds the traps, with the same split as the pulley systems. Each one also sets the raider's start and path, because a raider left alone walks round the posts.
- The coach accepts any trip line close enough to work. `tests/swivel-lessons.test.ts` builds each trap from its own steps and checks that it catches the raider, also 10 cm to either side.
- Leave room between the counterweight and the load, or they jam. The counterweight must run from a wheel on the beam.

## What persists

A named design, a deployed assembly, its active raid state and a replay have different lifetimes. Preserve that separation when adding tools.

| Owner | Contract |
| --- | --- |
| [[model.ts]] and [[workshopEdits.ts]] | A local cut stores all three dimensions. Old beams remain round. A rectangular beam also has the sawn flag. Shape, price, clearance, grips and simulation share these dimensions. Transform all selected parts before solving the connections. |
| [[designer.ts]] and [[trapPlans.ts]] | Validate before import, generate fresh part, assembly and joint IDs on placement, and remap internal links once. Local grips rotate with the solid. Wire offsets and cord guides rotate with the assembly. Save a clean design without live motion or unpaid flags. |
| [[fittings.ts]] and [[mechanisms.ts]] | Define hardware and its controls separately from the per-raid state. Check actual movement, obstructions, contact and intact connections in the simulation. Every consumer uses the same events. Keep drawing logic in [[gearArt.ts]]. |
| [[cablePhysics.ts]], [[stress.ts]] and [[stressRead.ts]] | The simulation measures tension, strain and brief peaks. A color between measured joints is an estimate. Stress display and playhead scrubbing never change the live simulation. The bench preview runs on a copy. |
| [[recording.ts]] and [[story.ts]] | Preserve compact positions for ordinary frames and accept wider frames for extreme coordinates. Compute peaks only up to the playhead. Rewind must clear future peaks, breaks, alarms, spills and shots. |
| [[trapRestoration.ts]], [[survival.ts]] and [[realm.ts]] | Snapshot the placed rig before fighting, including edits since placement. Keep released catches separate from broken fastenings. Compare against recovered material once after the raid. A save must retain active and queued waves, spent devices, remaining fire and pending bills. |

### Reset rules

- Survival settles after a win. The Long Siege waits for the entire raid to clear, including overlapping and queued enemies. During a raid the player cannot refill spent devices.
- Return intact parts and recoverable stones to their saved positions. Reload bolts for free. Bill broken parts, snapped connections and spent contents once. Connected assemblies sharing a fastening settle together.
- When funds cover the total, restore everything. Otherwise apply free resets immediately and leave the other designs inactive until the player chooses which to fund. Recheck funds when applying each choice.
- New Designer saves opt into this flow. Existing unmarked legacy designs keep their former repair behavior until resaved in the Designer. Editing a library entry must never change a previously placed assembly.

## Regression checks

Run from the game root with the project's Node version and dependencies.

```sh
node --experimental-strip-types --no-warnings --test tests/workshop-*.test.ts
./node_modules/.bin/tsc --noEmit
npm test
npm run build
```

Use a fresh browser profile for an end-to-end check. Run the swinging-log lesson. Save and rotate a custom build. Compare a raid and its replay with stress hidden, Live and Peak. Compare an open rail to an obstructed one. Play two Survival waves with a save and reload between them. Verify a Long Siege save while a trap is spent and another wave is queued. Compare time, budget, device state and the first event after resuming. Check both a desktop and a small landscape touch viewport.

## Comparing test runs

Every test with raiders is scored: how many were put out of the fight, hurt or knocked down, how many wounds there were, and when the first one was out. The test panel sets the running test beside the last one and the best one. **All runs** lists them with what changed in the build, and any earlier build can be put back on the bench. Undo reverses that.

Each run also has a **Reset cost**: what a siege would charge after that fight to set the trap up again. **Likely reset cost** is the average over the tests of the same build, whoever the enemy was, with the parts that make it up and how often each was lost. The Long Siege shows it in goods.

- `src/game/testRuns.ts` does the scoring from the recording. Only runs with the same enemy, start, path and wind are compared.
- `DesignTest` prices the reset with `assessTraps`, the same bill Survival and the Long Siege use, twice a second and at the end. Only the design is billed, never the yard around it. `src/game/resetCost.ts` turns the bills into the likely cost. A test worked by hand does not count, nor one in which the trap did nothing, unless it is the only one.
- Runs last as long as the plan stays open. Opening another plan, or leaving the designer, clears them.
