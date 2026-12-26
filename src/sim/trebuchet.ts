// A trebuchet's throw, worked out by the physics engine: a heavy box hung on the short end of a beam, and a stone in a sling on the long end.
// It runs on a bench of its own, a small world with steps short enough for a sling, and hands over the moment the hook lets go.
import type { V3 } from './model.ts';
import { HZ } from './tune.ts';
type R = typeof import('@dimforge/rapier3d-compat').default;

/** The pivot above the ground, the long arm, the short one and the sling, in metres, and how far back the arm is wound. The model is built to these: view/trebuchet.ts. */
export const RIG = { pivot: 3.02, long: 3.46, short: 1.02, sling: 2.54, cocked: -2.41, beam: 260, /** where the pouch lies on the ground */ trough: 0.3 };
/** Kilos in the box, as little and as much as the crew puts in. */
export const LOAD = { min: 3600, max: 12000 };
/** The crew bends the hook to suit the load, so that the stone leaves at about 45 to 60 degrees. */
export const hookFor = (load: number) => 0.1 + (0.28 * (load - 4000)) / 8000;
const SUB = 8;
export interface Cast {
  /** Ticks from the hook being knocked off to the stone leaving, and where and how fast it leaves, ahead and up from the foot of the frame. */
  n: number; at: [number, number]; v: [number, number];
  /** Four numbers for every tick from the start until well after: the arm from upright, the box from plumb, the pouch from the tip, ahead and up. In hundredths. */
  rows: number[];
}
/** One throw. `rows` ticks of it are kept for the picture. */
export function cast(R: R, gravity: number, load: number, stone: number, keep = 0, hook = hookFor(load)): Cast {
  const { pivot, long, short, sling, cocked, beam, trough } = RIG, w = new R.World({ x: 0, y: -gravity, z: 0 }), dt = 1 / HZ / SUB; w.timestep = dt; w.integrationParameters.numSolverIterations = 4;
  const S = Math.sin(cocked), C = Math.cos(cocked), q = { x: Math.sin(cocked / 2), y: 0, z: 0, w: Math.cos(cocked / 2) }, still = { x: 0, y: 0, z: 0, w: 1 };
  const make = (y: number, z: number, kg: number, I: number, rot = still) => w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, y, z).setRotation(rot).setAdditionalMassProperties(kg, { x: 0, y: 0, z: 0 }, { x: I, y: I, z: I }, still).enabledTranslations(false, true, true).enabledRotations(true, false, false).setCanSleep(false));
  const mid = (long - short) / 2, L = long + short, frame = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, pivot, 0));
  const arm = make(pivot + mid * C, mid * S, beam, (beam * L * L) / 12, q), box = make(pivot - short * C - 0.6, -short * S, load, load * 0.11), X = { x: 1, y: 0, z: 0 }, O = { x: 0, y: 0, z: 0 };
  w.createImpulseJoint(R.JointData.revolute(O, { x: 0, y: -mid, z: 0 }, X), frame, arm, true); w.createImpulseJoint(R.JointData.revolute({ x: 0, y: -short - mid, z: 0 }, { x: 0, y: 0.6, z: 0 }, X), arm, box, true); box.setAngularDamping(0.6);
  // the stone lies under the beam, the sling just taut
  const tipY = pivot + long * C, tipZ = long * S, ball = make(trough, tipZ + Math.sqrt(sling * sling - (tipY - trough) ** 2), stone, stone * 0.04); w.createImpulseJoint(R.JointData.rope(sling, { x: 0, y: long - mid, z: 0 }, O), arm, ball, true);
  const angle = (b: typeof arm) => { const r = b.rotation(); return 2 * Math.atan2(r.x, r.w); }, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), rows: number[] = [], out: Cast = { n: 0, at: [0, 0], v: [0, 0], rows };
  const now = () => { const a = angle(arm), p = ball.translation(), ty = pivot + long * Math.cos(a), tz = long * Math.sin(a); return { a, up: p.y - ty, on: p.z - tz }; };
  for (let k = 0; k < 4 * HZ * SUB; k++) {
    if (keep && k % SUB === 0 && rows.length < keep * 4) { const s = now(); rows.push(...[s.a, angle(box), s.on, s.up].map(x => Math.round(x * 100))); }
    if (out.n && rows.length >= keep * 4) break;
    // the ground bears the stone until the sling has it
    const p = ball.translation(), v = ball.linvel(); if (!out.n && p.y <= trough && v.y <= 0) { ball.setTranslation({ x: 0, y: trough, z: p.z }, true); ball.setLinvel({ x: 0, y: gravity * dt, z: v.z }, true); }
    w.step();
    if (out.n) continue; const s = now(), lean = wrap(Math.atan2(s.on, s.up) - s.a); if (s.a < -1.9 || s.up < 0 || lean < -hook) continue;
    const e = ball.translation(), u = ball.linvel(); out.n = Math.max(1, Math.round((k + 1) / SUB)); out.at = [e.z, e.y]; out.v = [u.z, u.y]; ball.setAdditionalMassProperties(12, { x: 0, y: 0, z: 0 }, { x: 0.5, y: 0.5, z: 0.5 }, still, true); arm.setAngularDamping(0.5); ball.setLinearDamping(2);
  }
  w.free(); return out;
}

const tables = new Map<string, { load: number; c: Cast }[]>();
/** What the crew knows of its engine: how a stone of the right weight flies with each load. */
export function table(R: R, gravity: number, stone: number) {
  const key = `${gravity}|${stone}`; let t = tables.get(key);
  if (!t) tables.set(key, t = Array.from({ length: 11 }, (_, i) => { const load = LOAD.min + ((LOAD.max - LOAD.min) * i) / 10; return { load, c: cast(R, gravity, load, stone) }; }));
  return t;
}
