// The siege giant's kilt was scanned as one with his thighs, and the front of it, which hangs a hand and more ahead of them, stood
// out like a cone on every knee he brought forward. A share of the cloth there hangs from his hips instead, and of what is under it, so that nothing shows through.
import * as T from 'three';

/** What the front of the kilt leaves to the hips of the swing of the leg behind it. More than this and his knee comes through. */
const HANGS = .18;
const ss = T.MathUtils.smoothstep;
/** Shares the weights out in place, before `refine` does. Joint 0 is the trunk, 4 and 5 the right leg, 8 and 9 the left. */
export function hangKilt({ attributes: { position: p, _bones: ids, _blend: weights } }: Pick<T.BufferGeometry, 'attributes'>) {
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), share = Math.abs(p.getX(i)) < .2 ? HANGS * ss(p.getZ(i), -.03, .05) * ss(y, .17, .24) * (1 - ss(y, .42, .5)) : 0;
    if (share < .01) continue;
    let slot = -1, least = 0, left = 255; const w = [0, 1, 2, 3].map(k => Math.round(weights.getComponent(i, k) * 255)), leg = w.map((v, k) => v > 0 && [4, 5, 8, 9].includes(ids.getComponent(i, k)));
    for (let k = 0; k < 4; k++) { if (w[k] && ids.getComponent(i, k) === 0) slot = k; if (w[k] < w[least]) least = k; }
    // With all four joints of a corner taken, the hips take the place of the one that has least to say.
    if (slot < 0) { slot = least; w[slot] = 0; leg[slot] = false; ids.setComponent(i, slot, 0); }
    for (let k = 0; k < 4; k++) if (k !== slot) { if (leg[k]) w[k] = Math.round(w[k] * (1 - share)); left -= w[k]; weights.setComponent(i, k, w[k] / 255); }
    weights.setComponent(i, slot, left / 255);
  }
}
