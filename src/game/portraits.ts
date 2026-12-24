// Woodcut portraits of the raiders, for the wave list and the card that introduces each new one.
import type { RaiderType } from '../sim/model.ts';
export const PORTRAITS: RaiderType[] = ['warg', 'zombie', 'orc', 'orcbow', 'troll', 'golem', 'dornak', 'zombear', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew', 'torch', 'sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm', 'powderGoblin', 'siegeGiant', 'necromancer', 'harpy', 'wyvern', 'reliefCavalry', 'giantEagle'];
export const portrait = (type: string) => ((PORTRAITS as string[]).includes(type) ? `/ui/raiders/${type}.webp` : null);
// Painted build icons, one per piece and defender; anything missing falls back to the rendered thumbnail.
export const ICONS = ['rope', 'plans', 'swing', 'grate', 'chute', 'pulley', 'tree', 'swing-stone', 'swing-deck', 'post', 'beam', 'timberWall', 'stone', 'block', 'arch', 'wedge', 'watchtower', 'brace', 'plank', 'steps', 'stairs', 'gate', 'bridge', 'merlon', 'woodCrenels', 'stoneCrenels', 'ballista', 'mangonel', 'rocks', 'caltrops', 'pit', 'snare', 'oil', 'logroll', 'archer', 'guard', 'mason', 'pikeman', 'griffinKnight'];
export const painted = (t: string) => (ICONS.includes(t) ? `/ui/icons/${t}.webp` : null);
