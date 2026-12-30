// Most stamps are the same from one picture to the next: a wall that stands, a tree, a tent. Only what is different goes to the graphics card again,
// and a buffer that did not change keeps its version, by which shadowCache.ts knows that its shadows still hold.
import type { BufferAttribute } from 'three';

/** What was last handed over from one buffer. */
export class Sent {
  private was?: Float32Array;
  /** Hands over what changed among the first `count` items. False when nothing did. */
  send(a: BufferAttribute, count: number): boolean {
    const now = a.array as Float32Array, n = count * a.itemSize; let lo = 0, hi = n - 1;
    if (!this.was || this.was.length !== now.length) this.was = now.slice(); // never drawn from yet, so all of it goes
    else {
      const was = this.was; while (lo < n && was[lo] === now[lo]) lo++; if (lo === n) return false;
      while (was[hi] === now[hi]) hi--;
      was.set(now.subarray(lo, hi + 1), lo);
    }
    // A mesh out of sight has not taken its last change yet. Both are due then.
    for (const r of a.updateRanges) { lo = Math.min(lo, r.start); hi = Math.max(hi, r.start + r.count - 1); }
    a.clearUpdateRanges(); a.addUpdateRange(lo, hi - lo + 1); a.needsUpdate = true; return true;
  }
}
