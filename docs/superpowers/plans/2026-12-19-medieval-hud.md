# Medieval HUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the build and siege HUD as a medieval command table: picture tiles with real prices, group medallions, parchment cards for the brief, the selected piece and new raiders. See [[2026-12-19-medieval-hud-design]].

**Architecture:** The theme lives in one new stylesheet, `src/app/hud.css`, imported last, so it can be removed in one line. Piece pictures are drawn at runtime by the game's own `Painter`, rendered once per tool into an offscreen canvas and cached. Codex woodcut art goes in `public/ui/`. Components change as little as possible: a class name, an `<img>`, one extra line.

**Tech Stack:** Next 16, React 19, three 0.187, zustand, CSS. Tests run on `node --test`.

**Run tests:** `node --experimental-strip-types --no-warnings --test tests/<file>.test.ts`. The full suite is `npm test` (about 10 minutes, run it in the background).

---

### Task 1: Theme tokens and the parchment card

**Files:**
- Create: `src/app/hud.css`
- Modify: `src/app/layout.tsx` (one import after `./campaign.css`)

- [ ] **Step 1:** Write `hud.css`:

```css
/* Medieval HUD: slate panels with bronze edges, parchment cards. Remove the import in layout.tsx to undo. */
:root {
  --color-pitch: #191e22; --color-pitch2: #262d32; --color-line: #4b4a40;
  --color-chalk: #f0e6d2; --color-ochre: #e6be67;
  --brass: #8b6d43; --rule: #5d482b;
  --parchment: #e2d3b3; --parchment-edge: #bca67f; --ink: #2d2218; --ink-soft: #6b4f2e;
}
.vellum {
  background: var(--parchment) url('/ui/parchment.webp') center / 320px; color: var(--ink);
  border: 1.5px solid var(--brass);
  box-shadow: inset 0 0 0 1px #fff3, 0 6px 18px #0007;
}
.vellum h2, .vellum h3, .vellum b { color: var(--ink); }
.vellum .dim, .vellum small, .vellum h3 { color: var(--ink-soft); }
.vellum .btn, .vellum .seg { background: var(--color-pitch2); color: var(--color-chalk); }
.vellum hr { border-color: var(--parchment-edge); }
```

- [ ] **Step 2:** Import it in `layout.tsx` after `./campaign.css`.
- [ ] **Step 3:** Open the build screen in the browser and check that panels show the slate and bronze colours and that the console has no errors.
- [ ] **Step 4:** Commit: `HUD: slate and bronze tokens, parchment card class`.

### Task 2: Build bar tiles, prices and medallions

**Files:**
- Create: `src/game/view/thumbs.ts`
- Modify: `src/game/ui/Build.tsx` (`Tile`, `Dock`)
- Modify: `src/app/hud.css`
- Test: `tests/hud.test.ts`

- [ ] **Step 1: Failing test.** `listPrice(t)` is the price of placing tool `t` alone on an empty, flat yard, with its automatic ties included. It is worked out by `place()` from `editing.ts` and the same ghost the editor makes, so it matches what placing charges. For every build in `BUILDS`, `listPrice(t) >= buildCost(t)`, and the timber wall's price is above the "25" its tile shows today.
- [ ] **Step 2:** Run it and see it fail, because `listPrice` doesn't exist yet.
- [ ] **Step 3:** Write `listPrice` in `Build.tsx` next to `toolCost`, memoised per tool. Use the editor's own ghost maker for a point at the origin.
- [ ] **Step 4:** Run the test and see it pass.
- [ ] **Step 5: Thumbnails.** `thumbs.ts` exports `thumb(t: Tool): string | null`. On the first call it makes one `THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true })` at 112×112 and one `Painter`. Per tool it does the following:
  - builds the one-tool blueprint used by `listPrice`;
  - calls `painter.paint()` with `stillThings(bp, s)` and `makeTies(bp, [])`;
  - frames a three-quarter camera on the bounding box;
  - renders, and caches `canvas.toDataURL('image/webp')`.

  It returns null for people, and when WebGL is missing or anything throws.
