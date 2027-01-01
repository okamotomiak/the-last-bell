# Results

Main `1ed1b8cd` → graphics overhaul `04fd7a5a`, at 960x540, rounds of 8 pictures a scene, the two builds in turns on one quiet machine.
**All times are software-rendered (SwiftShader).** They compare the two builds with each other and say nothing about frame rates on a graphics card. Calls, triangles and memory are exact, and came out the same in every round.
The raw numbers of every round are in `main-1ed1b8cd-final.json` and `overhaul-04fd7a5a.json`.
The final build `e2e9c2d3` was timed against `04fd7a5a` afterwards, in turns, two rounds each on another machine: men200 +2.6%, closeup +0.2%, castle +0.9%, where two rounds of one build lie up to 11% apart. Calls, triangles and memory are the same. So what came in between costs nothing that can be measured here.

| scene | setting | rounds | main ms (lowest–highest) | new ms (lowest–highest) | change | worst first picture ms | calls | triangles | textures MB | buffers MB |
|---|---|---|---|---|---|---|---|---|---|---|
| empty | high | 1 | 1,178 | 949 | **-19.4%** | 1,182 → 951 | 92 → 62 | 633,008 → 378,041 | 333 → 274 | 7.2 → 7.2 |
| men50 | high | 1 | 1,800 | 1,388 | **-22.9%** | 1,827 → 1,517 | 176 → 143 | 1,987,530 → 908,187 | 420 → 345 | 20.7 → 18.0 |
| men100 | high | 1 | 2,071 | 1,515 | **-26.9%** | 2,087 → 1,650 | 194 → 164 | 3,217,479 → 1,230,557 | 428 → 351 | 23.1 → 20.7 |
| men200 | high | 2 | 2,620 (2,618–2,623) | 1,884 (1,884–1,884) | **-28.1%** | 2,704 → 2,020 | 199 → 194 | 5,385,685 → 1,961,334 | 428 → 361 | 24.1 → 22.2 |
| castle | high | 2 | 4,271 (4,233–4,309) | 3,248 (3,218–3,279) | **-23.9%** | 4,330 → 3,349 | 255 → 213 | 4,548,069 → 1,550,030 | 427 → 376 | 50.2 → 47.5 |
| towers | high | 2 | 2,165 (2,160–2,170) | 1,786 (1,773–1,799) | **-17.5%** | 2,199 → 1,920 | 190 → 164 | 2,961,134 → 1,250,479 | 541 → 466 | 46.8 → 54.0 |
| collapse | high | 2 | 1,715 (1,697–1,733) | 1,375 (1,349–1,401) | **-19.8%** | 1,761 → 1,717 | 144 → 121 | 1,576,042 → 901,657 | 358 → 289 | 34.3 → 43.2 |
| giants | high | 2 | 1,882 (1,866–1,898) | 1,483 (1,467–1,499) | **-21.2%** | 1,895 → 1,629 | 138 → 100 | 1,298,543 → 825,992 | 358 → 338 | 11.6 → 21.2 |
| fire | high | 1 | 2,019 | 1,537 | **-23.8%** | 2,023 → 1,647 | 160 → 135 | 2,274,797 → 990,986 | 432 → 364 | 14.8 → 13.9 |
| water | high | 1 | 2,403 | 1,799 | **-25.1%** | 2,437 → 2,100 | 247 → 180 | 2,115,909 → 970,894 | 428 → 361 | 12.6 → 11.9 |
| long | high | 1 | 2,083 | 1,629 | **-21.8%** | 2,118 → 1,826 | 235 → 174 | 1,587,390 → 626,964 | 464 → 395 | 29.4 → 20.6 |
| closeup | high | 2 | 2,215 (2,188–2,243) | 1,808 (1,798–1,819) | **-18.4%** | 2,249 → 1,893 | 183 → 136 | 3,050,131 → 1,298,740 | 428 → 429 | 23.1 → 31.7 |
| giantface | high | 2 | 1,624 (1,617–1,631) | 1,621 (1,610–1,631) | **-0.2%** | 1,624 → 1,787 | 125 → 77 | 1,092,171 → 943,572 | 358 → 355 | 11.6 → 23.0 |
| build | high | 1 | 4,085 | 3,186 | **-22.0%** | 4,215 → 3,249 | 222 → 187 | 3,063,141 → 1,455,774 | 406 → 364 | 47.9 → 46.4 |
| men200 | medium | 4 | 2,351 (2,331–2,363) | 1,634 (1,603–1,657) | **-30.5%** | 2,413 → 1,725 | 162 → 164 | 4,863,492 → 1,470,041 | 380 → 252 | 23.4 → 21.2 |
| closeup | medium | 4 | 2,028 (2,017–2,034) | 1,553 (1,540–1,568) | **-23.4%** | 2,092 → 1,614 | 152 → 115 | 2,643,813 → 793,231 | 380 → 245 | 22.4 → 20.7 |
| men200 | low | 2 | 2,300 (2,288–2,312) | 1,551 (1,549–1,552) | **-32.6%** | 2,365 → 1,602 | 152 → 144 | 4,863,472 → 1,417,186 | 361 → 209 | 23.4 → 21.1 |
| castle | low | 2 | 3,409 (3,408–3,410) | 2,711 (2,695–2,726) | **-20.5%** | 3,489 → 2,766 | 130 → 100 | 2,135,223 → 684,467 | 358 → 189 | 45.6 → 44.0 |
| closeup | ultra, main at high | 1 | 2,215 (2,188–2,243) | 2,430 | **+9.7%** | 2,249 → 2,852 | 183 → 134 | 3,050,131 → 2,253,723 | 428 → 633 | 23.1 → 47.4 |

