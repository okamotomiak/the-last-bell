// Woodcut portraits of the raiders, for the wave list and the card that introduces each new one.
import type { RaiderType } from '../sim/model.ts';
export const PORTRAITS: RaiderType[] = ['warg', 'zombie', 'orc', 'orcbow', 'troll', 'golem', 'dornak', 'zombear', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew', 'torch', 'sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm', 'powderGoblin', 'siegeGiant', 'necromancer', 'harpy', 'wyvern', 'reliefCavalry', 'giantEagle'];
export const portrait = (type: string) => ((PORTRAITS as string[]).includes(type) ? `/ui/raiders/${type}.webp` : null);
// Painted build icons, one per piece and defender; anything missing falls back to the rendered thumbnail.
export const ICONS = ['rope', 'plans', 'swing', 'grate', 'chute', 'pulley', 'tree', 'swing-stone', 'swing-deck', 'post', 'beam', 'timberWall', 'stone', 'block', 'arch', 'wedge', 'watchtower', 'brace', 'plank', 'steps', 'stairs', 'gate', 'bridge', 'merlon', 'woodCrenels', 'stoneCrenels', 'ballista', 'mangonel', 'volley', 'rocks', 'caltrops', 'pit', 'snare', 'oil', 'logroll', 'archer', 'guard', 'mason', 'pikeman', 'griffinKnight'];
export const painted = (t: string) => (ICONS.includes(t) ? `/ui/icons/${t}.webp` : null);
/** Pictures taken from the pages of the field guide, for what has no drawing above. scripts/guide-pictures.mjs takes them. */
export const SHOTS = ['iron', 'mortar', 'farm', 'lumber', 'quarry', 'house', 'pile', 'barracks', 'store', 'study', 'healer', 'crossbow', 'knight', 'villager', 'warhorse', 'bayHorse', 'griffin', 'catapult', 'trebuchet', 'bolt', 'ram', 'tower', 'ladder', 'wounds', 'morale', 'tiring', 'formations', 'promotions'];
/** The picture of a page in the field guide. */
export const guidePicture = (id: string) => (SHOTS.includes(id) ? `/ui/guide/${id}.webp` : id === 'dog' ? '/ui/icons/shop-dog.webp' : id === 'ladderman' ? portrait('ladder') : painted(id) ?? portrait(id));
