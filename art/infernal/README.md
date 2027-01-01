# The Infernal Host

The Field Guide, Sandbox, live battles and replays all use the same fitted actors.
The packed meshes live in `public/actors`, the separate color maps in
`public/actors/infernal`, and the wound inspector plates in `public/condition`.
The game loads each character on demand. A Golem carries up to three copies
of the regular Imp, so it also requests that model. Playing or building the
game needs no private files, Blender or generation service.

## Rebuild the nine fitted actors

Run the following from the repository root in Bash or zsh with Node 24.
Point `source_dir` at the private Tripo-Models folder. Keep the full sculpts
outside Git. To rebuild one model, put only its game ID in the array.

```bash
source_dir="/path/to/Tripo-Models"
names=(hellhound cinderborn chainFiend gargoyle succubus hellsmith infernalGolem soulReaper pitLord)
node art/infernal/host.mjs "$source_dir" "${names[@]}"
for actor in "${names[@]}"; do node scripts/pack-models.mjs "public/actors/$actor.glb"; done
node --experimental-strip-types art/conditions.mjs "${names[@]}"
node --experimental-strip-types --test tests/infernal-*.test.ts tests/condition-art.test.ts
```

The source list and checksums in `tripo.mjs` pin the original exports, including
**08-Infernal-Golem-Basalt.glb**. The symmetric Golem has different shoulders
and a different throwing arm. A new sculpt needs a fresh fit in `landmarks.mjs`.
The converter simplifies along UV seams, separates equipment, smooths weights
across shared positions, reorders triangles for vertex reuse, and packs up
to four influences into eight bytes per vertex. The nine source meshes
have 6,625,140 triangles in total. The packed set has 220,498, including the
Reaper's six lights and hanging strips.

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

## Animation and review

Units are moving over to a skeleton with recorded clips inside their GLB, one
by one. See [CLIPS.md](CLIPS.md). What follows is for those without clips.

Each character faces +Z with the soles at Y=0. Keep the pivot dictionary
in parent-first order. The renderer evaluates `hostMotion.ts` at the current
simulation tick and writes a matrix palette for each visible actor. The game
shader reads `_bones` and `_blend` using the pivots in the GLB extras.
The Imp adapter converts `_joint`, `_second` and `_mix` on load.
Ordinary GLB viewers show the rest mesh. The battle animations, materials
and equipment effects need the game renderer.

Check the full lineup at `/?gallery&scene=infernal&t=1.6`. Add
`&only=imp&cam=0,1.1,2.3,0,.55,0` to inspect the smallest character.
In Sandbox, choose Infernal Host and start a siege. Scrub over a hook,
a fuse, a soul pickup and each Golem throw. The next Imp rides the hand
until the projectile appears, then the seat empties. A destroyed belfry
clears all remaining seats. The release point and blast tick come from the
existing simulation.

For reference, the previous Blender workflow (`forms.mjs` and `build.py`)
writes its older sculpts and shared atlas to `build/infernal/legacy`.
Its pivots are incompatible with the fitted rigs. Keep those files out of
the runtime actor directory.
