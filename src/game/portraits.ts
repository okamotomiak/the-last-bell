// Woodcut portraits of the raiders, for the wave list and the card that introduces each new one.
import type { RaiderType } from '../sim/model.ts';
export const PORTRAITS: RaiderType[] = ['warg', 'zombie', 'orc', 'orcbow', 'troll', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew', 'torch'];
export const portrait = (type: string) => ((PORTRAITS as string[]).includes(type) ? `/ui/raiders/${type}.webp` : null);
