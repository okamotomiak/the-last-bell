# The Last Bell playtest report

**Date:** 24 December 2026  
**Build:** `cloud/new-units` at `ee773e0`  
**Viewports:** 1440x900 desktop and 1024x768 compact  
**Scope:** Hands-on play of title, settings, How to play, Field guide, Campaign Act I (The Postern Gate, Millford Bridge, Hearth Abbey), Challenges, Survival, Long Siege, Sandbox, Simulator, and `?gallery` 3D scenes. Balance labs and campaign/challenge unit tests were run alongside the browser pass.

This report records what the playtest actually showed. Screenshots live in [`docs/playtest-assets-2026-12-24/`](./playtest-assets-2026-12-24/). Coverage holes are listed at the end.

---

## 1. Executive summary

The Last Bell is a readable, physical castle-defense game with a strong core loop: build, start the siege, watch what fails, read the Why panel, rebuild. Title, campaign map, story pages after load, Field guide copy, and the result/replay tools already feel like a finished product. Campaign tests (34/34) and challenge tests (13/13) confirm that Act I defenses and the teaching yards have beatable designs.

The playtest found a smaller set of issues that a first-time player will hit quickly:

1. **Blood and gore starts on**, against the design contract in `DESIGN.md`.
2. **Survival wave 4 is a sharp difficulty cliff.** A live Normal run lost in 24 seconds. Labs on Easy, Normal, and Hard all died at wave 4 except one mixed Normal seed that reached wave 7.
3. **Long Siege hides Defenses, Units, and Stockpile** behind a tab row with no scroll cue, while the coach asks the player to build a barracks under Units.
4. **Field guide cameras miss the zombie bear and clip the troll**, so the teaching demos fail to show the units they describe.
5. **1024x768 review is cramped:** How to play clips the keyboard list, pause overlaps the result card, and the replay timestamp sits on top of event icons.
6. **Gallery framing and routing** clip Dornak, hide golem feet in bushes, and open the castle scene when the query is `?gallery=zombear` without `scene=zombear`.

The rest of this report is the prioritized roadmap, then UI, 3D, mode-by-mode notes, learning and balance, and a concrete fix for each finding.

### Prioritized fix roadmap

#### P0: ship blockers and design-contract breaks

| ID | Finding | Why it is P0 | Suggested fix |
|---|---|---|---|
| P0-1 | Blood and gore defaults to on | `DESIGN.md` rule 6 says gore is off at first. First-time players see bleeding, crushed bodies, and severed limbs immediately. | Set `gore: false` in `src/game/store.ts` (line 290). Keep the Settings checkbox. |
| P0-2 | Survival wave 4 cliff | Live Normal loss plus labs dying at wave 4 on Easy, Normal, and Hard, often with hundreds of spare credits. | Smooth `opening` in `src/sim/armies.ts` so wave 4 is closer to 120-130 rather than 150, or delay captains, ladder carriers, and shield bearers so they do not arrive together. Re-run `tests/survival.lab.ts`. |
| P0-3 | Long Siege tab overflow hides Units | Coach says "Build a barracks under Units" while Units is off-screen. Stockpile label is clipped to `ile`. | Give `.dock.long .tabs` a visible overflow cue, wrap or shrink tabs at 1440 and 1024, and scroll the coach target into view. Files: `src/game/ui/Long.tsx`, `src/app/long.css`, `src/app/polish.css`. |
| P0-4 | Pause menu covers the result card at 1024x768 | "The bell is lost" truncates to "The bell is lo". Why/Events and the replay bar are crowded. | Close or dock the pause dropdown when review opens, raise review z-index above `.drop`, and keep the result title fully visible. Files: `src/game/ui/bits.tsx` (`Menu`), `src/app/globals.css`. |

#### P1: first-session usability and teaching

