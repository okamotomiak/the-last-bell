import { add, arr, mul, sub } from './math.ts';
import type { V3 } from './model.ts';
import { directPull } from './cablePhysics.ts';
import type { Link, Body, Simulation } from './sim.ts';
import { HZ } from './tune.ts';

// A swivel transmits a force, not a bending torque. The JS binding does not
// expose joint impulses. Estimate reaction at the less constrained end from
// the change in momentum minus gravity and all measured contact impulses.
// Several pins on one piece share its net reaction. Pure rotation is free.
type Sample = { before: V3; contacts: V3; joints: number; rigid: number };
export class PinLoad {
  private bodies = new Map<Body, Sample>();
  private force = new WeakMap<Link, number>();

  sample(sim: Simulation) {
    const links = sim.links;
    this.bodies.clear();
    for (const l of links)
      if (l.pivot) {
        for (const b of [l.a, l.b])
          if (b && !b.gone && b.rb.isDynamic()) {
            this.bodies.set(b, { before: arr(b.rb.linvel()), contacts: [0, 0, 0], joints: 0, rigid: 0 });
          }
      }
    if (!this.bodies.size) return;
    for (const l of links) {
      const c = l.cable;
      if (c) {
        // Redirects have already applied their impulses when we sample
        // velocity. Direct joints act during the Rapier step instead. Remove
        // their estimated pull before sharing the reaction between pins.
        if (c.via || !c.tension) continue;
        const a = this.bodies.get(c.a.body),
          b = this.bodies.get(c.b.body);
        if (a || b) {
          const force = directPull(sim, c);
          if (a) a.contacts = add(a.contacts, force);
          if (b) b.contacts = sub(b.contacts, force);
        }
        continue;
      }
      for (const b of [l.a, l.b]) {
        const s = b && this.bodies.get(b);
        if (s) {
          s.joints++;
          if (!l.pivot) s.rigid++;
        }
      }
    }
  }
  contact(a: Body | undefined, b: Body | undefined, event: { totalForce(): { x: number; y: number; z: number } }) {
    if (!this.bodies.size) return;
    const x = a && this.bodies.get(a),
      y = b && this.bodies.get(b);
    if (!x && !y) return;
    // Rapier points the event force from collider 1 to collider 2.
    const f = arr(event.totalForce());
    if (x) x.contacts = sub(x.contacts, f);
    if (y) y.contacts = add(y.contacts, f);
  }
  update(l: Link, gravity: number) {
    let best = Infinity,
      sum = 0,
      n = 0;
    for (const b of [l.a, l.b]) {
      if (!b || b.gone) continue;
      const s = this.bodies.get(b);
      if (!s || !s.joints || b.rb.isSleeping()) continue;
      const score = s.joints + s.rigid * 100;
      if (score > best) continue;
      if (score < best) {
        sum = 0;
        n = 0;
        best = score;
      }
      const acc = mul(sub(arr(b.rb.linvel()), s.before), HZ);
      acc[1] += gravity * b.rb.gravityScale();
      sum += Math.hypot(...sub(mul(acc, b.rb.mass()), s.contacts)) / s.joints;
      n++;
    }
    // Average the estimated reaction over the same short impact window
    // as the old gauge. This prevents a solver jitter from shearing a pin.
    if (!n) return; // Sleeping islands keep the last measured reaction.
    const alpha = Math.min(1, 1 / (HZ * 0.08));
    this.force.set(l, this.read(l) * (1 - alpha) + (sum / n) * alpha);
  }
  read(l: Link) {
    return this.force.get(l) ?? 0;
  }
}
