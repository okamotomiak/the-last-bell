# Survival guide voice handoff

**Pending local task** — Record the Classic wave 2 catapult warning as one ElevenLabs take. The player has a key on their local machine. The Cloud preview uses excerpts from three existing Brannoc recordings while the new take is pending.

## Line to record

> My lord, watch for the catapults! They can lob stones over our front wall. Spread the men out.

Use Brannoc’s voice, Gideon (Rugged, Gravelly & Northern), with a quick, urgent delivery like an adviser speaking to the player before battle. The ElevenLabs voice ID is `q1h5HGdnfVxp4TXTJRNN`, also listed under Brannoc in [the cast manifest](../art/feast/voices-later.json). Compare the tone and level with `public/voice/edrun/brannoc-12ir7x6.mp3`.

## When working locally

1. Use the locally configured ElevenLabs credential for offline generation. Keep it out of source control, client code, browser requests and logs. If unavailable, leave the fallback in place.
2. Generate this line to a scratch MP3. Listen for clipped words and check the volume against the reference. Replace `public/voice/survival/catapult.mp3` with the approved take. Leave the shared campaign recordings alone.
3. In [waveVoice.ts](../src/game/waveVoice.ts), change the transcript for `survival/catapult` to the exact recording and update the provenance comment. Keep the written gameplay advice visible when muted. Update the catapult transcript assertion in [the briefing tests](../tests/survival-brief.test.ts) to match the new line.
4. Run `node --test tests/survival-brief.test.ts`. In a fresh tab with sound and Voices enabled, enter Classic Survival wave 2. Check that the warning plays once, can be stopped and replayed, and stays quiet after returning from the Field Guide. Check again with Voices at zero.
5. Commit the MP3 and transcript together. Mark this task complete and remove the pending reminder from AGENTS.md.

Other warnings use matching shipped lines where available. Keep unmatched advice readable and silent until it has its own recording. Match only public advice so the narration never reveals hidden raiders.