| ID | Finding | Suggested fix |
|---|---|---|
| P1-1 | Unchecked Settings boxes look like filled dark squares | Style `input[type=checkbox]` in `src/app/globals.css` with a light border and empty fill when unchecked. Component: `Check` in `src/game/ui/bits.tsx`. |
| P1-2 | How to play keyboard section clipped at 1024x768 | Make `.dialog > div` scroll, keep the Keyboard summary visible, and add a fade or "scroll for keys" hint. Files: `src/game/ui/Dialogs.tsx`, `src/app/globals.css`. |
| P1-3 | Replay timestamp collides with bell/event icons | Offset `.now` above the track, or hide event marks under the playhead. Files: `src/game/ui/Run.tsx`, `src/app/globals.css`. |
| P1-4 | Field guide zombie bear demo shows an empty wall | Retune `eye` / `at` / `near` for `zombear` in `src/game/guide/demos.ts` so the bear is in frame for See it work. |
| P1-5 | Field guide troll demo clips the body on the left | Pull the troll camera back in `src/game/guide/demos.ts` (`troll.eye`, `troll.near`). |
| P1-6 | Timber Yard briefing clips Stars; coach overlaps the yard | Let `.yard` scroll, keep Stars inside the panel, and place the coach so Skip / Skip all stay clear of the briefing. Files: `src/app/globals.css` (`.yard`), coach UI. |
| P1-7 | Abbey/result copy mismatches | Header says `Footman 03 captured the bell`; Why says `Finn Underhill`. Hide `Taking the bell 100%` once the result is showing. Only offer Film of the biggest collapse when a collapse actually happened. Files: `src/game/ui/Review.tsx`, `src/game/view/stage.tsx`, `src/game/names.ts`. |
| P1-8 | Gallery cameras and query routing | Recenter Dornak, raise or pull back the golem camera, and accept `?gallery=zombear` as well as `?gallery&scene=zombear`. Files: `src/game/view/gallery.tsx`, `src/app/page.tsx`. |
| P1-9 | Ideas sheet clips Knights and Lofts under the dock | Give `.ideas-sheet` a bottom inset equal to the Long Siege dock height, and let `.branches` scroll. File: `src/app/long.css`. |
| P1-10 | Challenge stars are faint gray on dark cards | Raise star contrast on the Challenges list so unearned stars still read as progress. |

#### P2: polish, copy, and uncertain items

| ID | Finding | Suggested fix |
|---|---|---|
| P2-1 | Title subtitle is dimmer than the tagline | Lift the progress line (`0 of 12 courses laid`) toward the tagline color, or add a darker scrim behind the left copy. |
| P2-2 | Millford briefing can open on a pale fog yard | Hold the briefing until the 3D yard has painted, or show a loading plate. |
| P2-3 | `0 s` arrival times and `Stones used: 0 of 12` | Show `At start` instead of `0 s`. Clarify stone vs credit wording on campaign HUDs. File: `src/game/ui/Build.tsx`. |
| P2-4 | Events Castle filter can say `Nothing here.` after a capture loss | Default Events to All when Castle is empty, or explain that capture events live under Raiders. File: `src/game/ui/Review.tsx`. |
| P2-5 | Survival shop copy is awkward | Rewrite `Ammo · 12 arrows per credit. 2 credits spent last wave.` Keep credits and stones visually distinct. |
| P2-6 | Gallery moat is a flat cyan plane | Use the campaign water material for gallery moats. File: castle/show path in `src/game/view/gallery.tsx`. |
| P2-7 | People gallery shields show X crossbars | Confirm whether the X is heraldry. If it is a placeholder, replace it. |
| P2-8 | Simulator compare is thin with one run | Prompt for Run B more clearly, and keep rain-slider help text inside the panel. |
| P2-9 | Dev-only overlays | `Compare treatments · BBABBB` is already gated on `NODE_ENV === 'development'`. The Next.js N badge is also a dev overlay. Confirm a production build hides both. |
| P2-10 | Float credit display | One earlier note claimed `357.34166667`. Later HUD checks showed integers. Floor credits at every Survival HUD write if a fractional path still exists. |

---

## 2. UI, contrast, layout, and 1024x768 responsiveness

### Title screen

The title scene is the strongest first impression: the tower, bell, and mode plaques read clearly, and drag-to-look-around works. The main title and tagline stay readable over trees because of drop shadows.

The progress line is weaker. On the desktop crop, `0 of 12 courses laid. Hold a campaign yard to raise the tower.` sits in a dimmer tone over foliage. At 1024x768 the left copy wraps cleanly and the mode tower still fits, though the layout is tighter.

![Title left copy over trees](./playtest-assets-2026-12-24/title-desktop-leftcopy-crop.png)

![Title screen at 1024x768](./playtest-assets-2026-12-24/title-1024x768.png)

