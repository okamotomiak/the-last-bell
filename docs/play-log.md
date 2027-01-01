# The play log

Every battle a person fights is kept, so the game can be balanced from real play and not only from the automatic players in `tests/*.lab.ts`.

## Where it is

- Played with `npm run dev` or the Mac app: one small file for each battle, `play <when>.bell`, in the save folder (`~/The Last Bell Saves`, or `players/<name>` inside it). Each is plain JSON. A new siege does not remove the old ones. **Clear saved data** does.
- Played in a browser from the built game: inside that browser. **Settings → Export play log** puts all of it into one file, `last-bell-play-log.jsonl`.

Nothing is sent anywhere. Do not commit logs: this repository is public.

## What is in it

`src/game/playLog.ts` says what each field means. In short: when, which commit the game was made from, map, difficulty, army, wave, how it ended and why, how long it took in the game and for the player, credits before and after, what rebuilding costs, people lost, what stopped the raiders and what did the harm, and every order. A Survival battle also keeps the whole siege as it went in, which is enough to fight it again exactly.

A battle the player walks out of is kept as `left`. So is one that the game was closed on, with what had happened by then.

## Reading it

```
node --experimental-strip-types tools/play-log.ts                         # the save folder on this computer
node --experimental-strip-types tools/play-log.ts last-bell-play-log.jsonl
node --experimental-strip-types tools/play-log.ts --again 5               # the last 5 battles under the rules of today
```

The first two list each siege wave by wave, then how far each map and difficulty let people come. `--again` fights the same castles against the same raids with the same orders, and says where the end is different now: run it after changing prices, pay or how anybody fights.
