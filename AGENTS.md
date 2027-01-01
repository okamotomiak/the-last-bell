<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## The Last Bell systems

For Edrun, campaign missions, the world map, cinematics, cast, voice, vegetation, water, shared battle systems or asset exports, start with [[docs/campaign-systems|the campaign systems guide]]. It maps the source files, asset rebuilds, tests and Act I save compatibility. Check the current branch and working tree before editing.

## Pending local voice work

When resuming Survival narration on a machine with ElevenLabs access, see [the wave 2 catapult recording handoff](docs/survival-voice.md) for the line, voice, asset path and playback checks.

## Balance and play tests

Every battle a person fights is kept in the play log. Before changing prices, pay or raids, read it with `tools/play-log.ts` and fight those battles again: see [the play log](docs/play-log.md). `tests/purse.lab.ts` and `tests/need.lab.ts` play the Survival maps without anybody.

## The player's saves

`npm run dev` keeps saves as files in `~/The Last Bell Saves`, shared by every checkout and port. When you test, start the server with `BELL_SAVES` set to a scratch folder. A headless or webdriver browser keeps to its own storage, but the app's browser pane does not.