**Fix:** Raise subtitle contrast, or add a soft scrim behind the left copy so the progress line matches the tagline. Recheck at 1024x768 after the change.

### Settings: checkbox states, gore default, and leftover chrome

Unchecked boxes (`Reduced motion`, `Larger text`, `Reduced effects`) render as solid dark navy squares with no empty outline. Checked boxes show a small tick. On parchment, off and on are easy to confuse.

`Blood and gore` is checked on a fresh Settings open. `src/game/store.ts` initializes `gore: true`. `DESIGN.md` rule 6 says: no blood unless the player turns on Blood and gore in Settings (off at first).

The lower Settings crop also shows `Compare treatments · BBABBB`. That block is wrapped in `process.env.NODE_ENV === 'development'` in `src/game/ui/Dialogs.tsx`, so it is a local-dev leak. `Clear saved data` is readable, with a quieter border than the other rows. Music credit text is small.

![Settings default, gore on](./playtest-assets-2026-12-24/settings-desktop-default.png)

![Unchecked checkbox states](./playtest-assets-2026-12-24/ui-settings-checkbox-states-crop.png)

**Fix:** Default `gore` to `false`. Give unchecked checkboxes a light 1px border and transparent or parchment fill. Keep Compare treatments behind the development gate, and confirm a production build never shows it. Bump `Clear saved data` contrast one step.

### How to play scrolling

The How to play parchment is dense and readable. At 1024x768 the modal fills the viewport, title copy shows around the edges, and the Keyboard summary sits on the bottom lip. Expanding Keyboard requires a scroll that is easy to miss. Desktop expanded keyboard help is complete once the player finds it.

![How to play clipped at 1024x768](./playtest-assets-2026-12-24/howtoplay-1024x768.png)

**Fix:** Make the dialog body the scroll container (`src/app/globals.css` `.dialog > div`). Keep the Keyboard summary in view, add a bottom fade, and leave a few pixels of the next line visible so the player knows more content exists. Recheck empty key chips for comma, period, and brackets while doing this pass (`src/game/ui/Shortcuts.tsx`).

### Timber Yard HUD, coach, and Challenges list

The first challenge, Timber Yard, is the real first yard. The briefing panel clips the Stars section at the bottom. The coach overlay (`1 of 6`, `Place a post`) sits on the yard and crowds Skip / Skip all. Credits and the spent counter are small. The catapult label is cryptic until the player has seen a siege.

![Timber Yard HUD with clipped Stars and coach overlap](./playtest-assets-2026-12-24/first-yard-hud-desktop.png)

On the Challenges list, unearned stars are faint gray on dark cards. Yard numbers are tiny. The list is otherwise readable, and `0 of 60 stars` is clear.

![Challenges list with faint stars](./playtest-assets-2026-12-24/t2-challenges-list.png)

**Fix:** Let the briefing panel scroll and keep Stars inside it. Move the coach so it does not cover Skip. Increase unearned-star contrast on the Challenges list.

### Campaign briefing, pause, result, and replay

Millford Bridge can open on a pale, empty yard while the HUD is already live. The briefing lists `0 s` for the first footmen and `Stones used: 0 of 12`. Later frames load the real yard, so the fog looks like a load race. The `0 s` wording is still awkward after load.

![Millford briefing on a pale yard](./playtest-assets-2026-12-24/millford-briefing.png)

At 1024x768, opening the pause menu on the Hearth Abbey result covers the review card. The title truncates to `The bell is lo`. Why / Events tabs and the replay bar sit under the dropdown.

![Pause dropdown overlapping the Abbey result at 1024x768](./playtest-assets-2026-12-24/pause-1024.png)

The Abbey result itself has copy problems even with the menu closed:

- Header: `Footman 03 captured the bell, after 9.0 s.`
- Why panel: `Finn Underhill walked in...` / `Finn Underhill held the bell for 3 seconds`
- World tag still reads `Taking the bell 100%` after the loss
- `Film of the biggest collapse` is offered on a capture loss

![Abbey result copy and replay bar at 1024x768](./playtest-assets-2026-12-24/abbey-result-1024.png)

The replay timestamp sits on the scrubber. At 1024x768, `12.4 s` and `0.0 s` land on top of the bell and event icons at the right end of the bar. After a Millford loss, Events opened on the Castle filter and showed `Nothing here.` even though Footman 04 had captured the bell.

