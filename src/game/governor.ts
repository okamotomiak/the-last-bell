// Watches how long pictures take and gives detail up when the machine cannot keep pace, a little at a time.
// First distant models get lighter (ease), which can come back. Then whole presets are given up, then sharpness, and those stay down for the visit:
// building the yard again to try a richer one would itself stall the game.

/** What to do now: nothing, a new ease, one preset lower, or fewer pixels. */
export type Turn = null | { ease: number } | 'preset' | 'pixels';
const SPAN = 2, SLOW = 1 / 38, QUICK = 1 / 52, LEAST = .4;
export class Governor {
  ease = 1;
  private t = 0; private n = 0; private bad = 0; private good = 0; private spent = false;
  /** `raw` is the time since the last picture in seconds, `floor` says the lowest preset is in use already. */
  see(raw: number, floor: boolean): Turn {
    if (!(raw < .5)) return null; // a hidden tab or a stall while loading says nothing about the pace
    this.t += raw; this.n++; if (this.t <= SPAN) return null;
    const mean = this.t / this.n; this.t = this.n = 0;
    this.bad = mean > SLOW ? this.bad + 1 : 0; this.good = mean < QUICK ? this.good + 1 : 0;
    if (this.bad > 0 && this.ease > LEAST) return this.to(this.ease - .3);
    if (this.bad > 2) { this.bad = 0; if (!floor) return 'preset'; if (!this.spent) { this.spent = true; return 'pixels'; } }
    // comes back far more slowly than it goes, or a battle on the edge would swing between the two
    if (this.good > 4 && this.ease < 1) { this.good = 0; return this.to(this.ease + .15); }
    return null;
  }
  private to(v: number) { this.ease = Math.round(Math.min(1, Math.max(LEAST, v)) * 100) / 100; return { ease: this.ease }; }
}
