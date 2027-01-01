// The timber wall as it was placed until walkways got a second row of posts. The tuned battles and the castles in them still use it, piece for piece.
import type { Part } from '../src/sim/fortifications.ts';
/** Posts in groups of up to four under one beam, braces leaning on each group's end posts from behind, a deck on each beam if asked. Feet first. */
export function timber(posts: number, braces = true, deck = false): { parts: Part[]; feet: number } {
  const groups = Math.ceil(posts / 4), up: Part[] = [], lean: Part[] = [], top: Part[] = [];
  for (let g = 0, left = posts; g < groups; g++) {
    const k = Math.ceil(left / (groups - g)), cx = (g - (groups - 1) / 2) * 2.52; left -= k;
    for (let i = 0; i < k; i++) up.push(['post', cx + (k > 1 ? -1.05 + (2.1 * i) / (k - 1) : 0), 0]);
    if (braces) for (const x of k > 1 ? [cx - 1.05, cx + 1.05] : [cx]) lean.push(['brace', x, -1.23, 270, 45]);
    top.push(['beam', cx, 0]); if (deck) top.push(['plank', cx, 0]);
  }
  return { parts: [...up, ...lean, ...top], feet: up.length + lean.length };
}