![Millford replay Events showing Nothing here](./playtest-assets-2026-12-24/millford2-replay-events.png)

Campaign map at 1024x768 is usable. Pins and the Burning Fields / Hearth Abbey labels stay readable. The Abbey card says `Earn one hero point.`, which matches campaign copy in `src/game/campaign/Campaign.tsx`.

**Fix:**

- Hold Millford (and other yards) on a loading plate until the scene paints.
- Change `0 s` to `At start` in `src/game/ui/Build.tsx`.
- Keep the pause dropdown from covering review. `.drop` is `z-index: 20`; review is `z-index: 3`.
- Use one name source for the result header and Why panel (`src/game/names.ts`, `src/game/ui/Review.tsx`).
- Hide the capture-progress tag once `r.result` exists (`src/game/view/stage.tsx`).
- Show Film of the biggest collapse only when a collapse event exists.
- Move `.now` (`src/game/ui/Run.tsx`) above the event marks, and default Events to All when Castle is empty.

### Survival HUD and shop

The Survival loss card is readable. The live Normal run ended at wave 4, score 565, Captain 01 after 24.0 s. The Why panel named Will Turnip and explained that nothing stood in the way. That explanation is useful.

The wave 4 shop is denser. The header shows `430 credits` and `102 stones left` together. Shop copy reads `Ammo · 12 arrows per credit. 2 credits spent last wave.` The left panel clips lower lines. Toolbar tiles can truncate (`Arch` to `Ar`) when the dock is packed. Later screenshot checks showed integer credits; a fractional display was not reproduced.

![Survival wave 4 shop](./playtest-assets-2026-12-24/t3-survival-wave4-shop.png)

![Survival wave 4 loss](./playtest-assets-2026-12-24/t3-survival-lost-wave4.png)

**Fix:** Separate credit and stone readouts. Rewrite the ammo line as two short sentences. Keep toolbar labels from truncating, or show the full name in the tile tooltip and a second line. Floor any remaining fractional credit writes.

### Long Siege tab bar, Stockpile, Units, and Ideas

This is the worst in-game layout problem.

On the Village tab at desktop width, the category row shows Village, Structure, Bracing, and Access. Defenses and Units sit off the right edge. The Village rail itself clips Stockpile to a leftover `ile`. The coach still says `Build a barracks under Units.`

![Long Siege tab row clipping Units and Stockpile](./playtest-assets-2026-12-24/t5-longsiege-tabrow-left.png)

After scrolling, Units can be reached, but Village and Structure leave the row, and there is no chevron or fade that says the row scrolls. `src/game/ui/Long.tsx` already calls `scrollIntoView` when a tab is clicked. `src/app/polish.css` sets `.dock.long .tabs { overflow-x: auto; }`. The missing piece is a visible affordance and a layout that keeps Units reachable at 1440 and 1024 without hiding the coach target.

The Ideas sheet is a clear five-column tree, then the bottom row clips. Knights and Lofts sit under the dock, so the last cards cannot be read or clicked cleanly. `.ideas-sheet` uses `inset: var(--gap)` in `src/app/long.css`, which lets the sheet run under the build dock.

![Long Siege Ideas tree clipped at the dock](./playtest-assets-2026-12-24/t5-ls-ideas.png)

**Fix:**

- Keep all six Long Siege tabs visible at 1440, or show a persistent overflow chevron.
- Scroll the coach target into view when the step mentions Units or Stockpile.
- Inset `.ideas-sheet` above `.dock.long` and let `.branches` scroll so Knights and Lofts stay fully on screen.
- Recheck Stockpile, Storehouse, and Healer tiles after the tab row is fixed.

### Simulator and Sandbox chrome

Sandbox and Simulator share the yard HUD. The Simulator Rules panel clips the rain help line at the bottom (`Heavy rain reduces grip and cuts out fires`). The Structure rail truncates Arch. Compare/Runs is understandable after a second run exists; with one run it looks empty.

**Fix:** Let the Rules panel scroll with the last help line fully visible. Keep Arch labeled in full. On Runs, say `Run B to compare` until a second recording exists (`src/game/ui/Review.tsx` Runs tab, `src/game/ui/Lab.tsx`).

