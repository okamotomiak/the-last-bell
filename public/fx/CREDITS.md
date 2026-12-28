# Fire and smoke

`fire.webp` is packed from Unity Labs' free VFX image sequences (Flame02, Flame03, WispySmoke01), released under CC0:
https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks

Grey, 2048 x 1024, read by `src/game/view/particles.ts`:

- left half: Flame02, every other frame, 8 x 4 cells
- top right: Flame03, 16 x 4 cells
- bottom right: WispySmoke01, 8 x 8 cells, how thick it is and then how lit it is

`smoke.webp`: four billows of thick smoke, 2 x 2 cells of 512 pixels, light on top. Painted for this game with an image generator. Grey, read by `src/game/view/particles.ts`.
