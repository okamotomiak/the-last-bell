# The Infernal Host

The game loads the packed GLBs in `public/actors` and a shared Host atlas plus a separate Imp texture in
`public/actors/infernal`. The renderer in `src/game/view/infernal.ts` animates
the same models in the Field Guide, replays and live battles. No API account,
Blender install or network generation is needed to play or build the game.

## Rebuild the art

Run these from the repository root with Node 24 and Blender 4.3.

```bash
names="hellhound cinderborn chainFiend gargoyle succubus hellsmith infernalGolem soulReaper pitLord"
node art/infernal/forms.mjs
blender -b -t 2 -P art/infernal/build.py
for actor in $names; do node scripts/pack-models.mjs "public/actors/$actor.glb"; done
node --experimental-strip-types art/conditions.mjs $names
node --test tests/infernal-art.test.ts tests/condition-art.test.ts
```

## Rebuild the Imp separately

Use the untouched private Tripo download. Keep the source outside Git.
The 914,764-vertex source has 1,663,802 triangles, no skin and embedded base
color, normal and metallic-roughness maps. The game uses the base color with
a palette strip for the pick. The offline converter fits the Host's two-weight
rig and reduces the body to 17,896 triangles plus 440 for the pick.

```bash
node art/infernal/imp.mjs "$HOME/Downloads/demon character 3d model.glb"
node scripts/pack-models.mjs public/actors/imp.glb
node --experimental-strip-types art/conditions.mjs imp
node --experimental-strip-types --test tests/infernal-*.test.ts tests/condition-art.test.ts
```

## Other actors

The base sculpts come from the existing troll, orc, Warg, necromancer and
powder goblin assets. The Succubus, equipment, belfry and passengers use
procedural geometry. `materials.jpg` holds the generated equipment, face and
wing tiles. The generated `marks.webp` atlas contains four decals in reading
order for the Reaper, Hellhound, Pit Lord and Gargoyle.

Each character stands on Y=0, faces +Z and measures roughly two units tall
before horns and equipment. Keep the pivot dictionary in parent-first order.
The shader reads two indices per vertex, with the second weighted by `_mix`.
The detailed Imps follow the belfry rider pivots, with the next to throw in the highest
occupied seat. The wound inspector uses the dominant joint to label regions.

For a scale check use `/?gallery&scene=infernal&t=1.6`. Add
`&only=imp&cam=0,1.1,2.3,0,.55,0` for the small model. In Sandbox, load the
Infernal Host example to test the mechanics against real defenses.