---

## 3. 3D models, `?gallery` framing, visual readability, and graphical quirks

Campaign yards, story pages after load, the Field guide list, beasts, village, and the drawbridge demo generally look solid. The problems below are framing, routing, and a few materials.

### Field guide demos

The Field guide list is readable. Post, drawbridge, archer, and trebuchet demos show their subject.

Zombie bear See it work opens on an empty stone wall and yard. The bear is the lesson, and the camera starts on masonry. Troll See it work shows the club and a slice of body on the left edge, with posts in the center. Both are camera problems in `src/game/guide/demos.ts`:

- `zombear`: `eye: [6.2, 3.4, 4.2]`, `at: [0, 1.5, 0]`
- `troll`: `eye: [4.6, 4.7, 6.3]`, `near: [[1.35, 2.9, .6], [-.63, 1.82, 4.17], .4]`

![Field guide zombie bear demo with the bear out of frame](./playtest-assets-2026-12-24/field-guide-zombie-bear-seeitwork.png)

![Field guide troll demo clipped on the left](./playtest-assets-2026-12-24/field-guide-troll-seeitwork.png)

**Fix:** Recenter both demos so the creature fills the middle of the 3D pane for the whole See it work clip. Add a guide test that the subject bounds stay inside the camera frustum.

### Gallery scenes

`src/app/page.tsx` opens the gallery when the query has `gallery`. `src/game/view/gallery.tsx` then reads `scene`, defaulting to `castle`. A URL such as `?gallery=zombear` therefore opens the castle yard. The documented form is `?gallery&scene=zombear`. The captured `gallery-zombear.png` matches the castle scene, including the flat cyan moat.

Dornak is framed so far left that the snout and most of the head sit on the edge. The hardcoded view is `dornak: [1, 3, 12, 0, 1.4, 2]`.

Golem feet sit in foreground bushes. Later inspection found the feet on dirt rather than sunk through the ground; the remaining issue is framing. The golem view is `golem: [0, 6, 19, 1, 1.8, 0]`.

The castle gallery moat is a pale cyan rectangle, flatter than campaign water. Pieces gallery repeats that water. People gallery round shields carry black or white X crossbars that read as debug marks unless they are intentional heraldry. Gore and wounds captures often sat too far back, cropped figures at the edges, and in one pose stood a figure on a stone stack. Torn clips a creature arm at the right edge. Engines, beasts, and village are the stronger gallery scenes.

![Gallery Dornak clipped on the left](./playtest-assets-2026-12-24/gallery-dornak.png)

![Gallery zombear query showing the castle scene](./playtest-assets-2026-12-24/gallery-zombear.png)

![Gallery golem feet in foreground bushes](./playtest-assets-2026-12-24/gallery-golem.png)

**Fix:**

- In `gallery.tsx` or `page.tsx`, treat `?gallery=zombear` (and the other scene names) as `scene=...`.
- Recenter `VIEWS.dornak` so the whole head is in frame.
- Pull the golem camera up or back so bushes no longer cover the feet.
- Replace the gallery moat with campaign water.
- Confirm shield X marks; replace them if they are placeholders.
- Tighten gore/wounds/torn cameras so the subject is centered and wounds read at a glance.

### Other graphical notes

- Story page 1 can appear nearly black with a caption. Later pages look finished, so this is likely load timing.
- Long Siege wave 1 lighting is foggy; rain and fog wash out the village.
- Abbey cinematic standing stones read as low-poly cutouts against otherwise atmospheric lighting.
- Console during the playtest showed `THREE.Clock` deprecation warnings and AudioContext gesture warnings. No `pageerror` strings were recorded.
- The Next.js N badge appears in many captures because the session used `npm run dev`. Treat it as a development overlay unless a production build still shows it.

---

## 4. Mode-by-mode playtest breakdown

### Onboarding and Field guide

Title navigation is clear: Start building, Campaign, Challenges, Survival, The Long Siege, Sandbox, Simulator, Trap designer, Trap lessons. Settings, How to play, and Field guide are reachable from the title.

How to play explains the loop in one screen: build, start the siege, read why it fell, change one thing. The keyboard section is the weak part, especially at 1024x768.

The Field guide is the right reference, with stats, How it works, and What they do. The list is dense and usable. The moving demos for zombie bear and troll fail to show the subject, which undercuts the guide as a teacher.