## What to know

- giantface is level with main and not faster, and its first picture is slower. closeup at ultra is slower than main at high, which is main's best. Both show somebody from very near, in finer detail than on main.
- Scenes with one round have no spread to judge a small difference by. Of the scenes with more, no build's rounds lay more than 8% apart.
- Buffers take more than on main in giantface, giants, collapse, closeup and towers at high.
- One of the four rounds of men200 at medium on the overhaul had a single long hitch in the script (the slowest picture took 54 ms of script, against 16–23 ms in the other rounds). Main had none. closeup at medium did not show it again. The cause is not known.
- Main has no page that plays a recording, so its build has one file laid over it: `src/game/view/bench.tsx` of `146e18a8`. Nothing the game draws with is changed.
- Both builds were measured with a copy of `bench.mjs` of `04fd7a5a` that waits a fixed 60 s before the first picture. Without the wait the overhaul's yard was still being got ready while the pictures were counted. `bench.mjs` has since been made to wait for that itself.
- Changed after `04fd7a5a` and not measured here: smoother polished plate, the relief knight's plate drawn as steel, rain marks that follow a piece's own upright, and where the air pass measures slopes.
- Main has since moved on, with the mountain mage among others. None of these scenes shows one.

# Earlier state: 146e18a8

Main `1ed1b8cd` → `146e18a8`, at 960x540, two rounds of 8 pictures a scene, the two builds in turns on one quiet machine.
**All times are software-rendered (SwiftShader).** They compare the two builds with each other and say nothing about frame rates on a graphics card. Calls, triangles and memory are exact.
The raw numbers of every round are in `main-1ed1b8cd.json` and `overhaul-146e18a8.json`. The worst first picture is the mean of the rounds here.

### High

