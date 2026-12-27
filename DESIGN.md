# The Last Bell: full game design

Source plan: castle building + siege, local failure, honest replay. This file is the contract for everyone building it.
Owner's priorities: **bigger collapses, clever puzzles, tense defending**. No community features and no campaign in this round.

## Non-negotiables
1. **Local failure.** Every piece, engine, ladder and unit is its own physical thing. No shared health bars, no scripted wall collapse.
2. **Explainable.** Every loss leaves events a player can follow. Observed facts and inferred causes are separate fields.
3. **Smart people.** Nobody stands around in the open waiting to be hit. See "Raider thinking".
4. **Deterministic for the same inputs.** Use `sim.rand(a, b)` / `hash`. Never `Math.random` or `Date` in `src/sim`.
5. **Fast.** Budget per 60 Hz tick: 6 ms average on an M-series Mac with 400 pieces, 40 units, 4 engines.
6. No blood unless the player turns on "Blood and gore" in Settings (off at first). It only changes the drawing. People are "down" or "out of it". They slump, then are carried off (fade) after 5 s.
7. `src/sim` has no React and no DOM and runs in Node with `--experimental-strip-types` (no enums, no parameter properties, explicit `.ts` imports).

## World
Metres, y up. Raiders come from +z towards the bell at -z. `timeOf(tick) = (tick - SETTLE) / 60`.
Frames are sampled every 3 ticks as quantised Int16 (`tune.ts`: STRIDE, QP, QQ, QS). Channels per body:
`px py pz qx qy qz qw load aux hp`
- `load` 0..1: relative load for pieces; capture progress for raiders.
- `aux`: wood pieces and engines on fire: 0..1 fire. Units: `anim code + progress(0..0.99)` (ANIM in tune.ts). Engines: arm phase 0..1 (0 rest, 1 fully wound) + 2 when burning. Traps: 0 armed, 1 sprung. Gate/bridge: 0 closed/down .. 1 open/up, + 2 when burning.
- `hp` 1..0: how much strength is left (pieces: 1 - wear).
Arrows are not bodies. They are `Shot`s with an analytic path: `p = from + vel t + acc t²/2` until `end`, then stuck for 4 s.

## Pieces (`SPEC` in model.ts)
post, beam, brace (tilted log), plank (deck), roof (wet hides or slate, whole metres), stone, block (big stone), wedge (arch stone, placed 7 at a time by the Arch tool), gate, bridge (drawbridge), steps (short stairs, 0.8 to 1.6 m), stairs (2 to 2.8 m), ballista, mangonel, volley (ten crossbows on a cart), rocks (a pile to tip over walls), and traps: caltrops, pit, snare, oil, logroll, and sand (a sand bed, which is no trap to anybody).
Fastenings: rope, iron (wood to wood, wood to ground), mortar (stone to stone, stone to ground; stiff, brittle).
Stairs stand on the ground with the high end against a wall or deck. Both sides walk up them, so a flight outside the wall helps the raiders.
Roof (`roof`): `span` is metres along the ridge and across it, 1 to 4 by 1 to 3, 2 x 2 when left out, and `slate` its covering, at twice the price and weight. The tool puts it on four posts cut to reach the ground under each (`canopy` in `fortifications.ts`), or on the posts and beams it is aimed at. Nobody stands on it, and the walk grid goes on under it. It breaks (`cave` in `sim.ts`) at a blow of `ROOF_HOLDS`, twice as much under slate as under hides (the owner asked for this): a tipped rock is about half of what hides hold, a mangonel's stone (60 kg) breaks hides from any range and slate only from about 18 m on, and a catapult's goes through either. Wet hides catch fire about one time in seven (`HIDES`), slate never. Whoever flies takes no aim at people under one (`sheltered` in `air.ts`).
Hoarding (`gallery` in `fortifications.ts`): a floor across the top of a wall that hangs out over the front, boards 1 m high, posts and a roof. Too thin a wall gets posts behind it as well. Guards heave rocks over the boards. It is drawn as bare timber with a painted skin over it (`roofSkins.ts`, maps in `public/roofs`), hides ragged along the eaves and slates in steps; until the maps have loaded the plain modelled covering stands in.