Timber Yard is a heavy first yard: coach, clipped Stars, dense briefing. A player who starts with Start building meets this HUD immediately.

### Campaign

**World map and story.** Orbit, zoom, and All Edrun work. Pins are readable. Story pages look good after they finish loading.

**The Postern Gate.** Played through build tools (posts, beams, walls), a loss, and a later win. Carts stayed in sync (`1/4` on one attempt). Siege HUD is readable. 4x can show a Catching up overlay. Loss review named the capturer and the Why chain.

**Millford Bridge.** Played beam drag, undo, archers, guards, fire arrows, rebuild, and gap posts. Loss and victory were both captured. Briefing fog, `0 s` arrivals, and Events `Nothing here.` on the Castle filter were the main UI issues. The mission itself teaches towers, guards, and holding the crossing.

**Hearth Abbey.** Entered, built, sieged, and lost. The optional Bellmarch card is clear. Result copy mismatches (Footman 03 vs Finn Underhill, Taking the bell 100%, Film of the biggest collapse) showed up here. The Abbey choice flow was not fully verified as a separate beat after the loss.

**Burning Fields and Greywater Ford.** Not played in the browser. Campaign unit tests still passed for both, including a beatable defense without abbey supplies and an unreinforced loss.

**Later missions.** Not played in the browser. Tests cover Wolf Road through The Last Bell.

### Challenges

Played or captured: Timber Yard, Stone Steps, Ladder Night, Burning Wind, The Last Bell. Challenge tests in `tests/early.test.ts` and `tests/late.test.ts` passed 13/13, including traps, sally, moat, fire, duel, and last.

Challenges are the intended teaching path. Faint stars weaken progress feedback. Timber Yard HUD density is the first-session tax. Last Bell siege showed many downed bodies and a Catching up overlay, which is readable enough during a large fight.

### Survival

**Normal, hands-on.** Waves 1-3 were won. Wave 4 lost in 24 seconds. Oil becomes available before wave 4. The shop still held 430 credits. The loss felt sudden: captains and mixed threats arrived, and the bell fell before the new oil line could matter.

**Easy.** Start, company, and wave 1 were captured. Later Easy waves were not fully played live. Labs still died at wave 4 with 650+ spare credits.

**Hard.** Start screen captured. Later Hard waves were not fully played live. Labs died at wave 4.

Survival teaches one threat at a time through wave 3, then wave 4 jumps. The Why panel after the loss is the right recovery tool.

### Long Siege

Played the village loop: farm, house, workshop, barracks attempt, Ideas, archer order, company, economy, and wave 1 approach, fight, and result. Wave 2 timer start was observed; continuous pressure past wave 1 was thin.

The mode is understandable once the player finds Village, workshop, and Ideas. The tab overflow is the blocker: the coach asks for Units while Units is hidden, and Stockpile is clipped on the Village rail. Ideas is useful, then the last cards clip under the dock. Wave 1 fog is atmospheric and a bit hard to read.

### Sandbox and Simulator

Sandbox spot-check covered open yard, wall ghost, defenders, ground and weather, storm, siege frames, ending, result, and report. No unique sandbox crash or rules bug stood out beyond shared HUD truncation.

Simulator spot-check covered Rules, Siege, a low-gravity Run B, result, and Runs/compare. Low gravity ran. Compare stays weak until a second run exists. Rain help text clips.

---

## 5. User-friendliness, learning curve, difficulty curve, and balance

### User-friendliness

The core loop is friendly once the player is inside a yard. Build tools, Start siege, Why, Events, and Rebuild are the right verbs. Named Why lines (`Finn Underhill walked in, nothing stood in the way`) make losses feel fair, even when the header still uses `Footman 03`.

The first-session tax is HUD density:

- Timber Yard coach and clipped Stars
- How to play keyboard hidden below the fold at 1024x768
- Long Siege tabs hiding the coach target
- Survival shop and left panel packing
- Pause overlapping review at 1024x768

Settings gore-on-by-default is a content surprise on first open. Unchecked boxes make other settings harder to scan.

Simulator is a power-user mode. It works, and it asks the player to already understand Run A / Run B.

### Learning curve