| scene | picture ms, lowest–highest round | change | worst first picture ms | script ms | calls | triangles | textures MB | buffers MB |
|---|---|---|---|---|---|---|---|---|
| empty | 1,167–1,185 → 1,067–1,073 | **-9.0%** | 1,504 → 1,071 (-28.8%) | 4.7 → 3.2 | 92 → 61 | 633,008 → 378,041 (-40.3%) | 342 → 274 (-19.7%) | 7.2 → 7.2 |
| men50 | 1,795–1,873 → 1,556–1,557 | **-15.1%** | 4,845 → 1,710 (-64.7%) | 16.5 → 10.9 | 176 → 142 | 1,987,530 → 874,184 (-56.0%) | 420 → 345 (-17.8%) | 20.7 → 17.9 |
| men100 | 1,996–1,999 → 1,590–1,591 | **-20.4%** | 3,635 → 1,739 (-52.2%) | 14.4 → 10.4 | 194 → 164 | 3,217,479 → 1,150,598 (-64.2%) | 428 → 351 (-18.0%) | 23.1 → 20.7 |
| men200 | 2,632–2,684 → 1,979–2,033 | **-24.5%** | 4,529 → 2,155 (-52.4%) | 29.4 → 17.5 | 199 → 193 | 5,385,685 → 1,761,090 (-67.3%) | 428 → 361 (-15.7%) | 24.1 → 22.2 |
| castle | 4,264–4,293 → 3,907–3,917 | **-8.6%** | 6,240 → 3,992 (-36.0%) | 12.4 → 10.7 | 255 → 213 | 4,548,069 → 1,448,142 (-68.2%) | 427 → 376 (-12.1%) | 50.2 → 47.5 |
| towers | 2,243–2,249 → 1,924–1,928 | **-14.3%** | 3,253 → 2,079 (-36.1%) | 13.5 → 11.4 | 190 → 165 | 2,961,134 → 1,208,029 (-59.2%) | 539 → 466 (-13.7%) | 46.6 → 54.0 |
| collapse | 1,692–1,780 → 1,569–1,583 | **-9.2%** | 2,743 → 1,831 (-33.2%) | 11.6 → 10.7 | 144 → 121 | 1,576,042 → 889,103 (-43.6%) | 358 → 289 (-19.1%) | 34.3 → 43.2 |
| giants | 1,923–1,945 → 1,743–1,765 | **-9.3%** | 2,734 → 1,873 (-31.5%) | 9.0 → 8.5 | 138 → 100 | 1,298,543 → 817,407 (-37.1%) | 358 → 338 (-5.7%) | 11.6 → 21.2 |
| fire | 1,988–1,994 → 1,653–1,733 | **-15.0%** | 4,448 → 1,819 (-59.1%) | 11.4 → 10.6 | 160 → 135 | 2,274,797 → 906,774 (-60.1%) | 432 → 364 (-15.7%) | 14.8 → 13.8 |
| water | 2,364–2,371 → 1,950–1,978 | **-17.0%** | 4,863 → 2,276 (-53.2%) | 8.1 → 7.5 | 247 → 178 | 2,115,909 → 963,468 (-54.5%) | 428 → 361 (-15.7%) | 12.6 → 11.9 |
| long | 1,990–2,019 → 1,750–1,778 | **-12.0%** | 4,760 → 1,973 (-58.6%) | 8.5 → 8.6 | 235 → 174 | 1,587,390 → 615,800 (-61.2%) | 464 → 395 (-14.9%) | 29.4 → 20.6 |
| closeup | 2,201–2,223 → 2,302–2,321 | **+4.5%** | 3,762 → 2,396 (-36.3%) | 15.1 → 11.6 | 183 → 134 | 3,050,131 → 1,284,583 (-57.9%) | 428 → 429 (+0.2%) | 23.1 → 31.7 |
| giantface | 1,656–1,662 → 2,428–2,439 | **+46.7%** | 1,982 → 2,590 (+30.7%) | 9.0 → 6.7 | 125 → 77 | 1,092,171 → 938,739 (-14.0%) | 358 → 355 (-0.9%) | 11.6 → 23.0 |
| build | 3,992–4,050 → 3,849–3,939 | **-3.2%** | 5,487 → 3,942 (-28.2%) | 9.9 → 7.9 | 222 → 187 | 3,063,142 → 1,363,945 (-55.5%) | 403 → 364 (-9.8%) | 47.5 → 46.4 |

### Medium

