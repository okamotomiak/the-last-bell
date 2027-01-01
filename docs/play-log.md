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

## What each ground asks for

`Ground.purse` in `src/sim/survivalMaps.ts` is what a siege starts with, and `Ground.wage` is what it adds for every wave held. Both are for Normal: Easy and Hard take their usual share. The amount is kept with each wave in the save, so it can be changed at any time.

- `tests/need.lab.ts` puts up a castle for a given sum, fights one raid, and `even()` works out the sum that holds half of them. This is what `wage` was set from.
- `tests/purse.lab.ts` plays whole sieges, buying between the waves. Its players hold about three waves on every ground, so it says much about `purse` and little about `wage`.

Wave 8 on Normal, classic army, 28 raids on each ground and 60 to 76 on the first three. The last but one column is the sum for an even fight as a share of what a player has had by then if every raider went down.

| Ground | Even fight | Share | `wage` |
|---|---|---|---|
| The High Shelf | 2,000 | 98% | 70 |
| The Ford | 1,430 | 77% | |
| Lakeside | 1,470 | 79% | |
| Split Rock | 1,390 | 72% | |
| Old Ruins | 1,380 | 71% | |
| The Orchard | 1,390 | 68% | |
| The Gorge | 1,160 | 62% | |
| The Switchback | 1,140 | 60% | |
| The Old Yard | 900 | 47% | |

Checked on 16 raids that the amounts were not set from, with the castle that a player could have with and without the extra pay:

- The High Shelf held 2 without it, and 5 with 50 or with 70. Much more money does help there: 7 of 12 with 1,900 or 2,400.
- Lakeside held 7 without it, 4 with 20 and 11 with 30. The Ford held 10 without it and 5 with 20. That is luck and not pay, so neither has any.

Each sum is good to about 10%, the first three to 6%. The automatic player is weaker than a person, so compare grounds with each other and do not read the sums as what anybody needs. At wave 12 it runs out of room on the Yard, the Gorge, Lakeside and the Ford before it runs out of credits, so nothing about pay can be read from those four there.

Whole sieges on Hard, eight raids on each ground: 2.0 waves held on average, the least in the Old Ruins (1.3) and the Orchard (1.4), the most on the Ford (3.0). On Easy about six, on Normal about three. Before the third wave `even`, `bows` and `blades` often buy the same things, so on Hard play more seeds and not more plans.