Challenges are the right on-ramp. Timber Yard teaches wood and joints. Later yards add stone, ladders, fire, and combined arms. Faint stars make that ladder harder to see.

Campaign Act I teaches with a story reason: carts, towers, monks. Postern and Millford are playable teachers. Abbey adds a second path and a hero point.

Field guide is the right encyclopedia, and two key raider demos currently fail to show the raider.

Long Siege asks for a second literacy: stockpiles, workshops, ideas, waves that keep coming. The coach tries to teach that, then points at a hidden tab.

### Difficulty curve

**Campaign** is puzzle-like. Tests require a beatable defense and an unreinforced loss for each of the 12 yards. Hands-on Postern, Millford, and Abbey matched that: a thin yard loses, a considered yard can hold.

**Challenges** ramp by introducing one new pressure at a time. Tests confirm one good answer, a second answer, and tempting failures.

**Survival** is comfortable through wave 3, then wave 4 spikes. `src/sim/armies.ts` sets:

```text
opening = [42, 80, 100, 150, 200, 220, 280, 300, 342, 378]
```

Wave 3 budget 100 to wave 4 budget 150 is a 50% jump. The comment above that table says Survival teaches one threat at a time, then grows steadily. Wave 4 is the ladder/captain/shield arrival, and the live run lost in 24 seconds.

**Long Siege** wave 1 was held in the captured run. Later waves were not stressed enough to judge the fifth-wave surge (`n % 5 === 0 ? 1.45`).

### Balance labs

Lab player: plain builder, mixed/timber/stone plans, no live orders.

| Plan | Result |
|---|---|
| Mixed Normal, seeds 1, 2, 4 | Fell at wave 4. Scores 545, 545, 520. After wave 3, spare credits about 277-284. |
| Mixed Normal, seed 3 | Reached wave 7, score 1150. Wave 4 won with 1 unit left. |
| Mixed Easy, seeds 1-2 | Fell at wave 4. Spare credits at loss 674 and 651. |
| Mixed Hard, seeds 1-2 | Fell at wave 4. Spare credits at loss 219 and 245. |
| Timber Normal, seeds 1-2 | Fell at wave 4. Captains took the bell. |
| Stone Normal, seeds 1-2 | Fell at wave 4. Ladder carrier or captain took the bell. Spare credits were low (single digits after wave 3). |

Easy dying at wave 4 with 650+ spare credits means the spike is not only a Normal or Hard problem, and it is not only a broke player. The lab never gives orders, so a skilled human can do better. The live Normal loss, with oil available and 430 credits in the shop, still shows that wave 4 arrives faster than the new tools can be learned.

Campaign tests: 34/34 passed. Challenge tests: 13/13 passed.

### What already works

- Title, mode tower, and campaign map
- Story pages after load
- Why panel as a teaching tool
- Deterministic rebuild loop
- Field guide copy and most still views
- Sandbox as a free yard
- Simulator rule changes, including low gravity

---

## 6. Concrete suggested fixes

Each item names the finding, the change, and the files to touch.

### Design contract and settings

1. **Gore default.** Set `gore: false` in the `useGame` initializer in `src/game/store.ts`. Add a store test that a fresh profile has gore off. Keep the Settings checkbox and the `preload()` call when the player turns gore on (`src/game/ui/Dialogs.tsx`).
2. **Checkbox chrome.** In `src/app/globals.css`, replace the bare `.item input` rule with unchecked styles: visible border, empty fill, ochre only when checked. Keep the 18px hit target.
3. **Clear saved data.** Raise contrast on that row to match `Show the tutorial again`.
4. **Compare treatments.** Leave the development gate. Add a production smoke check that the string is absent.

### Survival balance

5. **Wave 4 budget.** In `src/sim/armies.ts`, change `opening` so wave 4 is a smaller step than 100 to 150. A candidate is `[42, 80, 100, 125, 160, ...]`, then re-run labs. Alternatively keep 150 and delay captains or ladder carriers by one wave.
6. **Wave 4 teaching.** Before Begin wave 4, name the new threats in the shop (`Oil`, captains, ladders) in one short line. The current `Now available: Oil` is easy to miss.
7. **Credit display.** Floor Survival HUD credits at the write site if any path still prints a raw float.

### Long Siege layout

