# Touch controls

How the game is played with fingers, which games the controls follow, and where the code is. Written after trying the game with touch emulation at 844 x 390, 667 x 375 and 1024 x 768.

## What was wrong before
- The dock and top bar took about 40% of the height of a phone. The settings of a piece covered most of what was left.
- One finger turned the view, so moving across a yard needed two. There was no way to turn or tilt with two.
- Rows could not be drawn, except for platforms. The finger hid the piece it was placing.
- Soldiers could be added to a squad only with Shift, or with a box drawn by a mouse. With a squad selected there was no way to look at an enemy.
- The squad list, formations, army orders and the soldier's card covered each other.
- The trap designer's drawing was about 130 px high. Menu signs and map buttons were about 30 px high.
- Several hints said click, double-click or Shift-click.

## What other games do
Only conventions were taken from these games. "Inferred" marks our own conclusion.

| Question | What the source says | What we do |
|---|---|---|
| Moving the view | One finger slides, two pinch and twist in [Total War: EMPIRE](https://feralinteractive.com/en/games/empiremobile/android-ios/building-an-empire). One finger scrolls in [Civilization VI](https://digitaltrends.com/mobile/civilization-vi-app-attack). | The same. Tilt with two fingers together is inferred. |
| Drag: camera or piece? | In [Mindustry](https://raw.githubusercontent.com/Anuken/Mindustry/master/core/src/mindustry/input/MobileInput.java) a drag that starts on a planned block moves it, and any other drag moves the view. | Grips move the piece, the ground moves the view. |
| Placing | Mindustry: tap for a plan, adjust it, then a tick or a cross. | A waiting piece, then Place or Put it away. |
| Rows | Mindustry: hold, then drag. | Hold and drag, or the dashed grip. The grip is inferred, because a hold is hard to discover. |
| Small steps | Nothing found in a released game. | Arrow buttons under the left thumb (inferred). |
| Choosing soldiers | EMPIRE: cards along the bottom, and more taps add more. [War Legends](https://www.pocketgamer.com/war-legends/hands-on/): one button for each type, and hold then drag for a box. A [review of ROME](https://www.pocketgamer.com/rome-total-war/review/) found its box nearly useless. | One card for each kind, and All. The box is a second way, never the only one. |
| Orders | EMPIRE: tap the ground or a target. | The same. Attack-move, Hold, Stop and Formation are buttons. |
| Time to think | [ROME](https://www.feralinteractive.com/en/games/rometw/android-ios/imperium-update/) and EMPIRE slow down while positioning. [Bad North](https://www.gamezebo.com/reviews/bad-north-jotunn-edition-mobile-review-the-strategy-roguelite-finds-a-comfortable-home-on-the-touchscreen/) slows down when a unit is selected. | The picture runs at a quarter speed while an order is being aimed. The simulation and its results do not change. |
| Corners | [Clash of Clans](https://supercell.com/en/games/clashofclans/blog/news/weve-revamped-the-clash-of-clans-user-interface/) has Battle at the lower left and Build at the lower right. | Start siege left, Build right. |
| Information | [Civilization VI](https://digitaltrends.com/mobile/civilization-vi-app-attack): press and hold. | Hold on anybody in a siege. |
| Size | [Apple](https://developer.apple.com/design/human-interface-guidelines/game-controls.md): 44 pt for controls used often. [Android](https://support.google.com/accessibility/android/answer/7101858): 48 dp. [Epic](https://dev.epicgames.com/documentation/en-us/fortnite/designing-for-mobile-in-fortnite): five or six controls at once. | 44 px at least, 48 to 52 px near the thumbs. We show more than six controls while a piece is in hand. |

## The controls
| Fingers | Building | Siege |
|---|---|---|
| Tap | Set the waiting piece here, or select | Select, send the squad, or attack |
| Drag | Slide the view | Slide the view |
| Drag a grip | Move the piece, or draw a row | |
| Hold, then drag | Draw a row, carry a selected piece, or draw a box | Draw a box |
| Hold | | Look at who is there |
| Two fingers | Slide, zoom, turn, tilt | The same |

While somebody is being looked at, a tap puts that card away and the squad is still selected. The next tap is an order again. While the ground is shaped, a finger that lands on a rock moves it, and any other drag slides the view.

A second finger stops what the first one was doing. The View menu has buttons for turning, tilting and zooming, so no gesture is the only way.

The trap designer uses the same two-finger gestures. Its parts fold away once one is chosen, and **Parts** brings them back.

## Where it is
- `src/game/view/touch.ts`: what fingers mean, as plain numbers. Tested by `tests/touch.test.ts`.
- `src/game/view/editor.tsx`: gestures in the yard. They look at the kind of pointer, so a laptop with a touch screen has both.
- `src/game/ui/Touch.tsx` and `src/game/ui/hud.ts`: grips, thumb buttons, cards, squad orders, and what is open.
- `src/game/ui/Tune.tsx`: handles on the selected piece, to resize, turn and tilt it. Held Ctrl or Cmd shows them, and a button on the card of the piece does for fingers. The rules are in `src/game/fineTune.ts`, tested by `tests/fine-tune.test.ts`.
- `src/app/touch.css`: the phone layout. It depends on `data-phone`, which is set for a coarse pointer on a small screen (`phone()` in `src/game/ui/bits.tsx`). Tablets keep the desktop layout with larger buttons.

## To try on a real phone
Emulation cannot show these:
- whether the hold time (380 ms) and tap tolerance (10 px) feel right,
- whether twist and tilt are told apart from a pinch,
- thumb reach, and buttons near a notch or the home bar,
- swipes from the edge of the screen that belong to the browser,
- frame rate, heat and battery use in a large siege.