- [ ] **Step 6:** In `Tile`, show `<img src={thumb(t)}>` when it is not null, and the woodcut `Icon` otherwise. The `<i>` price tag becomes a ribbon showing `listPrice(t)`, with the "+" dropped. The `aria-label` and `title` keep the full sentence.
- [ ] **Step 7: Medallions.** Above the rail, add one round button per group, holding the group's existing `icon`. A click scrolls that group into view in the rail. The group `h3` stays.
- [ ] **Step 8:** Style the tiles (56 px square, bronze edge, cream ribbon) and the medallions (34 px circles, gold ring when that group is in view) in `hud.css`. On a coarse pointer, tiles are never smaller than `--tap`.
- [ ] **Step 9:** Check in the browser: the tiles show pictures and the prices are right. Place a timber wall and check that the credits go down by exactly its ribbon price.
- [ ] **Step 10:** Commit: `HUD: picture tiles with real prices, group medallions`.

### Task 3: Piece card

**Files:** Modify `src/game/ui/Build.tsx` (`Inspector`) and `src/app/hud.css`.

- [ ] **Step 1:** Add the `vellum` class to the `inspect` aside. In the header, use `thumb(kind)` when it is not null and the `Icon` otherwise.
- [ ] **Step 2:** Add one line of figures under the description: cost and weight (`weight()` from `guide/entries.ts`). Every existing control stays.
- [ ] **Step 3:** In the browser, select a post, a stone and a defender. Check that every button still works.
- [ ] **Step 4:** Commit: `HUD: parchment piece card`.

### Task 4: Brief and raid cards

**Files:** Modify `src/game/ui/Build.tsx` (`Yard`, `Coming`), `src/game/ui/Guide.tsx` (`News`) and `src/app/hud.css`.

- [ ] **Step 1:** Add `vellum` to the `yard` panel.
- [ ] **Step 2:** In `Coming`, a raider line shows `<img src="/ui/raiders/<type>.webp">` (20 px, round) when the type has a portrait, and the `Icon` otherwise. The list of portraits is `PORTRAITS` in `src/game/portraits.ts`, so the test can check the files exist.
- [ ] **Step 3:** In `News`, a `raid:` notice no longer closes after 7 seconds; other notices keep the timer. It gets the `vellum` class and a 56 px portrait, and sits at the top right.
- [ ] **Step 4:** Add to the test: every entry in `PORTRAITS` has a file in `public/ui/raiders/`.
- [ ] **Step 5:** Check a siege in the browser: a new raider's card stays until it is closed.
- [ ] **Step 6:** Commit: `HUD: parchment brief, raid card that stays`.

### Task 5: Codex art

- [ ] **Step 1:** Make one sample, the orc archer portrait. Use the woodcut style of `public/woodcuts/icons.webp` (thick black outline, ochre, cream, red, plain background, head and shoulders, no text):
  `node ~/SecondBrain/tools/image-gen/gen.js --prompt "<prompt>" --out <scratchpad>/orcbow.png --json --skip fal --size 1024x1024`
- [ ] **Step 2:** Show it to Justin and wait for an OK before making the rest.
- [ ] **Step 3:** Make the other 12 portraits, the parchment texture (tileable, no text) and the bronze corner. Resize them with `sharp` to webp (portraits 160 px, parchment 512 px) into `public/ui/` and `public/ui/raiders/`.
- [ ] **Step 4:** Commit: `HUD: woodcut raider portraits and parchment`.

### Task 6: Phone check, tests, screenshots

- [ ] **Step 1:** Check the build screen and a siege at the phone size (`resize_window` mobile) and at desktop size, and look for overlap and clipped text.
- [ ] **Step 2:** `npx tsc --noEmit -p .` and `npm test` (in the background) both pass.
- [ ] **Step 3:** Take before and after screenshots for Justin. Commit any fixes.
