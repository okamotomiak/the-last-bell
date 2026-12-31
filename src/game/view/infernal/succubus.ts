import { ANIM, HZ } from '../../../sim/tune.ts';
import { usual, type ClipRig, type Look, type Unit } from '../infernalPlay.ts';

/** Ticks a call takes, and how long it then holds its victim. */
const CALL = 75, SPELL = 120, BLOW = 72;
const LEGS = /^(base|hip|knee|foot|toe|gown|panel)/, above = (joint: string) => !LEGS.test(joint);

const unit: Unit = {
  // the clips' own strides times .95, her size in the game
  gaits: [{ clip: 'Walk', stride: 1.235, upTo: 1.5 }, { clip: 'Glide', stride: 2.043, upTo: 2.9 }, { clip: 'Run', stride: 2.755 }],
  acts: { [ANIM.cower]: { clip: 'Crouch', by: 'time' }, [ANIM.push]: { clip: 'Push', by: 'distance', stride: .665 } },
};
const thrusting: Unit = { ...unit, acts: { ...unit.acts, [ANIM.strike]: 'Thrust' } };

/** Now a rake, now a thrust. Which one hangs on the tick the blow began, so it stays the same one throughout, and after it if it killed. */
function thrusts(l: Look): boolean {
  if (l.code === ANIM.strike) {
    const began = (o: Look) => Math.round(o.tick - o.phase * BLOW);
    // the phase stands still in the last ticks of a blow that is broken off, so the beginning is read from its early part
    let from = began(l); if (l.tick > from + 12) { const o = l.before(from + 12); if (o?.code === ANIM.strike) from = began(o); }
    return (from * 2654435761 >>> 0) % 5 < 2;
  }
  const was = l.code === ANIM.move ? l.previous(60) : undefined, blow = was?.code === ANIM.strike ? l.before(Math.round(was.at) - 2) : undefined;
  return blow?.code === ANIM.strike && thrusts(blow);
}

/** From the end of a finished call until the spell is over she keeps her needles closed on it and hauls, whatever her legs do. */
function holding(rig: ClipRig, l: Look) {
  if (l.dead || l.code !== ANIM.move || l.state === 'fallen' || l.state === 'recovering') return;
  const e = l.last('call'), t = e ? l.tick - e.tick - CALL : -1;
  if (!e || t < 0 || t > SPELL) return;
  const a = l.then(e.tick + CALL - 4); if (!a || Math.floor(a[8] + .001) !== ANIM.shoot) return; // it was broken off
  rig.play('Hold', t / HZ, Math.min(1, (SPELL - t) / 24), true, above);
}

export default { ...unit, move(rig, l) { usual(rig, l, thrusts(l) ? thrusting : unit); holding(rig, l); } } satisfies Unit as Unit;
