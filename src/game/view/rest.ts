// While the game is paused and the camera stands still, picture after picture is worked out from the same things. This says when that can be left alone for a moment.

/** Pictures it takes until everything that eases into its place has got there, and how often one is made after that all the same: a model may have come in, or something changed that nobody told us about. */
const SETTLES = 45, AGAIN = 6;
export class Rest {
  private last: unknown[] = []; private n = 0;
  /** True if nothing has changed for long enough. `now` is everything the picture hangs on, always in the same order. An empty list counts as the same as any other empty list. */
  still(now: readonly unknown[], /** there is a reason to go on whatever `now` says */ busy = false): boolean {
    const { last } = this; let same = !busy && last.length === now.length; for (let i = 0; i < now.length; i++) { const a = last[i], b = now[i]; if (same && !Object.is(a, b) && !(Array.isArray(a) && Array.isArray(b) && !a.length && !b.length)) same = false; last[i] = b; } last.length = now.length;
    this.n = same ? this.n + 1 : 0; return this.n >= SETTLES && this.n % AGAIN !== 0;
  }
}
