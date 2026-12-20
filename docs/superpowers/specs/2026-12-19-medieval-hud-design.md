# Medieval HUD: design

Date: 2026-12-19. Branch: `feature/medieval-hud`.

## Goal

Make the build and siege screens look and read like a medieval command table, borrowing general layout ideas from medieval building-game HUD mockups: picture tiles with cost tags, round category medallions, parchment cards, an alert card for each wave, and a card for the selected piece.

Picked by Justin: all four parts (build bar, theme, piece card, raid and brief cards). Art: the mix. Piece tiles are rendered from the game's own 3D pieces. Codex paints frames, parchment and raider portraits in the game's existing woodcut style.

## Not in scope

- No name, artwork, icons or screen layout copied from any existing game. The mockups were only a reference for general ideas.
- No gameplay changes.
- No new font. Grenze (headings) and Alegreya Sans (text) stay.
- No feature is lost (feature-parity rule). Every button, key, tooltip and panel that works today still works.

## Ground rules from the earlier audit

See [[ui-playbook-notes]] (branch `feature/ui-playbook`). Three of its pain points shape this design:

1. **The build screen already covers about half the yard.** Frames stay thin (1.5 px border, small corner rivets), and no panel gets bigger than it is today.
2. **Prices don't match.** A tile's cost tag shows the real price, automatic ties included, instead of "25+".
3. **Messages vanish on a timer.** The new raider card stays until it is dismissed or the next one replaces it.

## 1. Theme (every screen)

- Panels: slate background, a 1.5 px bronze border with a light inner edge and a soft shadow. Four small rivets sit in the corners, drawn with CSS.
- Parchment cards (brief, piece card, raid card, field guide): a cream paper texture with dark ink text. The field guide is already light paper, so the whole game ends up with one look.
- Tokens: the heraldry palette is kept and tuned. The panel background goes towards slate, the brass towards bronze, and a parchment colour and an ink colour are added. All of these live in `globals.css` and `heraldry.css`.
- Buttons: the gold buttons keep their shape and gain a bronze gradient.

## 2. Build bar (dock)

- Each piece is a tile about 56 px square, showing a picture of the piece and a cost ribbon along its bottom edge.
- The pictures are rendered at runtime from the game's own piece models. One offscreen renderer makes them once per kind and caches them. If the renderer fails, the tile falls back to the woodcut icon used today.
- The four groups (Structure, Bracing, Access, Defenses) become round bronze medallions holding their existing woodcut icons, so they need no new art.
- Number keys still work. The order of the key numbers is not changed in this work.
- Phones: tiles shrink to 44 px, never below the tap size.

## 3. Piece card (Select tool)

The existing "Selected" panel (`inspect` in Build.tsx) becomes a parchment card: the piece picture, its name, cost, weight, ties, and what rests on it, with Remove and Fasten as buttons. It shows the same information as today, laid out as a card. Defenders get the same card with their condition plate.

## 4. Brief and raid cards

- **Brief:** the left briefing panel becomes a parchment objectives card. It keeps the same text and wave list. Each wave line gets a small raider portrait.
- **Raid card:** when a new kind of raider arrives, a card appears at the top right with its portrait, name and one-line description (from `story.ts`). It stays until dismissed or replaced. This replaces the 7-second notice.

## Art from Codex

Made with the local image tool (`gen.js --skip fal`, so it costs nothing), in the game's woodcut style: thick black outline, ochre, cream and red, matching `public/woodcuts/icons.webp`.

| Image | Count |
| --- | --- |
| Raider portraits (warg, zombie, orc, orc archer, troll, footman, axeman, shield bearer, ladder carrier, bowman, captain, crew, torchbearer) | 13 |
| Parchment texture, tileable | 1 |
| Bronze corner ornament | 1 |

One style sample is made first and shown to Justin before the rest. Files go to `public/ui/` as webp.

## Testing

- Existing tests pass, including the UI tests.
- One new test: every raider type has a portrait file, and the cost on each tile matches what placing the piece charges.
- Browser checks at desktop and phone sizes for the build screen, a siege, the field guide and the campaign. Screenshots before and after.

## Order of work

1. Theme tokens and panel frame
2. Build bar tiles and medallions
3. Piece card
4. Brief and raid cards
5. Codex art: one sample, then the rest
6. Phone check and tests
