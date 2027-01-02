# Reinforcements: what still needs work

The 13 units are in the game: pikeman, griffin knight, relief cavalry, giant eagle, sapper, stealth grappler, mounted archer, bat swarm, powder goblin, siege giant, necromancer, harpy and wyvern. Written 2026-12-23, when they were merged.

## Looks wrong

- Horses sometimes pass through a raider or through each other.
- Archers stand upright on a deck that is tipping over.
- Bodies can go on sliding after a fight.
- The harpy never lands, so she cannot lose her head on the ground as others do.

## Not checked

- The fight of two eagles against a wyvern is packed by `scripts/pack-sky-fight.mjs --pair`. Its opening and ending clips (Duo_Open, Duo_End, Duo_WyvernAlone) are not used, and there is none against a harpy: one of the two fights her.
- The relief horn and the eagle call were tested in battles, but their buttons were never clicked in the game.
- The outside review of the animations (average 6.2 of 10; griffin and giant 8, wyvern 4) is older than the recorded clips of the eagle, horses, wyvern, giant, pikeman and grappler. They have not been scored again.

## Without recorded clips of their own

The powder goblin still moves on poses written by hand. The sapper has his own moves, from `art/sapper` (all but his digging and his swing at a post, which are still written by hand). The bat swarm and the harpy (`art/harpy`) play clips of their own. The necromancer plays six clips (`necromancer-data.ts`, made by `scripts/pack-necromancer.mjs`); the lag of his bell is still drawn by code. The grappler's crawl, the throw of her hook and the way she gets up on to the top of a wall come from her animated model (`node scripts/pack-grappler-moves.mjs <grappler-animated.glb>` writes `src/game/view/grappler-moves.ts`). The griffin and its knight have clips of their own (`art/griffin`); the thrusts of the spear were keyed by hand to the timing of the battle.

## Clips that came with the models and are not used

- Pikeman: Walk_Shoulder, Walk_Trail, Plant, Brace_Track, Brace_Command, Recover, Grab_And_Brace, Drill, and the legs of Run.
- Grappler: Throw_Shuriken, Throw_Diagonal, Run_Up, and the first half of Beam_Flip.
- Siege giant: Carry_Logs, Rest_On_Post, Shoulder_Rope, Haul_Rope, Bow_Shot, Rise, Charge, Roar.
- Giant eagle: BankTurn, Land, Perch, TakeOff.
- Axeman: Axe_Counter, Advance, Retreat and the guards.
- Troll: Heavy_Chop_Finish, Overhead_Swing, Reset, the guards and the clips he shares with the axeman. Against people he swings with Club_Sweep, a batter's swing read off a film of a troll doing it: the front foot up and the club back, through, over the other shoulder and round low back to the stance. scripts/pack-troll-sweep.mjs packs it, clubSweep.ts plays it, and ?gallery&scene=fighters&only=troll-swing shows it. A troll that has lost a limb still fights with poses written by hand.
- Footman: every cut but the first, Thrust, Lunge, Parry, Passing_Step, Shield_Block, Advance, Retreat and the exchanges. His shield stays where the game holds it, and his walk and run are partly the general ones.
- Village archer and raider bowman: all the shots, Reload, Nock, Ready, Walk_Nocked and Cover_Shot. The shot in the game is written by hand after them, since it has to follow the mark and the arrow.
- Fire raider: Chase_Torch_High, Throw_Torch, Throw_Flask.
- Longsword knight: Parry, Thrust, Advance, Retreat, Knocked_Down, Lying, Get_Up.

The clips of the axeman, troll, footman, village archer, raider bowman, fire raider and longsword knight that are used go through `scripts/pack-folk.mjs`. `?gallery&scene=fighters&only=<kind>-<what>` shows one of them by himself.

To turn a new model's clips into motion for the game's own people, start from `scripts/person-clips.mjs`; `scripts/pack-pike.mjs` and `scripts/pack-grappler.mjs` show how. Creatures with a skeleton of their own go through `scripts/pack-clips.mjs`.