| scene | picture ms, lowest–highest round | change | worst first picture ms | script ms | calls | triangles | textures MB | buffers MB |
|---|---|---|---|---|---|---|---|---|
| men200 | 2,290–2,317 → 1,677–1,694 | **-26.8%** | 3,634 → 1,697 (-53.3%) | 26.6 → 18.9 | 162 → 169 | 4,863,492 → 1,237,088 (-74.6%) | 380 → 252 (-33.8%) | 23.4 → 21.1 |
| castle | 3,828–3,831 → 3,545–3,589 | **-6.9%** | 5,521 → 3,636 (-34.1%) | 11.6 → 9.9 | 224 → 197 | 3,518,936 → 1,146,914 (-67.4%) | 378 → 233 (-38.4%) | 46.7 → 45.0 |
| closeup | 1,960–2,016 → 1,756–1,814 | **-10.2%** | 3,922 → 1,798 (-54.1%) | 15.4 → 13.9 | 152 → 118 | 2,643,813 → 760,226 (-71.2%) | 380 → 245 (-35.5%) | 22.4 → 20.7 |

### Low

| scene | picture ms, lowest–highest round | change | worst first picture ms | script ms | calls | triangles | textures MB | buffers MB |
|---|---|---|---|---|---|---|---|---|
| men200 | 2,252–2,273 → 1,631–1,641 | **-27.7%** | 3,619 → 1,672 (-53.8%) | 27.7 → 16.0 | 152 → 165 | 4,863,472 → 1,164,525 (-76.1%) | 361 → 209 (-42.2%) | 23.4 → 21.0 |
| castle | 3,446–3,473 → 3,405–3,405 | **-1.6%** | 4,976 → 3,452 (-30.6%) | 10.4 → 9.0 | 130 → 118 | 2,135,223 → 632,775 (-70.4%) | 358 → 189 (-47.2%) | 45.6 → 44.8 |
| closeup | 1,917–1,958 → 1,557–1,567 | **-19.4%** | 3,680 → 1,575 (-57.2%) | 16.2 → 10.4 | 142 → 111 | 2,643,793 → 566,483 (-78.6%) | 361 → 176 (-51.3%) | 22.4 → 15.9 |

### Ultra, against main at high

Main has no ultra. Its rounds at high were taken earlier, not in turns with these.

| scene | picture ms, lowest–highest round | change | worst first picture ms | script ms | calls | triangles | textures MB | buffers MB |
|---|---|---|---|---|---|---|---|---|
| men200 | 2,632–2,684 → 2,333–2,375 | **-11.4%** | 4,529 → 2,731 (-39.7%) | 29.4 → 18.1 | 199 → 199 | 5,385,685 → 2,546,291 (-52.7%) | 428 → 502 (+17.4%) | 24.1 → 26.9 |
| castle | 4,264–4,293 → 4,049–4,094 | **-4.8%** | 6,240 → 4,213 (-32.5%) | 12.4 → 11.6 | 255 → 216 | 4,548,069 → 1,619,757 (-64.4%) | 427 → 496 (+16.0%) | 50.2 → 47.5 |
| closeup | 2,201–2,223 → 3,173–3,237 | **+44.9%** | 3,762 → 3,527 (-6.2%) | 15.1 → 11.6 | 183 → 135 | 3,050,131 → 2,251,001 (-26.2%) | 428 → 633 (+47.9%) | 23.1 → 47.4 |

### What to know about 146e18a8

- Main has no page that plays a recording, so its build has one file laid over it: `src/game/view/bench.tsx` of `146e18a8`. Nothing the game draws with is changed.
- Main has since moved to `89c38ad3` and beyond, with the mountain mage. None of these scenes shows one, so main stays at `1ed1b8cd` here.
- `bench.mjs` of `146e18a8` did not yet hold off the easing of detail on slow machines. The same 8 pictures were counted again with it held off in men200, castle, closeup and giantface at high: every count came out the same.
- Slower than main: `giantface` and `closeup` at high, `closeup` at ultra. Both show people or giants from very near, in finer detail than on main.
- At medium, one round each of men200 and closeup on the overhaul had a single long hitch in the script. The cause is not known.
- Two faults were seen in the pictures of `146e18a8`: a white smear on the strap of the near giant in giantface, and a red glow over blood on the ground marks in men200.
- `main-32cc7f2f.json` is an earlier, separate run. Do not compare its times with these.
