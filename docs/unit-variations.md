# Unit variations

Each of the 19 original textured unit models has the twelve approved looks from the muster
sheets: look 0 is the model as made, looks 1 to 11 change face, jaw and build, skin,
hair and beard, cloth, metal and trim. Wargs vary coat, saddle, blaze and socks;
orcs, trolls and the fallen vary skin, face marks and rags.

## How it works

- `src/game/view/variety.ts` holds the palettes, the shape terms and the paint.
- The look is stored in the last slot of each pose row in [[actors.ts]]. The slot
  follows all 18 compact or 28 recorded gait joints. Nothing per look is duplicated: one GLB, one texture and one material
  per role, as before.
- The vertex shader bends the bind-space position before skinning, in both the
  colour and shadow passes. The fragment paint runs right after the texture fetch.
- There are four shader programs (wargs, guard, monsters, everyone else). Each
  role's palette is a set of uniforms on its own material.
- The guard's beards and plumes are small meshes on the head bone, built the first
  time a look is drawn (`guardGear`). Heater, round and pavise shields read the
  look from the instance colour and paint their device.

## Who wears which look

`lookOf(id, role, mapSeed)`. Unit ids end in a running number per kind, which
is stepped by 5, so any 12 of a kind in a row wear 12 different looks. The map
seed shifts each role's sequence. Named villagers use their name id, so they keep
their face when they change job. A look is a pure function of id and seed, so it
holds through wounds, death, saves and replays.

`keepLook(id, look = 0)` pins a look. The feast pins Aldwyn, Teodor, Varen and
Ilse to their designed look. The campaign uses its own cast. New reinforcement models keep their original materials.

## Checking

- `?bench&role=guard` lines up the twelve looks of one role
  (`&cam=faces&half=0|1` for heads, `&act=strike|walk|down|climb|carry|work`,
  `&hurt`).
- `?bench=250&army=mixed|zombies|fantasy` is the benchmark scene. Add `&plain` to
  draw every unit in its original look.

## Known limits

- Detached parts keep the same look on the textured rig. Missing GLBs still
  fall back to the modular rig with its original look.
- Normals are not recomputed after the shape change. The changes are small, so
  the shading difference is hard to see.
- The original prototype measured about 1.8 ms per frame at 250 mixed units on an M-series laptop
  (about 10 to 18% of GPU time; see the gallery). About 1.0 ms is the paint itself,
  0.55 ms is the fragment shader carrying the paint code even for look 0, and
  0.2 ms is the vertex work. Things tried that did not help: one shader per role,
  and precomputing the shape weights per vertex (which also needs a 17th vertex
  attribute, past WebGL's limit of 16). The next real step would be baking each
  role's paint regions into one mask texture, so the shader only looks them up.
