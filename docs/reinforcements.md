# Reinforcements: what still needs work

The 13 units are in the game: pikeman, griffin knight, relief cavalry, giant eagle, sapper, stealth grappler, mounted archer, bat swarm, powder goblin, siege giant, necromancer, harpy and wyvern. Written 2026-12-23, when they were merged.

## Looks wrong

- Horses sometimes pass through a raider or through each other.
- Archers stand upright on a deck that is tipping over.
- Bodies can go on sliding after a fight.
- The harpy never lands, so she cannot lose her head on the ground as others do.

## Not checked

- The relief horn and the eagle call were tested in battles, but their buttons were never clicked in the game.
- The outside review of the animations (average 6.2 of 10; griffin and giant 8, wyvern 4) is older than the recorded clips of the eagle, horses, wyvern, giant, pikeman and grappler. They have not been scored again.

## Without recorded clips of their own

Griffin knight, sapper, bat swarm, powder goblin, necromancer and harpy still move on poses written by hand. The grappler's hook throw, her crawl and the way she gets up on to the top of a wall are written by hand too.

## Clips that came with the models and are not used

- Pikeman: Walk_Shoulder, Walk_Trail, Plant, Brace_Track, Brace_Command, Recover, Grab_And_Brace, Drill, and the legs of Run.
- Grappler: Throw_Shuriken, Throw_Diagonal, Run_Up, and the first half of Beam_Flip.
- Siege giant: Carry_Logs, Rest_On_Post, Gate_Pound, Shoulder_Rope, Haul_Rope, Bow_Shot, Rise, Charge, Roar.
- Giant eagle: BankTurn, Land, Perch, TakeOff.

To turn a new model's clips into motion for the game's own people, start from `scripts/person-clips.mjs`; `scripts/pack-pike.mjs` and `scripts/pack-grappler.mjs` show how. Creatures with a skeleton of their own go through `scripts/pack-clips.mjs`.
