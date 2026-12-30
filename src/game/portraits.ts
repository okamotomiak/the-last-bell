// Woodcut portraits of the raiders, for the wave list and the card that introduces each new one.
import { isKind } from '../sim/model.ts';
import { fittings } from '../sim/fittings.ts';
import { FIGHTERS } from '../sim/roster.ts';
import type { Army } from '../sim/armies.ts';
import type { Style } from '../sim/commander.ts';
import type { RaiderType } from '../sim/model.ts';
// Commanders can be off the field. Their likeness follows the army and tactics, independent of which troops spawn.
export const commanderPortrait = (army: Exclude<Army, 'zombies'>, style: Style) => `/ui/commanders/${army}-${style}.webp`;

export const PORTRAITS: RaiderType[] = ['warg', 'zombie', 'orc', 'orcbow', 'troll', 'golem', 'dornak', 'zombear', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'crew', 'torch', 'sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm', 'powderGoblin', 'siegeGiant', 'necromancer', 'harpy', 'wyvern', 'reliefCavalry', 'giantEagle'];
export const portrait = (type: string) => ((PORTRAITS as string[]).includes(type) ? `/ui/raiders/${type}.webp` : null);
// Small portraits share the same crop across the dock, guide and inspectors.
const toolbarUnits = new Set<string>([...FIGHTERS, 'reliefCavalry', 'giantEagle']);
export const unitPortrait = (type: string) => toolbarUnits.has(type) ? `/ui/units/${type}.webp` : null;
// The build dock and recent tools share one woodcut per placeable kind.
const vesselIcon = (kind: string) => ['powderKeg','brazier','smokePot'].includes(kind) ? '/ui/icons/shop-' + kind + '.webp' : null;
export const fittingPicture = (kind: string) => '/ui/icons/shop-' + kind + '.webp';
export const buildPicture = (kind: string) => vesselIcon(kind) ?? unitPortrait(kind) ?? `/ui/build/${kind}.webp`;
// Designer names predate the split between a round log and a sawn beam.
// Keep the saved tool keys intact and translate at the artwork boundary.
const workshopArt: Record<string, string> = {
  beam: 'log', sawn: 'beam', merlon: 'panel', link: 'fasten', ring: 'fasten', entry: 'footman',
};
export const workshopWoodcut = (tool: string) => workshopArt[tool] ?? tool;
// Painted build icons, one per piece and defender; anything missing falls back to the rendered thumbnail.
export const ICONS = ['moat', 'rope', 'plans', 'swing', 'grate', 'chute', 'pulley', 'tree', 'swing-stone', 'swing-deck', 'post', 'beam', 'timberWall', 'stone', 'block', 'arch', 'roof', 'hoarding', 'platform', 'wedge', 'watchtower', 'brace', 'plank', 'steps', 'stairs', 'gate', 'bridge', 'merlon', 'woodCrenels', 'stoneCrenels', 'ballista', 'mangonel', 'volley', 'rocks', 'caltrops', 'pit', 'snare', 'oil', 'logroll', 'sand', 'archer', 'guard', 'mason', 'pikeman', 'griffinKnight'];
export const painted = (t: string) => (ICONS.includes(t) ? `/ui/icons/${t}.webp` : null);
/** Pictures taken from the pages of the field guide, for what has no drawing above. scripts/guide-pictures.mjs takes them. */
export const SHOTS = ['iron', 'mortar', 'farm', 'lumber', 'quarry', 'house', 'pile', 'barracks', 'store', 'study', 'healer', 'crossbow', 'knight', 'villager', 'warhorse', 'bayHorse', 'griffin', 'catapult', 'trebuchet', 'bolt', 'raidVolley', 'ram', 'tower', 'bastion', 'ladder', 'wounds', 'morale', 'tiring', 'formations', 'promotions', 'hinge', 'ring', 'tackle', 'spikes', 'vanguard', 'demolitionist'];
/** The picture of a page in the field guide. */
/** Pages about the Trap designer show the picture of the button there. */
const BUTTONS: Record<string, string> = { ...Object.fromEntries([...Object.keys(fittings), 'signal', 'chain'].map((k) => [k, 'shop-' + k])), wire: 'tripwire', pulley: 'pulley' };
export function subjectPicture(kind: string) {
  if (kind === 'catapult') return '/ui/build/catapult.svg';
  return isKind(kind) ? buildPicture(kind) : unitPortrait(kind) ?? portrait(kind);
}

export function guidePicture(id: string) {
  // A ladder and its carrier are separate guide entries.
  if (id === 'ladder') return '/ui/guide/ladder.webp';
  return subjectPicture(id === 'ladderman' ? 'ladder' : id) ?? vesselIcon(id)
    ?? (SHOTS.includes(id) ? `/ui/guide/${id}.webp` : BUTTONS[id] ? `/ui/icons/${BUTTONS[id]}.webp` : painted(id));
}
