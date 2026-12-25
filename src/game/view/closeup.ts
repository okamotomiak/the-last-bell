// The detailed models of people, for when one of them stands alone and is looked at from very near. A battle never loads them.
/** Set while the field guide shows a full model. */
export const closeup = { on: false };
/** Who has one, in public/campaign/detail/. Made by art/actors.mjs --cinematic from the same sculpts as the light models. */
export const DETAILED: ReadonlySet<string> = new Set(['archer', 'axeman', 'bowman', 'captain', 'crew', 'crossbow', 'footman', 'goodwife', 'guard', 'knight', 'ladder', 'mason', 'orc', 'shield', 'torch', 'troll', 'villager']);
/** Somebody who asked their browser to save data keeps the light ones. */
export const affordable = () => typeof navigator === 'undefined' || !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
