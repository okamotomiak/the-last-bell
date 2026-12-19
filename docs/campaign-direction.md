# Directing the first five minutes of Edrun

Visual study of [LowkoTV’s opening five minutes](https://youtu.be/d89GfAncong) for [[campaign-act1-script]] and [[campaign-world]]. The comparison uses sampled frames and timed English captions. Times are approximate. Voice timbre, mix levels and exact cut lengths were not measured. The face camera, presenter, player captions and graphics settings discussion are separate from the game.

| Video time | What the game shows |
| --- | --- |
| 0:00–0:35 | An atmospheric city behind an offset menu. |
| 0:36–1:08 | An arriving ship, moving water, then sail detail imply trouble without dialogue. |
| 1:12–2:13 | A regional map, destination, crest and short chapter brief double as loading and a player-controlled start. |
| 2:21–2:41 | A landmark framed through leaves, then people in a market and a low view past a statue. Each shot brings the audience closer to life on the street. |
| 2:51–2:56 | A high view reveals a drill. Foreground weapons frame the first speaker from ground level. |
| 2:56–3:26 | Four dialogue turns in about 30 seconds. A medium close-up, a reverse over the listener’s shoulder, another framed reply and a wide group view. Gold names sit above short pale subtitles. |
| 3:31–3:53 | The camera is high over the same courtyard. Orders appear while the pair keep talking under player control. |
| 4:01–5:00 | The presenter compares graphics options. This section provides no further cutscene example. |

## Five changes for this playtest

| Gap | Reference | Edrun before | Direction |
| --- | --- | --- | --- |
| G1 | Place before exposition | Map cuts directly to a table | Establish Kingsbell in motion, then the bell and the family. Keep the playable relief map and its mission launch. |
| G2 | Characters occupy the frame | Props stand in for speakers | Cast existing 3D figures. Stage faces, listeners, changing eyelines and the cup against warm and cool light. |
| G3 | Alternating scale and direction | Identical views through several exchanges | Cut on a response. Maintain screen direction. Use a slow approach, held reaction, detail and release into a wide. |
| G4 | Performance sets the pace | Several lines at once with a large footer | Time each turn. Keep captions, pause, step, skip, reduced motion and scene replay. Use existing sound settings. |
| G5 | Conversation leads into the objective | Abrupt jump from a page to build tools | Reveal the road, show the number of carts and time to hold, and let Brannoc carry instructions into the yard. |

The bell, two ropes, family rivalry and civilian escape are the visual through-line. All models, locations and dialogue come from The Last Bell. No video frames, character designs, recorded speech or score from the reference are used in the game.

## What changed in the playtest

| Check | What to watch for |
| --- | --- |
| G1 | The first nine seconds move from the hills at dusk into the bell square. A bell high in the frame carries the eye into the hall. |
| G2 | Varen sets his cup down as Teodor finishes his joke. His elbow and wrist follow the cup until it lands. A close-up lighting pass joins the normals where the face textures meet. |
| G3 | The brothers face opposite sides of the frame. A listener’s shoulder stays in view on the reverse. A detail of the king’s cup returns later in the act. The ford exchange was moved to dry ground after checking the waterline. |
| G4 | There are 63 story cues across four missions and Hearth Abbey. Of these, 52 have dialogue. Pause holds the actors and the camera. A failed voice load leaves the subtitles running. Reload resumes at the beginning of the saved line. |
| G5 | The last wide view leads to the playable Postern Gate. Brannoc speaks while the player can place the first post. The five arrival lines yield immediately to a tool choice or a siege start. |

### Voices and assets

All 52 spoken Act I cues play pre-generated ElevenLabs MP3s. Aldwyn uses Elderon, Teodor uses Cassian, Varen uses Valerius, Brannoc uses Gideon, Ilse uses Aurora, Hedda uses Tess, Tam uses Peasant, Mardek uses Severin and the guard uses Jase. [[voices.json]] records each take. Five arrival cues over playable yards retain the original local Kokoro recordings. The game never calls a speech service. A script change gives a line a new filename. Run `node --experimental-strip-types --test tests/campaign-film.test.ts tests/campaign-detail.test.ts` after editing.

The six leads, Hedda, Tam, the guard and the sentry use full source meshes and 2K textures when available on Richer detail. Each set keeps its cast until the cut to another set. Faster detail uses the smaller models. [[speech.json]] contains the 24 Hz lip controls for both live and filmed dialogue. The map miniatures, arrival lines and battle units keep their own rendering and sound. In the fields ending, [[src/game/campaign/horse.js|Teodor leads the horse to Tam]] when the stallion model is available. The camera cuts from the story set to the playable battlefield.

### Review coverage

The opening ran in Chrome from the campaign map to the first live siege with music and dialogue. The other 38 cues were inspected through scene replay using a completed local test save. Checks included a portrait viewport, a short desktop window, skip, pause, voice mute, resume, reduced motion and unavailable audio. This is a staging review. It does not cover a fresh human playthrough of every defense.