Cut stone has one surface at every size (`view/cutStone.ts`, maps in `public/stone`, made from the owner's sheet by `scripts/make-stone.py`). It is laid on in metres, not by the UVs of a model, and each block takes another piece of it. The rounding of the edges is in metres too (`aOff`), so a lintel is not a pulled brick. Moss, lichen and water stains grow only on ready-made castles; what the player builds is new. `?gallery&scene=masonry` shows many sizes side by side.
Timber works the same way (`view/timberSkin.ts`, maps in `public/surfaces`, made from the owner's sheets by `scripts/make-surfaces.py`): logs, decks, shields, stairs and ladders are modelled there, with nails, lashings and rounding in metres (`aOff`), and each log and each board takes its own piece of the picture. `?gallery&scene=timber` shows them. The ground outside the campaign places takes grass, trodden earth, mud and gravel from the same script (`soil` in `field.ts`), by the colour the map gives it; sand, snow and ice keep the older field sheet (`uSoil`). Cliffs wear the maps of cut stone in larger beds. Both are laid in two layouts that run into each other, so that no repeat shows from above.
Broken stone (`shards.ts`): a stone that breaks is cut by flat cracks, the first one through the place it was struck. A shard is the size of the whole stone and those cracks (`Shard`), and physics (a convex hull), picture (`view/shardArt.ts`) and save all work the same shape out of it. How far the blow goes beyond what the stone holds says how many pieces, 2 to 6 (`piecesFor`). A knock it survives takes a corner off, for the eye only (`knock`, event `chip`). A stone ground to nothing leaves a low heap (`crumbs` on the event, `view/crumbs.ts`) that is only drawn and blocks nobody. Balls, spiked stones and stones on a rope still break in two along their length. Sound and shake go by the size of what broke (`heft` in `sound.ts`).
Timber works the same way (`view/timberSkin.ts`, maps in `public/surfaces`, made from the owner's sheets by `scripts/make-surfaces.py`): logs, decks, shields, stairs and ladders are modelled there, with nails, lashings and rounding in metres (`aOff`), and each log and each board takes its own piece of the picture. `?gallery&scene=timber` shows them. The ground outside the campaign places takes grass, trodden earth, mud and gravel from the same script (`soil` in `field.ts`), by the colour the map gives it; sand, snow and ice keep the older field sheet (`uSoil`). Cliffs wear the maps of cut stone in larger beds. So does every built-in stone made with the modelling kit (steps, the floor round the bell, courts, wells): each call to `Kit.raw` with stone gets a number (`OWN`) that picks its own piece of the slab. `slab` in `Put` chooses marble, black marble, cream or green stone instead: green round every bell, both marbles round the bell of Kingsbell, cream on the treads of steps, whose sides stay hewn. Both are laid in two layouts that run into each other, so that no repeat shows from above.
Platform (`storey` in `storeys.ts`, dragged out by `platform` in `editing.ts`): a floor on posts, in wood or in stone under slate, made of the ordinary parts, so that it breaks, burns and costs like them. Another one can be dragged out on top of it, up to `HIGHEST`; its posts line up with those below. Stairs go outside where there is room, else beside the wall, else up through a hole in the floor, wherever they leave the most room to walk. The walk map has up to `LEVELS` levels over each other. Stairs that start on a floor come down with it. The Floors buttons (`floors.ts`) hide the upper floors, and what is hidden cannot be pointed at.
Finding people under a roof (the owner asked for this): a press goes to the person or engine under it first and then to the roof, orders and new pieces go to the floor under it, Remove always takes the roof itself (`Roofs` in `pick.ts`). It is drawn see-through while it hides somebody and while people are selected (`unveil` in `painter.ts`), never in films.
Sand bed (`sand.ts`): lies under a hanging weight so that a stone lands whole and can be used again. The sand pushes back with the square of the speed plus the depth (granular drag), as an impulse before each step, so the stop is spread over the way the stone sinks. A stock stone is safe from about 6 m flat and 3 m tilted. Six landings, a very hard one counts twice, then the bed is thin until it is topped up. Nobody is hurt or slowed by it, and it hides nothing: raiders and their commanders take no notice. People are soft too: a stone that falls on somebody is not cracked by them (`FLESH` in sim.ts), only a golem is hard enough.
Traps must be on open ground. Engines and rocks may sit on decks or stone.

## Defenders (`bp.units`, placed before the run, or ordered at a barracks in the Long Siege; they act alone until you send them somewhere)
| Unit | Cost | Job |
|---|---|---|
| archer | 7 | 24 m range, better from height. Prefers the focus target, then threats: climbers, axemen, engine crews, captains. Needs line of sight. Allows for a moving target's pace, but only guesses it (`judged` in `shots.ts`), and shoots wider at a rider the faster the horse goes (`evade` in `saddle.ts`). Fire arrows when ordered or when the target is a wooden engine and the risk to own timber is low. One shot every 2.9 s |
| crossbow | 18 | 24 m range. The bolt goes through shields and hits three times as hard as an arrow (3; a trap's crossbow and any bolt on a golem count 2). He is the only one who can aim at a captain. Behind a shield as tall as his chest that stands by itself (`sim/shields.ts` `PAVISE`), he stands up to shoot and kneels to wind the string back: 8.4 s from bolt to bolt (`sim/spanning.ts`), and called away he goes on where he stopped. The shield stops nearly every arrow from straight ahead, few from the side and no blades, and is on his back while he walks |
| guard | 9 | Holds a spot near where they were placed. Intercepts anyone inside, shoves ladders off walls, tips rocks from a `rocks` pile onto enemies below, sallies out on order |
| mason | 8 | Re-ties released fastenings, props worn wood, puts out fires, never walks into obvious danger |
**Cover** (`cover.ts`). No roll decides whether cover works. While an enemy bow is near, archers, crossbowmen and guards who hold a post look for a spot up to 0.95 m from it where solid pieces hide the most of them from the three nearest bows, standing or crouched. Archers and crossbowmen step or stand up from there to shoot and go back; raider bowmen do the same. The arrows meet the pieces as they are, so height, width, gaps, place and the angle of the shot all tell, for any material and any cut, in every mode. Whoever shoots at somebody in cover aims at the middle of what shows, or at where they last showed. A crouched head reaches 1.12 m. About half a metre of floor is needed behind the cover. How much of a shot is spent in the open (`OUT`, `IN`) sets how strong all cover is.

Home engines need one unit within 2.5 m to work (guards and masons will crew them, archers do not). Engines have recoil that loads what they stand on.

## Commands (recorded with the run)
`target` (enemy engine or unit id, or null) · `stance` hold | back (fall back to the bell) · `sally` on/off (guards run out and wreck the focus target or nearest engine, then return) · `fire` on/off (fire arrows) · `gate` open/close one or all · `move` sends soldiers to a spot, which becomes their new post (Long Siege and Survival only), and with `form` they take up a formation there and with `fight` they take on whoever they meet on the way · `attack` sends the named soldiers, and nobody else, at one raider or engine (`src/sim/chase.ts`): it goes before `target`, archers walk until they have it in their sights, a crew aims its engine at it, and everyone returns to their post afterwards · `stay` makes a soldier's post where they stand, and with `hold` they never leave it to chase · `train`, `untrain` and `flag` run a barracks.

**With the mouse** a battle works as in other real-time strategy games (the owner asked for this). Left click selects and a left drag draws a box. Right click orders: a move on ground, a wall or a deck, an attack on a raider or an engine, the flag for a barracks. A right drag lays out the front of several soldiers, and moves the camera when nobody is selected. The middle button, or Alt and a left drag, turns the view. T, G and V are attack-move, stop and hold position while soldiers are selected (`squad` in `keys.ts`). With Shift a right click is one more order for later (`then` on the command): `line.ts` keeps the orders of people who were told together, lets them all go on once nearly all are done, and tells the screen with a `queue` event, which draws the route. Any order without Shift ends the line. The map in the corner (`ui/Minimap.tsx`) looks where it is clicked and takes the same orders. Moving the view with the mouse at the edge of the window is a setting, off at first, because the game often runs in a window. Ctrl and a number makes a group and the number alone selects it, so the army orders on 1 to 5 go with Shift. A mixed selection only spends a demolitionist's barrel on an engine or something in `WORTH`. A finger or a pen has one button: with soldiers selected a tap orders. Where nobody can be sent anywhere, a left drag turns the view as before.

**Formations** (`src/sim/formations.ts`). Wall (two ranks shoulder to shoulder), line, column, wedge, square and loose. `form` holds the shape, the way it faces and how many stand side by side; the point sent is the middle of the front. Pikes and shields take the front, bows and masons the back. Everyone gets a place of their own that can be walked to straight from the middle, so on narrow ground the ranks get shorter and deeper. Whoever is ahead walks slower, and a gap closes 1.5 s after somebody falls. In a wall or a square nobody runs out after the enemy, and pikes keep to the front. A `move` without `form` ends it.
**Groups** (`src/game/bands.ts`) are numbered 1 to 9, kept in the browser for each siege, and are not part of the run: only the orders are.

## Raiders
| Type | hp | Notes |
|---|---|---|
| footman | 3 | Fast, shoves, captures |
| axeman | 3 | Chops posts, beams, planks, gates, bridges. About 6 s per fresh post |
| shield | 5 | Blocks arrows from the front and for those behind. Slower |
| ladder | 3 | Carries a ladder (pairs up when possible), sets it on a wall up to 4.2 m, or across a moat up to 3.2 m wide |
| bowman | 2 | Shoots defenders from behind cover |
| captain | 4 | Steadies nerves within 6 m, picks the breach point |
| crew | 2 | Works engines, pushes rams and towers, joins the attack when their engine is wrecked |

### Tiring (`wind.ts`, the owner asked for this)

Raiders have morale to break. The castle's people have nowhere to run, so they have none: hurts and scares never slow them, only fire close by does. Pressure wears them out instead. Only `side: 'home'` tires, and only the types in `LASTS` (seconds from full to empty with one raider close: pikeman 30, guard 20, knight 15). Shooters, villagers, animals and the horn's riders do not.

- Raiders within 3.4 m drain it, two or three at once faster, whether anyone strikes or not. A wall, a shut gate or 2 m of height between them does not count. A charge caught on a pike takes 4% more.
- Away from raiders it takes 33 s from empty to full, standing or walking. Nobody rests with one within 7 m in sight, except in the back ranks of a formation, at a quarter of the speed; there only a raider within 2.2 m tires them.
- Under half they are winded (blows 10% slower, 5% fewer hits), under a quarter spent (40% slower, 30% fewer hits, easier to hit, and a pike stops no charge).
- Meant to feel like: a pike wall two deep in a 6.8 m gap falls to a footman every 1.5 s in two or three minutes, and one three deep holds. Men changing places with those behind was tried and lost walls sooner.
- `out.winds` records it in tenths for the ring at the feet, the bar on a group's button and the reading in the panel. In the Long Siege they tire at half the speed, since a few guards hold the bell for a long time there. A saved Long Siege keeps it; Survival starts every wave rested. In the twenty challenges nobody tires (`Scenario.tiring`), because each has an answer tuned to the man. The simulator dial `tiring` scales it, 0 is off.

### Raider thinking (the owner asked for this explicitly)
A raider with no way in must do something sensible, never idle at the foot of a wall in a fire lane.
1. If a route exists, go. Weigh danger as well as distance.
2. If not: those who can make a way do it. Axemen choose the wooden piece that opens the cheapest route (chop time + walking + danger). Ladder carriers choose a wall they can top with somewhere to get down behind. Rams go for gates, then wood.
3. Everyone else **musters**: close enough to exploit the breach (3 to 8 m from the planned breach), but out of the lanes their own engines are about to hit, out of archer sight where possible (behind rocks, towers, shields, rubble), spread out, and never under a leaning wall. They rush when the way opens.
4. They know their own engines: each loaded engine publishes its lane and target. They keep 2.5 m clear and step aside for incoming stones.
5. Sprung traps are remembered by everyone and avoided. Fire is avoided.
6. Nerve: losses, fire and near misses drain it. Captains restore it. Broken raiders run for the exit.
7. Nobody walks through walls, teleports or gets permanently stuck.
8. A ladder costs more the longer its queue. Those waiting look round once a second and change to a clearly shorter one. Another way in being open does not stop a ladder from going up, see 15.
9. One raider holds the bell. While someone does, the others fight whoever is near and take over if the holder falls.
10. A troll is 3.5 m tall and knows it (`nav.giants`, the third body size): a low doorway is shut to him until he has smashed it. The same goes for a siege giant. It throws stone, takes up any loose timber of 1.3 to 5 m as a club (`clubs.ts`), sweeps it through two or more people at once and brings it down on one, and beats on walls with its fists when there is neither. A club can snap on contact. The swing speed, timber mass and grip determine how hard the target loads it. A thick shaft resists bending, while damage from past blows weakens it. The two torn pieces fall loose. Wherever either of them goes over, dead or only knocked down, it lands on whoever stands there (`felled.ts`): those under it are crushed and thrown aside, those next to it are jostled so that a pike has to be set anew, and its own side takes a tumble. The physics decides which way it falls.
11. Walls behind walls: with no whole way in, a ladder that ends nearer the bell is still climbed, as long as there is room inside (`war.room`). At most two ladders, and never more than half, go up at a wall with another one behind it. The other bearers take theirs over beside a standing ladder (`Ladder.haul`): it is leaned on the wall, drawn up and let down inside, then carried on.
12. Rubble is not a wall (`clearing.ts`). When what shuts the only way in has already come down, people on foot move it aside, topmost piece first, to a spot off the way. Weight decides how (`strength`, `dragged`): up to 50 kg one man carries it off in his arms (an orc 85), up to 190 kg one man drags it (an orc 320), and beyond that it takes as many as it takes, at most six. A great stone is 473 kg: three men or two orcs. With too few hands at it, it stays where it is and they wait for more. If everybody who can get there would not be enough, it counts as wall. The more strength to spare, the faster it goes, from 0.3 to 0.75 m/s. At the limit it comes in heaves. Whoever finds no room in front pushes from behind. What still hangs by its ropes, such as a sprung chute, is hacked loose first. A piece that will not budge is left alone for 15 s. Archers, animals and zombies do not clear, and defenders do not either, since it could open their own barricade.
13. One stone is not a wall either. People get over stone, or anything lying about, up to `SCALE` (0.75 m, one great stone) above the ground, unless it burns or is still falling. Two courses stop them. Trolls, golems, rams and towers cannot, so rubble still holds them up.
14. One hole is not enough (`widening.ts`). A ram that has opened a way in backs off and goes on to what stands within 7 m to either side: a second gate first, then the wall, and what is right beside the hole last, since the ram would stand in front of it. It backs up at an angle to come at each piece square on. The crew lets go when nothing is left there, or when nobody else is fighting. On foot, those who can cut (axemen, orcs, masons, trolls, giants) do the same when at least five people are held up at a hole less than 3.6 m wide for 1.5 s, or when eight are waiting as they open one: at most four at once and two at a piece, standing clear of the stream. `tests/widening.lab.ts` times how long a crowd takes to get through.
15. A breach does not make ladders useless. Bearers go on to a wall that saves at least 2 m of walking round, about 2.8 m clear of the hole and not where a ram or an axe is at work, and rams and axes leave the wall under a standing ladder alone. Whoever raised it goes up it. The others weigh it against the crush: with a ladder standing, each person ahead of them at a crowded gap counts for 0.4 s (`Widening.crush`). A ladder that is pushed off is picked up again. They let go only when no wall is left to put it against. `tests/breach-ladders.lab.ts` times it.
`nav.danger` is a per-cell cost (Float32Array) rebuilt a few times a second by `units.ts`; modules add to it through `sim.hazards`.

### Wyverns and people (`air.ts`, `slam.ts`)
Engines come first. With none it can get at, a wyvern looks at who holds a pike and where it points (`pointed` in pikes.ts).
- Three or more in a row: it flies round, comes down to 0.4 m over about 11 m and goes through them at 9 m/s (`SKIM`, `skim`), like the relief knights (`bowl` in slam.ts throws people for both). Up to eight go down, the first three take 1 harm, and all have to set their pikes again. Then it climbs away and needs 12 s before the next run. `through` weighs sixteen ways in: the most people in a row, no points before the first of them, and not at the faces of pikemen, so it takes a formation along its ranks or from behind. `room` leaves out ways where a cliff or a wall is too close to get down behind. If two set pikes cover the way before it is on them, it pulls up; while they are still swinging them round it comes on. The people round an engine it wants are left out, so a crowd still protects it.
- Fewer, no room, or still resting: it lands beside or behind them, never where two pikes point. After 10 s of finding no such place it goes through even one, and after 20 s through pikes too, and pays for it.
- On the ground, once two set pikes cover it, it gets in a bite or so and is off again.

### Relief knights (`charge` in saddle.ts)
They look for raiders themselves and charge over and over (`CHARGE`). `mem.leg` says what a knight is doing: `charge`, `through` (on past the one he hit, trampling), `clear` (off to where the next run starts, and turning there) or `press` (hemmed in).
- `runUp` picks the next start: 5.5 to 13 m of straight open ground, more people behind the first, not at pikes, over known traps or where another knight is heading. With no such place they close in and fight from the saddle.
- At least 7 s from one blow to the next, 4 s after a run that was stopped. A lance does 3 and breaks two times in five; then it is the sword, which does 2. The `slam` event says which in `lance`, and lance.ts draws from that whether he still has it. While he strikes with the sword the whole lance stands in its rest at the stirrup.
- Hemmed in means nobody could ride out: `gap` wants three sixteenths of the circle side by side clear of people and walls. They fight until there is one.
- A raider within 3 m of the bell comes first: the three nearest knights go for him without a run-up. Nobody gallops there.
The lance, its two halves and the chips are in `public/lance.glb`, built by `scripts/pack-lance.mjs` from a sheet of textures: ash shaft, forged point, guard and butt cap, leather grip. Its measures (hand at the origin, point at 2.66 m) are what lance.ts reckons with. The griffin knights' spear, `longSpear`, comes from the same sheet and file: hand at the origin, point at 2.94 m.
`tests/relief-castle.lab.ts` plays the same hard waves against four castles with one horn.

### Dwarven vanguard (`vanguard.ts`)
Small and heavy, with two axes, two winders of steel cable and a boiler. `mem.step` says what he is doing: `aim`, `bound` (a low flight toward it), `slide` (down on his boots, still hooked on), `fly` (the leap at it), `scale` (hand over hand round its shoulders to the neck), `cling`, `flip` (a kick, and down he falls), `alight`.
- He goes for the big ones only (`HUGE`), within 14 m, in plain sight. The hooks sit in the top of its shoulders. He needs a clear approach as wide as his body, even if the shoulders show above a wall. He checks again as he aims. If no leap from where he stands ends at his mark, he lets the cables pull him low over the ground, skids, and leaps from there, from no farther than `LAST`. All of that is in "Steam cables" below: he cannot get anywhere that legs, weight and a taut cable do not take him. The blow is `WRECK`: 3 harm, and force enough for about half a golem's limb or a whole one of a troll. He goes for the most cracked limb of a golem, arms first.
- For the neck of a troll, a siege giant or a golem (`NECK` in `neck.ts`) he goes three times in five (`GOES`), and always when it is cut already (`mem.neck` of the giant). As soon as he has hold of it (`grabbed`) it carries through the blow it is at and then stops. `latch` hangs him on its back, and from then on everything runs on one clock of rounds (`ROUND`): two blows, then it rears up and may throw him (`off`). `ridden` keeps the giant busy with him and turns it on the spot. When the blows are through, `behead` ends it. A golem's head is a boulder of its own after that (`limb-head-…`).
- On a Dornak with bowmen (`manned`) he goes for them (`boarding.ts`), one vanguard at a time: from beside its flank up to the rail of the platform on the cables (`m.latch` is `deck`), over the rail by his arms (`rail`, `climbs`), and then he fights up there (`deck`, `brawl`) at a place kept in the beast's own measures (`mem.dx`, `dy`, `dz`), which carries him along. The bowmen have knives (`defends`), one may kick him off the rail (`KNIFE.kicks`), and the beast rears on purpose now and then (`wantsOff`, `REARS`). Whoever is knocked over the rail falls and is hurt by it. Without a crew the beast goes home as before. `Dornaks.bears` puts him where the platform is drawn. How he goes over the rail stands in `climbs` and in `climb()` of the model's `clips.py`, and both must match.
- The recording has `grab`, `latch`, `board`, `chop` and `unlatch` (`thrown`, `done` or `clear` in `inferred`). `view/riding.ts` draws the struggle from the same clock: a row of hips, heels and turns for those on two legs, bent arms and back for the golem. He himself is set on the back as it is drawn, last of all (`Mounts.settle`).
- The big one may swat him out of the air (`SWAT`), a third of the time when it looks his way. Two of them take turns, so that they do not land in the same place at once.
- Each dwarf carries 100 steam. The winch spends 6 plus 3 per metre of the planned move when the pull begins. Another move can start at once if he can pay for it. After 1.5 s the boiler recovers 8 points per second. While short he keeps away from the big ones and fights on foot. A demolitionist keeps a reserve for getting clear when he places a barrel. The selection panel uses the last withdrawal at the playhead, so it also works when rewinding.
- An order to a place with no way up is a climb by cable (`sendUp`, `hop`), up to 17 m: to the foot of the wall, up the face of it on the winch (`wall`), and over the edge by his arms (`edge`). Coming home he drops off the edge, and the cable breaks his fall.
- The recording has the `cable` event when he fires, with the one it went into in `other`. `cables.ts` draws both cables from that and from his winders. Poses use the codes in `REEL`; `REELS` holds how long each takes and must stay as long as the clips.
His model is `public/actors/vanguard.glb`, packed by `scripts/pack-clips.mjs`.
`tests/vanguard.lab.ts` measures him against the same money in others.

### Dwarves in a fight on foot (`view/dwarfBlows.ts`)
Their clips were made without anybody in front of them, and the people's blows for somebody as tall as themselves. Both are put right as they are drawn, the battle knows nothing of it.
- `fights` works on the pose the clips give: he looks up at the other one, keeps his axes between them, steps in and strikes at the belly, the hip or the ribs, or at the shield or the blade that stops him. Every blow keeps its own end (`Blow.ends`), also while the next one begins.
- With two enemies in reach `Duel.facing` lies between them, and people turn their trunk back by `Duel.twist`. A dwarf turns his whole body to the one he fights (`stout` in `mounts.ts`), or his axe goes by between the two. His facing and the gap are the mean of the last 12 ticks, so he does not snap over when the fight moves on to another one. The ways he faced are added up from tick to tick, since a mean of directions flips over at half a turn.
- A demolitionist has one axe (`single`). His left hand is a fist before that shoulder while he strikes, and before his beard between blows; his axe waits higher than one of a pair.
- `Duel.short` says how much of a dwarf the other one is, from 0 to 1. Men aim, stoop, look and guard lower by it (`combat.ts`), and zombies grab and bite lower.
- Against a troll, a giant, a golem, a warg or a dog, `bigFoes.ts` says where the skin is that he goes for: the leg on the side of the axe just above the knee, the belly if the foe stands low enough or both axes come, or a beast's head, neck or shoulder. It takes the joints the foe is drawn with, so dwarfs are drawn after everybody else. The part is chosen once, as the blow begins. He looks up or down at its eyes.
- What strikes him comes down to him: a troll bends and lowers his club (`clubSweep.ts`), a siege giant holds his hand back (`smaller` in `footPoses.ts`), a zombie bear stoops (`stoops`), and a warg stands a little further off (`bites.ts`), so it bites his chest and does not stand in him.
- A dwarf loses his head, a forearm or a shin to the blow that kills him (`stout` in `gore.ts`). His own model is cut (`beastLimbs.ts`), and the part flies off from the pose he was hit in (`flies` in `ripped.ts`). A knight or an orc may also cut him through over the belt (`halves` in `beastLimbs.ts`): each half is drawn on a skeleton of its own, the upper one goes off with the blade while the legs sink down (`falls` in `mounts.ts`). His head never bursts.
- A stone that comes to lie on him presses him flat, as low as it has come down (`weightOver` in `crush.ts`). So does a giant that falls on him, or a golem or a Dornak that stamps, but only if a foot really comes down on him (`treads` in `gore.ts`). Logs and decks do not. With gore off he stays whole and as thick as he was.
- **Hits** (`dwarfHurt.ts`). Whoever lives through a blow gives way the way it went: at the hips and knees, with his head and beard late, an arm or a leg that was struck more than the rest, and a short step if it was hard. He is back on guard within a second. A blow he stops shakes his arms and moves him less. It is laid over whatever he is doing and read from the wounds and exchanges of the last second.
- **Falls** (`dwarfFalls.ts`). His own clips have one death. Seven more are made from a few key poses on his own sculpt when the model loads: on his back, on his face and on either side, and thrown hard on his back or either side. `fallFrom` picks one by the way the blow went and how heavy it was, and he turns a little as he falls to match it. Some still sink on their knees, as does whoever loses his head to a blade.
- `?gallery&scene=gore&gore&only=10` to `14` stages what comes off, `15` to `21` the falls, `22` a stone, `23` a golem's foot and `24` to `26` a cut through the waist, `?gallery&scene=fighters&only=vanguard-hit-orc` a fight, `only=demolitionist-open-orc-two` one with a second orc beside the first. `tests/dwarf-blows.lab.ts` measures how near each blow comes to the body, the shield or the blade; with 0 seeds it measures the staged fights. It takes a demolitionist's barrel away, since he does not strike while he has it. `tests/dwarf-big.lab.ts` measures the same with foes who are no men, `tests/dwarf-big.test.ts` checks those, `tests/demolition-blows.test.ts` a demolitionist's blows, his fist and his joints, `tests/dwarf-gore.test.ts` and `tests/dwarf-hurt.test.ts` the rest.

### Steam cables (`flight.ts`)
A dwarf on his cables is a body in the engine like any other, with gravity on. Only his legs, once, and a taut cable move him; `tests/demolition.test.ts` and `tests/vanguard.test.ts` check every tick of it.
- The cable is a rope joint, as in the traps, between him and whatever the hooks sit in: the body of a giant or an engine, or the ground. Shortening the rope itself moves a body without giving it any speed, so the winch is the motor of that joint. It asks for the speed that `pull` would give him this tick, and it can only pull.
- `plan` finds the flight beforehand by trying jumps (`LEGS`) and pulls (`WINCH`) with the same sums until one ends where he wants to be, no faster than 9 m/s. Where none does, he walks nearer first. High places are out of reach that way, as they should be.
- He can keep a cable that is slack and use it for the next pull (`kick`), hang back on it as he falls (`from`), or have it winch him up a wall at an even speed (`wind`).
- While the cable is taut he can correct for a target that moves, by at most `TRIM`. Then he lets go, falls, and his boots skid to a stop (`SKID`).

### Getting about (`travel.ts`)
Dwarves use the cables to get from place to place as well, under orders and on their own. `travels` looks at whoever has a goal and a route: with steam, at least 4 m to go and no raider close by, it looks up to 9 m along the route for the first pull, with a high anchor ahead or just off to one side. `grip` looks for a visible upper edge on solid scenery, including gateway lintels, posts and tree trunks. On bare ground he hooks beyond the end of the skid.
- `mem.step` runs `hitch` (cables out), `glide`, `scud` (a skid that turns into a run). The recording marks the moment the winches let go (`unhook`) so he coasts freely before landing. Then he goes on to the goal he had. There is no separate cooldown for travel.
- On a high anchor `swing.ts` tries a rising arc before the ordinary low skid. It checks the whole arc, headroom, landing and braking distance. A second pair of hooks can fly out during the coast. On a successful catch he spends steam for the extra distance past the previous stopping point. Only tension along the new line changes his velocity besides gravity. He can link another swing the same way. A missed cast or a new order leaves the previous landing intact.
- `view/vanguardRig.ts` uses the recorded swing to tuck into a forward flip on a high straight pull, roll about the flight path on an off-centre pull or a second catch, and bank on shorter arcs. He extends his boots for the skid. The two steam trails follow the roll, including in a replay. A demolitionist keeps his hands on his barrel.
- `roomy` sends his boots and shoulders along the way beforehand and keeps him off everybody else. He never lands on fire, caltrops or raiders.
- To another level he goes by `hop` where the stairs cost him over 4 m more than the straight way. When a single pull reaches a nearby tower he catches the wall in flight and continues up the same cable. To go down from a deep wall he walks to its edge first (`brink`), and `over` sees to it that his heels clear it. A far order below a parapet can start with a descent to a safe patch at the foot of the wall and continue from there.
- Sent to a place out of the cables' reach that no stairs lead to, he first gets himself within it (`nearer`).
- Only one leap is planned at a time (`mem.trial`), because planning takes a few milliseconds.
- A demolitionist on his way to a target only travels while it is more than 4 m out of his reach.
- Whoever is knocked over lets go of his cable.
`tests/travel.test.ts` checks all of it, every tick in the air included.

### Dwarven demolitionist (`demolition.ts`, `fuse.ts`)
The vanguard's cables with a barrel of powder in place of the axes, one barrel a wave (`mem.spent`, filled again by `rearm`).
- He waits for a `blast` command with the ones to go and the target (`mem.prey`). `PICKS` can be turned to let him choose, `WORTH` is his order of choice then.
- `mem.step` runs `sling`, `over`, `brake`, `set`, `turn`, `leave`, `down`: a pull in, a skid to a stop, the barrel set down before his boots, a turn while new cables go into a wall or the ground, a pull out. For somebody on the move he aims 2 s ahead (`LEAD`), since the fuse takes 3 s.
- The order `blast` takes somebody's `id` or a place, `at`. For a place `spotFor` looks for the nearest spot where the barrel fits and he can stand beside it (a point on the face of a wall means its foot, on that side), and `mem.prey` is `spot`. He leaps there if the leap ends on that floor with nothing in the way, else he walks (`walks`), and where no way leads he goes by cable (`sendUp`) and returns to his old post afterwards. After 12 s without getting nearer he gives up and keeps the barrel. Several of them put theirs side by side. While his barrel burns he does not walk back toward it (`ducks`).
- On the screen `placing` in the store is on while the next press says where the barrel goes. The battle runs at a quarter of its speed until then, as it does for Focus.
- The barrel in the air or on the ground is a kinematic body of type `barrel` with nothing to collide with. `chargesBefore` moves it: it falls, lies on the ground, is held or flies. It always stands on the ground beside an engine, never on its deck. `explode` hurts people, engines and walls of both sides (`POWDER.own`). `crack` wears the castle's own masonry: two barrels at its foot bring down a tower. The powder goblin's keg uses the same `crack` with less than half the power (`MASONRY` in irregulars.ts): three to five of them in one place.
- Troll, siege giant and golem have one chance to see it (`NOTICE`): often from the front, less when busy, seldom behind their backs. Then they step up to it (`STANCE`) and send it toward the castle (`TOSS`, `castleward`): a kick, a throw from over the head, a fist. A siege giant with a post in its fists kicks.
- Arrows only wound him. A burn sets the barrel off in his arms (`scorched`).
- The recording has `cable` (twice), `plant` when the barrel leaves him, `boot` when a giant starts on it (`inferred` says how) and again when it is hit, and `blast`. Whether he still has it follows from his poses: `ANIM.carry` means that he does (`loadAt`).
- `view/demolitionRig.ts` is the vanguard's rig with a second set of clips for his arms full. Given a new barrel in the middle of a fight, his arms open first, and it is seen only once they are round it (`takesAt`). `view/kegs.ts` draws the loose barrel out of his own model, `view/toss.ts` has the giants' moves.
`tests/demolition.lab.ts` tries the barrel on anything: `tests/demolition.lab.ts troll 8 tell`.

### Who comes when (`ARRIVES` in `armies.ts`)
Raiders are met one step at a time. Footmen come alone first; after that a wave brings at most one new kind of fighter and one new engine or beast beside it. One table holds the first wave of everybody for Survival and the Long Siege, and nothing else decides it: standard waves, the endless mix, specialists and commanders all read it.

| Wave | Classic, Survival | Classic, Long Siege | Fantasy, Survival | Fantasy, Long Siege |
|---|---|---|---|---|
| 1 | footmen | footmen | footmen | footmen |
| 2 | shield bearers, catapult | axemen | orcs | orcs |
| 3 | axemen | torchbearers | wargs | wargs |
| 4 | ladder carriers | shield bearers | bowmen | bowmen |
| 5 | bowmen, ballista | bowmen | shield bearers | shield bearers |
| 6 | ram | ladder carriers | trolls | trolls |
| 7 | captain | bats, catapult | powder goblins | powder goblins |
| 8 | sappers | captain | harpies | golem |
| 9 | Dornak | Dornak | golem | harpies |
| 10 | trebuchet | sappers, ram | necromancer | necromancer |
| 11 | grapplers, volley cart | grapplers, ballista | | |
| 12 | mounted archers | mounted archers, volley cart | siege giant | siege giant |
| 13 | bats | trebuchet | stone siege tower | |
| 14 | siege tower | siege tower | wyvern | wyvern |
| 15 | | | | stone siege tower |

Wave 15 is the finale of Survival: nobody new, everything at once. The two towers, the ram and both trebuchets (or the golem, a siege giant and a wyvern) always come, and no commander settles for two kinds of fighter there.

Whoever is new always comes on their wave, whoever leads and however poor the raid (`newcomers`), and the player is told (`joining`). From then on the commander may choose them. In Survival that means every rank met so far, not only those the wave is written with. Zombies stay as they were: walkers, and bears from wave four.

### Who leads them (`commander.ts`)
Scouts look at the castle when a raid ends; the commander scores everything they could bring against it and spends the wave's allowance, never more. `styleOf` says who leads: engineer, rider and butcher lean towards their favourites. **pair** (about three in ten, never the first, never two in a row) puts nine tenths of the money on two kinds that make up for each other's weakness (`DUOS`: shield bearers and axemen, sappers and footmen, trolls and bowmen, wargs and harpies) from wave `DUO_FROM` on, without a Dornak or golems unless it is the first one. They choose the two that suit the castle, and after a clear loss (`Intel.sent.harm` under `POOR`) the other two. The player is told only that they trust two kinds of fighter. `fit` in `DUOS` is set from `tests/duo.lab.ts`.

**wary** (from the second leader on, never two in a row) learns from places. After every raid `bury` looks for a spot where at least half of the raiders fell (`Intel.graves`). Survivors tell of it, so it outlives a captain, but only a wary commander acts on it, once it has happened `TWICE` running. Then `War.refuse` finds the narrowest way through near that spot (`Nav.narrows`) and closes it for this raid alone (`Nav.shun`): paths, waiting places, ladders and axes all treat it as wall, though it stands open. Defenders and giants take no notice. Where there is no narrow way they give the place a wide berth. They bring ladders, axemen or orcs to get in elsewhere. If nothing they have opens another way within 20 s, or it takes over a minute, they take the old way after all. Three raids that stay clear of a place wipe it out, so a player can quieten a gap and bait it again. The scouting report warns before the first such raid. `tests/wary.lab.ts` fights one with a spiked passage.

**trickster** (from the second leader on, never two in a row) attacks twice for the price of one. `decoys` picks about a third of the men, cheapest first and never the captain or people who open walls, to run in on the side where raids have gone before (`Scenario.feint`). The rest come from the other side `FEINT.wait` seconds later. At that moment `War.feint` closes every narrow way in on the loud side with the same `Nav.shun` the wary commander uses, so the real attack takes a way in on its own side or makes one, and goes back to the loud side only if it finds neither. The player hears that it was a feint when the second attack enters. `tests/trickster.lab.ts` fights it.

## Enemy engines (visible, crewed, destroyable)
| Type | Throws / does | Cadence |
|---|---|---|
| catapult | 90-190 kg stone, high arc | 8 s |
| trebuchet | 260-420 kg stone, very high arc, long range | 16 s |
| ballista | 18 kg bolt at 38 m/s, flat. Splits one log or knocks one block | 6 s |
| volley | Ten light bolts at people, flat, in 0.6 s. Knocks down and pins | 15 s |
| ram | Pushed by 4 crew to a gate or wall, swings every 2 s, then widens the gap | |
| tower | Siege tower, 4 crew, rolls to a wall, drops a ramp at the top | |
| bastion | Stone siege tower of the Fantasy army, pushed by a siege giant, six orc archers inside, ramp for walls of 2 to 5.6 m | |
Scripted shots (`engine.shots`) keep puzzle challenges repeatable. Without shots an engine aims for itself with `aim`, seeded scatter that tightens as it ranges in, and wind correction. Engines stop when their crew is gone (nearby raiders may take over), when wrecked by impact, fire or a sally, or when their footing fails. A wrecked engine falls apart into logs.
The volley cart fights on both sides, and is there for one thing: to stop a rush at a broken gate. One person works it, two in Survival's raids. It starts wound and loaded, lays its crossbows up or down on whoever it picked, up to 34 degrees (`Index.tilt`), lets ten light bolts go one after another in 0.6 s (`src/sim/volley.ts`), then takes 15 s to wind, which is the time to go for it. It shoots only at people, the thicker the group the better, 3 to 24 m away, or up to 36 m for the raiders' (`RAID_VOLLEY`), which often stand 27 to 34 m from a castle. The castle's turns 25 degrees to each side and holds its bolts until a crowd is within 16 m (`HOLD`); the raiders' turns all the way and shoots as soon as it sees people. The bolts are those of a crossbow trap: soft, but straight through a shield and on into one person behind. Whoever is struck goes down for 4 s unless they weigh more than 160 kg, and everybody else around ducks (`HALT`, `Panic.duck`). `tests/breach.lab.ts` fights it at a gap against a mangonel, crossbowmen, archers and guards, `tests/volley.lab.ts` in the open.

The stone siege tower (`src/sim/bastion.ts`, measures in `bastion-plan.ts`) is paid for with everybody who comes with it, and comes on every third wave from its first. The siege giant pushes it at 0.45 m a second. If he falls, the nearest siege giant takes over, or a troll at 60%, and otherwise it stands. The archers ride as those on a Dornak do: they have no weight up there, shoot over the parapet, and climb down inside once there is nobody left to shoot at. When it docks the giant lets go and fights on foot, since the way through is too narrow for him. The way in is the ladder on its back (`LADDER`): 1.9 m between one climber and the next, all facing it, then bent double through the hole and up a second ladder to the gallery. The archers come down the same way. Fire arrows light it about one time in a hundred, and it then burns at a third of the pace of wood.

## Fire and weather
Burning wood gains wear (about 28 s from lit to failing), lights wood within 0.55 m, is put out by masons, rain and water. Rain: stone friction 0.8 → 0.5, fire spreads and lasts much less, bowstrings lose range. Wind: pushes arrows strongly, stones a little, and biases fire spread.

## Moat
Terrain holes with water 0.35 m below ground. Logs float, stones sink. People who fall in are out of it. The castle's own people keep their feet on the bank wherever they are posted (`shy` in `sim/moat.ts`); raiders do so only at water the player dug. Closed bridge = raised.

The player digs moats too, in sections of 2 x 2 m (`moat` in `SPEC`, `sim/moat.ts`). A section is a piece like a trap, and water like the yard's own: `waterOf(scenario, pieces)` has both, `naturalWater` only the yard's, and `sim.s.moats` is kept up to date with what holds water now. Sections may reach under rock, so no gap is left. Eight bundles of brushwood fill one (`wear`), and then a lid goes over it that carries people and engines. Digging it out again costs up to half its price. In a recording `flow` tells `scenario.moats` what was water at the moment shown.

How raiders get over (`sim/filling.ts`): a ladder if it is long enough, else brushwood from the back of the field. The path search counts each section as the bundles it still takes (`wade`), so they pick the shortest way through. Engines that stand at the bank ask for the sections in their lane (`clears`). Shield bearers cover those who carry. A troll carries twice as much brushwood as a footman and a siege giant four times as much. A dropped bundle keeps its weight. If raiders queue at a narrow crossing, those behind the crush fill a neighbouring section while the front ranks advance. Zombies walk in and fill it themselves.

A Dornak needs none of that (`wade` in `sim/dornak.ts`). With no dry way to the bell or to a wall it can ram, it wades straight across at about two thirds of its pace, tipping with the banks (`mem.tilt`), and comes out well past the far one. The water reaches its shoulders and leaves the platform dry. It does not kneel in the water. If it dies there, its riders fall in.

## Modes
- **2 great castles** already built at full size: place only traps and soldiers.
- **12 challenges**, each teaching one idea, each with a tested three star answer and a starter that loses.
- **Survival**: 15 waves (`LAST_WAVE`) with a trebuchet and tower finale, then endless. Nine grounds to choose from (src/sim/survivalMaps.ts), each with its own best score and its own starting credits (`purse`): open ground costs more to close off, so it brings more. Hard never starts with less than its usual sum, or the first wave takes the bell. `tests/purse.lab.ts` plays whole sieges to measure it. Easy, Normal, Hard. Damage stays. Between waves: earn credits, clear rubble for half price, repair, rebuild, no timer. A lost siege can be tried again from wave 1 with the castle, people, credits and stone that went into the first wave (`survival:first`, written when that wave starts), or practiced from the wave that broke it (`survival:wave`). Practice keeps its mark and never counts for a best score.
- **The Long Siege**: one village on one of five grounds (`src/sim/longMaps.ts`), with more goods to start on the hard ones and less on the easy one (`goods`), time runs unless paused, waves on a timer that grow without end. Only buildings with villagers in them bring in wood, stone and food; kills and enemy wrecks pay nothing. Goods are carried by hand to the nearest stockpile or storehouse and count only once they arrive; what you own is spread over those piles, so a burnt pile loses its share and a raider can run off with an armful. A short walk is a better yield. Houses make room for people, food brings them, soldiers are ordered at a barracks: a villager walks in, puts on gear and comes out as a soldier who walks to the barracks flag. A workshop unlocks ideas one at a time. Raiders burn and wreck. About 30 minutes before it gets really hard on Normal. Saved every ten seconds with raiders, engine crews and the bell as they stood. A lost siege can be tried again with the village as it was when the first raid set out (`long:first`, sent by the worker on `Realm.dawn`), paused and with 20 seconds to spare (`rewound`), or practiced from the wave that came last (`long:wave`, `practiced`), without whoever was left of the raid before it and without a best time.
- **Sandbox**: everything unlocked, siege set by the player.
- **Simulator**: sliders for gravity, material strength, friction, crowd traits, wind, rain, fire, with A/B run comparison.

## Files and owners
| File | Holds |
|---|---|
| `sim/model.ts` | Blueprint, scenario types, placement geometry, validation |
| `sim/tune.ts` | Constants and recording types |
| `sim/math.ts` | Quaternion and vector helpers |
| `sim/sim.ts` | World, bodies, joints, damage, splitting, gates, bridges, water, frames, judging |
| `sim/nav.ts` | Walk grid, links (ladders, ramps), danger |
| `sim/units.ts`, `sim/raiders.ts`, `sim/defenders.ts` | People: movement, thinking, combat |
| `sim/engines.ts` | Siege engines both sides, rams, towers |
| `sim/traps.ts`, `sim/fire.ts` | Traps; fire, rain, wind |
| `sim/village.ts`, `sim/realm.ts` | The Long Siege: prices, ideas, waves and saves (pure); the village while it runs |
| `sim/survival.ts` | Waves, carry over, repair and salvage (pure) |
| `sim/scenarios.ts` | Challenges |
| `game/` | React, three.js, storage, sound |
| `game/view/ranges.ts` | The range of whoever is selected or in hand, laid over the ground: strong where shots land true, fading as the aiming error grows, green for the castle and red for raiders. A group is one shape. Distances and aiming errors come from `sim/ranges.ts` and the kits in `engine-throw.ts`, the same numbers the shooters use |
| `game/guide/` | The field guide. The pages about the enemy commander are `Commander.tsx`; `commander.ts` holds their list (`TOPICS`), the six commanders and the planner, which asks `sim/survival.ts` and `sim/commander.ts` who would come, so it follows the game. A new raider or engine needs a name in its `NAMES` and a row in `FITS`, a new commander an entry in `LEADERS`. **To add an object:** one entry in `entries.ts` (text, facts read from the code, one sourced fact) and one demo with the same id in `demos.ts`. Then a picture: a name in `portraits.ts`, or one taken with `scripts/guide-pictures.mjs`. A raider also needs a set and a filter in `find.ts`, which holds the search and the "What beats what" chart. The chart's marks are read from the pages' own words. "Full model" on the pages of people, raiders and engines shows the thing alone, to be turned and zoomed: `models.ts` builds it by hand, without the simulation, people, animals, riders, weapons and engine parts in it use the detailed models of `public/campaign/detail/` (`view/closeup.ts` lists what has one; the `--detail` switch of `pack-clips.mjs`, `pack-beasts.mjs` and `art/field-kit.mjs` makes them), and needs a line in `SIZE` for anything not the size of a man. `tests/guide.test.ts` fails until a new piece, person, engine or joint has all of it, and runs every demo Pages about the Trap designer also need an example trap in `mechanismPlans.ts`, see `docs/trap-workshop.md`. |

## Contract between simulation modules
Everything goes through the `Simulation` instance. The stub classes in each file are the contract: **keep those names and signatures**, add what you like.
Order in a tick: `units.before` (walk) → `engines.before` → `traps.before` → gates, water → Rapier step → contacts and joints → `shots.step` → `fire.step` → deferred breaks → `traps.after` → `engines.after` → `units.after` (think).
Adding or removing a body during contact handling, `shots.step` or `fire.step` must go through `sim.later(fn)`.

**People ↔ engines.** An enemy engine recruits its crew with `units.recruit('crew', x, z)` at its time `t` and sets `person.engine = id` and `engine.crew`. The brain walks them to `engines.seat(e, i)`, sets `person.seat` once close and the pose (`crank`, `push`). The engine works only while enough hands stand within 0.7 m of a seat. When an engine is wrecked or given up, engines.ts clears `engine` and `seat`. Any spare raider may join through `engines.vacancy`. Home engines use the same seats with guards and masons. `rocks` piles: guards call `engines.tip`.
**Wounds (`sim/wounds.ts`).** Every `hurt` picks a body part by the kind of harm and records a `Wound`. Arrows caught on a shield are recorded too, and cost nothing. One bad leg leaves 68% speed, two leave 50%. A bad right arm makes a blow take 1.7 times as long, a left one 1.2, both 2, and a bow 1.5 for either. Morale is recorded as `moods`. Only raiders run. In survival `Unit.wounds` and `hp` stay until healed, for half of what the missing health is worth.

**People ↔ traps and fire.** Traps act on people with `hurt`, `topple`, `hold`, `slow`. People read `traps.known()`, `fire.spots()` and `engines.lanes()` and turn them into `nav.danger`.
**Fire ↔ everything.** Fire owns `body.fire`. It wears pieces with `sim.damage(b, amount, 'fire', 'Burnt')` and engines with `engines.damage(e, amount, 'fire', 'Burnt')`. Ladders burn too: call `units.ladders.struck` is not enough, use `sim.later(() => units.ladders.burn?.(b))` when present.
**Ladders and towers** publish `nav.links` entries. `units.ts` does the climbing. Remove the link when the ladder or tower goes: climbers fall by themselves.
**Fire on engines.** One fire arrow in ten takes hold on an engine (three in four on dry posts). It starts where it hit and needs about 30 s to reach a blaze. Until then (`HOT` in `fire.ts`) the crew keep working and one of them beats the flames, which wins against one or two archers and loses against many. More arrows feed a fire that is already burning. The frame carries the strength in quarters.
**Parts of engines.** `PARTS` in `engines.ts`. A stone, a bolt or a falling log counts against the part it lands on, and at half of the engine's strength (70% for an arm) that part breaks off as loose wood (`part` event). Tower: top with ramp (cannot dock, and its box gets lower), front hides, wheels (half speed). Ram: roof (its collider goes too), beam (cannot batter), wheels. Throwing engines: the arm. Fire takes a tower's hides, axes take wheels. A mason who mends a home engine puts its arm back. The frame carries lost parts on top of health (`LOST`).
**Labels.** Ids look like `catapult-1`, `axeman-3`. `label(id)` makes them readable. Event text is plain English a player can follow, no jargon.
**Tests** run with `npm test` (node, no browser). `tests/lab.ts` has `run(bp, scenario, options, eachTick)`. Judge behaviour by numbers: positions, events, times.

## Contract for the view
The view reads only a `Recording` (`game/recording.ts`) built from `BodyMeta`, quantised `Frame`s, `SimEvent`, `AgentNote`, `AimNote`, `Shot`. Body shapes by `kind`:
- `log` dims = [radius, length, radius], long axis local y. `board`, `stone`, `gate`, `bridge`, `engine`, `trap`, `ladder` dims = full box size. `wedge` = trapezoid from `ARCH`, wide side up. `boulder` dims[0] = radius. `bolt` = [radius, length]. `unit` = capsule [radius, half height].
- `type` tells which piece, engine, raider, defender or trap it is. `side` is raid or home. Engine boxes and facing: `ENGINE` in tune.ts. Siege tower `aux` = how far its ramp is down. `rocks` `aux` = share used up.

## The twelve challenges
Each one hides a single idea the player has to find. The starter shows the obvious answer failing. The brief hints, it never tells. Every challenge needs: a starter that loses for the reason the lesson is about, a tested three star answer within `thrift`, a second and different winning answer, and no win from an empty yard. Keep the pieces on offer short: a puzzle with everything unlocked is not a puzzle.

| # | id | Name | The idea | Setup |
|---|---|---|---|---|
| 1 | timber | Timber Yard | Joints fail before wood. Depth beats a single line | Posts and beams. 8 footmen, one catapult with two scripted stones |
| 2 | steps | The Stone Steps | Stone holds by weight and friction. Turn it end on | Stones on a stair. 10 footmen, catapult |
| 3 | lean | The Long Push | A wall that cannot lean cannot fall. Braces | Wood with braces. A ram and its crew, 6 footmen behind it |
| 4 | high | High Ground | Height is worth more than thickness | Posts, decks, archers. Shield bearers in front, bowmen behind: shots from the ground hit shields, shots from above do not. Five archers at most (`crew: 5` on the scenario), so numbers cannot replace height. Behind a palisade the five can hide from the two bowmen, so the second wave brings five axemen |
| 5 | ladders | Ladder Night | A wall is only as good as the people on it | A ready rock wall gap, guards, rock piles, decks. 4 ladder pairs, night |
| 6 | arch | The Stone Roof | An arch carries what a beam cannot | A roof over a narrow cleft. Stones drop steeply from a trebuchet: one layer of logs splits, two arches pass the weight into the rock |
| 7 | traps | No Walls | Shape the crowd, not the ground (shown as a hint: "Two roads and no walls") | Traps and two archers only, almost no wood. 13 footmen with a captain |
| 8 | sally | Open the Door | The best defence leaves the castle | A gate, guards. A trebuchet that will break any wall you can afford, lightly guarded |
| 9 | moat | The Dry Bridge | Make them come where you want | Moat, drawbridge, archers. Ladder bearers will bridge the narrow end |
| 10 | fire | Burning Wind | Fire goes where the wind goes | Oil, archers with fire arrows, masons. Siege tower of dry wood. Wind blows back at a wooden castle |
| 11 | duel | Counter Battery | Engines kick. Build for the recoil | Ballista, mangonel, decks, stone. Two catapults and a trebuchet, seeded aim |
| 12 | last | The Last Bell | Everything | All pieces. Storm at dusk. Ram, siege tower, trebuchet, 35 raiders, mostly behind shields, in three waves with a captain |
### The two great castles
`src/sim/challenges/castles.ts`. The castle is built before you arrive and cannot be changed. You add traps and soldiers, and everything else is about where they go.

| id | Name | The idea | Setup |
|---|---|---|---|
| narrows | The Old Narrows | A great wall with one poor patch | A wall 5 m high shuts a gorge 48 m wide. A hole in it is filled with posts. Behind: a court, one broad stair, the bell and a keep. About 150 raiders, ram, two catapults, ladders. Rain |
| lantern | Lantern Hill | Three streets, three stands | A town on a rock in the sea: rampart, double gate, three streets with stairs on alternate sides, the bell under a spire. About 170 raiders, ram, siege tower, two catapults. Dusk |

- Both are original. The shapes were studied from photographs of real places: Krak des Chevaliers and Carcassonne for ringed walls and round towers, Mont-Saint-Michel for the town on the rock. Do not copy a castle, name or story from a film or a book.
- `fixed: true` on the scenario marks the castle. `fixed` pieces (gates, the post patch) come from the starter, cost nothing, cannot be moved or tied, and are put back when a file tries to change them. Stone is `terrain` with an `as`, so it never breaks and costs the physics almost nothing. `scenery` is only drawn. `view/castle.ts` draws both.
- Ladders reach 5.4 m here, since the raiders knew what they were coming for. They can land on a wall walk.
- `Nav.great` (more than 45,000 cells) turns on quicker route searches, led by a map of steps to the bell. Smaller yards keep the exact search, so their fights stay the same.

Old ids `timber`, `steps` keep working for saved blueprints. The old `bell` challenge folds into `last`; its saves load as drafts in the sandbox.

## Keys
`src/game/keys.ts` is the only list of keys. The handler (`Game.tsx`, `view/camera.tsx`), the hints on buttons (`Kbd`, `useKey`), the field guide text (`{turn}`) and the shortcut sheet all read it, so add a key there and nowhere else. Players can change keys, turn one off, or turn off every key that prints a character. `tests/keys.test.ts` fails when one key means two things in one place.
- **The focused control comes first.** Space and Enter press a focused button. Tab always moves on. A button pressed with the mouse lets go of the keyboard, so the next Space pauses.
- **Space never starts a siege.** Only the start button does. Enter puts a piece down only while the yard has the keyboard.
- **Shift is always finer** for moving and height. With R and T it turns the other way.
- **Esc closes one thing, the top one**, and never leaves a siege or a replay. Q puts away what is in hand (the owner wants it kept).
- Orders wait while something is in hand. Frame stepping is for replays only.
- `ui/Choose.tsx` (View menu) lists everything in the yard, so selecting, targeting and sending work without a pointer.

## Voices (`src/game/voice.ts`, recordings in `public/voice`)
- A captain calls out what matters during a siege: waves, ladders, rams, fire, breaches, raiders at the bell, the end. Soldiers answer when picked or sent, in one of three voices each.
- Shield bearers yell as they lock shields, set off (naming whoever they shelter) and are broken open. They are heard from where they stand, wait for the captain to finish, and their text starts with "Raiders:".
- One captain line at a time. Urgent calls cut in over minor ones, each call has a quiet time before it can come again, and nothing is said while skipping or in replays.
- Every line also shows as text above the play bar. Settings has a Voices volume. Recorded with ElevenLabs, two takes per line. The script in voice.ts matches the files.

## Phones and tablets (the owner asked for this from the start)
Desktop stays the main version. Everything must also be playable by touch, with no hover-only or keyboard-only action.
- **Detect by capability**, not by device name: `(pointer: coarse)` turns on touch controls, width and height pick the layout. A laptop with a touch screen gets both.
- **Building by touch.** With a piece chosen, one finger drags the ghost, drawn about 70 px above the finger so it stays visible. Lifting leaves the ghost where it is: **Place**, **Turn** and **Cancel** buttons sit by the thumb. Place keeps the tool active for the next piece. With no piece chosen: tap selects, dragging a selected piece moves it, dragging empty ground orbits.
- **Camera.** Two fingers pan and pinch to zoom at any time, also while a piece is chosen. A second finger landing never places or moves a piece. `touch-action: none` on the canvas, no page zoom or pull to refresh.
- **Layout.** Phones play in landscape (from 640 x 340 css px): slim top bar, piece drawer along the bottom, inspector as a sheet, live commands under the right thumb. Portrait works for menus and reading, and asks to turn the phone before building. Tablets get the desktop layout with bigger targets. Targets are at least 44 px. Respect `env(safe-area-inset-*)` and use `dvh`.
- **Speed.** Quality `low` is the default for coarse pointers on small screens: pixel ratio capped at 1.5, smaller shadow map, fewer particles and people details. The quality setting can be changed. If frames stay slow, drop a level by itself and say so once.
- **Same rules everywhere.** The simulation, waves and scores are never changed by device, so saves and replays match. If the worker falls behind, playback waits with a short "catching up" note.
- **Browser limits.** Sound starts on the first tap. Screen stays awake during a siege when the browser allows it (`navigator.wakeLock`, optional). Pause when the tab is hidden.
- **Check** at 844 x 390, 667 x 375 and 1024 x 768 with touch emulation, then on a real phone by the owner.