8. **Tab row.** In `src/app/long.css` and `src/app/polish.css`, keep `.dock.long .tabs` scrollable and add a right-edge fade or chevron. At 1440, try slightly tighter `.tab-of` padding so Units stays visible.
9. **Coach target.** When the Long Siege coach mentions Units or Stockpile, set the category and `scrollIntoView` that tile (`src/game/ui/Long.tsx`).
10. **Stockpile tile.** After the tab fix, confirm the Village rail shows the full Stockpile label, not `ile`.
11. **Ideas sheet.** Change `.ideas-sheet` from `inset: var(--gap)` to a bottom inset that clears `.dock.long`. Let `.branches` scroll. Recheck Knights and Lofts.

### Review, pause, and replay

12. **Pause vs result.** When `phase === 'review'`, close open menus or raise `.review` above `.drop`. Keep `The bell is lost` fully visible at 1024x768.
13. **Replay timestamp.** In `src/game/ui/Run.tsx`, keep `<output className="num now">` clear of `.mark` event icons. Offset `.now` further above the track at 1024x768 (`src/app/globals.css`).
14. **Names.** Run result headers through `humanName` / `namesIn` so `Footman 03` and `Finn Underhill` cannot disagree (`src/game/ui/Review.tsx`, `src/game/names.ts`).
15. **Capture tag.** In `src/game/view/stage.tsx`, skip `Taking the bell N%` once the recording has a result.
16. **Collapse film.** Keep the `first.broke` guard, and confirm capture-only losses do not set `broke`. If they do, tighten `firsts()` in `src/game/story.ts`.
17. **Events empty state.** If Castle returns no rows, switch to All or Raiders, or change `Nothing here.` to `No castle events. Try Raiders or All.`

### Onboarding and Field guide

18. **How to play.** Make the dialog body scroll, keep Keyboard reachable at 1024x768, and fill empty key chips.
19. **Timber Yard briefing.** Allow `.yard` to scroll; keep Stars inside the panel; keep Skip clear of the coach.
20. **Zombie bear demo.** Retune `zombear` cameras in `src/game/guide/demos.ts` so See it work shows the bear climbing, not an empty wall.
21. **Troll demo.** Retune `troll` cameras so the body and club stay in frame.
22. **Challenge stars.** Raise unearned star contrast on the Challenges list.

### Gallery and 3D

23. **Query routing.** Accept `?gallery=zombear` as `scene=zombear` in `src/app/page.tsx` or `src/game/view/gallery.tsx`. Document the canonical URL in `README.md`.
24. **Dornak camera.** Edit `VIEWS.dornak` in `src/game/view/gallery.tsx` so the head is centered.
25. **Golem camera.** Edit `VIEWS.golem` so bushes no longer cover the feet.
26. **Moat material.** Draw gallery moats with the campaign water material.
27. **Shield marks.** Confirm people-gallery X marks; replace placeholders.
28. **Gore framing.** Recenter gore, wounds, and torn cameras; keep wounded poses readable.

### Campaign and HUD copy

29. **Load plate.** Do not show Millford briefing over an unpainted yard.
30. **Arrival times.** Render `0 s` as `At start` in `src/game/ui/Build.tsx`.
31. **Title subtitle.** Raise contrast on the courses-laid line.
32. **Simulator rain help.** Keep the last Rules help line inside the panel.
33. **Toolbar labels.** Stop truncating `Arch` to `Ar` on packed docks.

### Follow-up play still needed

These are coverage holes, not confirmed bugs:

- Play Burning Fields and Greywater Ford in the browser.
- Verify the Hearth Abbey supply choice as its own beat.
- Play Survival Easy and Hard past the start screens.
- Play Long Siege through several waves, including a fifth-wave surge.
- Recapture gallery scenes with canonical `scene=` URLs after camera fixes.
- Confirm a production build hides the Next.js badge and Compare treatments.

---

## Appendix: method

- Browser play at 1440x900 and 1024x768, with screenshots saved during the session.
- Survival labs for mixed Easy/Normal/Hard and timber/stone Normal.
- `tests/campaign.test.ts`: 34 passed.
- `tests/early.test.ts` and `tests/late.test.ts`: 13 passed.
- Source checks for gore default, wave budgets, gallery views, Settings, Long Siege tabs, Ideas sheet, review copy, and replay timestamp.

No game code was changed for this report. Only this document and the key screenshots were added.
