import type RAPIER from '@dimforge/rapier3d-compat';
import type { InfernalKind } from '../sim/roster.ts';
import { Simulation, type Out } from '../sim/sim.ts';
import { CALM, inRect, type Blueprint, type Scenario, type V3, type Weather } from '../sim/model.ts';
import { HZ, SETTLE } from '../sim/tune.ts';
import { addBuilt, type Recording } from './recording.ts';
import { bench } from './designer.ts';
import { assessTraps, captureTraps, type RaidPattern, type ResetBill } from '../sim/trapRestoration.ts';

// Same engine, contacts and freely moving bodies as a siege. The player
// may direct the raiders' steps, but never overrides the physics.
export const testLimit = 30 * HZ;
export type Snip = { kind: 'cord' | 'rope'|'test'|'open'|'close'|'sever'; id: string; target?:string };
export type Opponent = 'scout' | 'squad' | 'zombies' | 'troll' | 'golem' | 'dornak' | 'zombear' | InfernalKind;
export type TestCommand = { start: Blueprint; scout?: V3; route?: V3[]; opponent?: Opponent; sc?: Scenario; onBench?: boolean } | { steps: number; snip?: Snip };
export type Feedback = { tick: number; data: Out; message?: string; blocked?: boolean; tension: Record<string, number>; /** what a siege would charge to set the trap up again. Sent twice a second, and at the end */ reset?: ResetBill };
/** the assembly a design is tested as. Traps already in the yard are numbered from 1. */
export const TRIAL_RIG = 'rig-0';
export type TestWind = Weather['wind'];

/** Give the draft the same wind loads as a placed assembly. Existing yard
 * pieces keep their own identities. Never change the design or battle weather. */
export function trialRun(draft: Blueprint, wind: TestWind, site?: { bp: Blueprint; sc: Scenario }) {
  const base = site?.bp ?? draft, scenario = site?.sc ?? bench;
  const ids = new Set(draft.pieces.map(p => p.id));
  const pieces = base.pieces.map(p => ids.has(p.id) ? { ...p, assembly: TRIAL_RIG } : p);
  const sc: Scenario = { ...scenario, weather: { ...(scenario.weather ?? CALM), wind: [...wind] } };
  return { bp: { ...base, pieces }, sc };
}

export class DesignTest {
  sim: Simulation;
  start?: V3;
  opponent: Opponent;
  sc: Scenario;
  private readonly route: V3[];
  private readonly onBench: boolean;
  private readonly plan: RaidPattern;
  private billed = -1;
  constructor(R: typeof RAPIER, bp: Blueprint, scout?: V3, opponent: Opponent = 'scout', sc: Scenario = bench, onBench = sc === bench, route: V3[] = []) {
    this.route = route;
    this.onBench = onBench;
    this.opponent = opponent;
    this.sc = sc;
    this.sim = new Simulation(R, structuredClone(bp), sc);
    this.start = scout;
    this.plan = captureTraps({ pieces: bp.pieces.filter((p) => p.assembly === TRIAL_RIG), fastenings: bp.fastenings });
  }
  advance(steps: number, cut?: Snip): Feedback {
    const s = this.sim;
    let message: string | undefined;
    let blocked = false;
    if(cut?.kind==='test')s.machines.tryPart(cut.id);
    else if(cut?.kind==='sever'&&cut.target)s.machines.sever(cut.id,cut.target);
    else if(cut?.kind==='open'||cut?.kind==='close')s.driveGate({id:cut.id,open:cut.kind==='open'});
    else if (cut) {
      const link = s.links.find((q) => q.id === cut.id && q.cable);
      if (!link) message = 'That rope has already gone.';
      else if (cut.kind === 'cord') {
        if (!s.rigging.cutWire(cut.id))
          message = s.bp.fastenings.some((f) => f.id === cut.id && s.isPaid(f))
            ? 'This wire is already open.'
            : 'No tripwire is linked to this rope.';
      } else s.release(link, null, s.flex(link), link.cable?.material==='chain'?'You released the chain.':'You cut the rope.', false, 'manual');
      s.flush();
    }
    for (let i = 0; i < steps && s.tick < testLimit && !s.ended; i++) {
      if (s.tick === SETTLE && this.start) {
        const [x, , z] = this.start;
        // Recheck after gravity has settled the pieces. A loose part may
        // now be occupying what was a clear entry on the drawing grid.
        blocked = !!s.w.intersectionWithShape({ x, y: 0.98, z }, { x: 0, y: 0, z: 0, w: 1 }, new s.R.Capsule(0.62, 0.34));
        if (blocked) message = 'A part fell onto the raider start. Edit and move the start to clear ground.';
        else {
          const type = this.opponent === 'scout' || this.opponent === 'squad' ? 'footman' : this.opponent === 'zombies' ? 'zombie' : this.opponent;
          const enter = (x: number, z: number) => {
            const unit = s.units.recruit(type, x, z);
            if (this.route.length) unit.testRoute = { points: this.route, next: 0 };
          };
          enter(x, z);
          if (this.opponent === 'squad' || this.opponent === 'zombies') {
            for (const [u, v] of [
              [1, 0],
              [-1, 0],
              [-0.5, 0.94],
              [0.5, 0.94],
              [1.5, 0.94],
              [-1.5, 0.94],
              [0, 1.89],
            ]) {
              if (this.onBench ? Math.abs(x + u) > 9.7 || Math.abs(z + v) > 6.9
                : !inRect(this.sc.yard, x + u, z + v) || this.sc.moats?.some((m) => inRect(m, x + u, z + v))) continue;
              if (
                !s.w.intersectionWithShape(
                  { x: x + u, y: 0.98, z: z + v },
                  { x: 0, y: 0, z: 0, w: 1 },
                  new s.R.Capsule(0.62, 0.34),
                )
              )
                enter(x + u, z + v);
            }
          }
        }
      }
      s.step();
    }
    const data = s.drain();
    if (!data.frames.length || data.frames.at(-1)!.tick !== s.tick) {
      s.flush();
      data.frames.push(...s.drain().frames);
    }
    const due = this.plan.pieces.length && (!!cut || s.tick >= testLimit || s.tick - this.billed >= HZ / 2);
    if (due) this.billed = s.tick;
    return {
      ...(due && { reset: assessTraps(this.plan, s.survey())[0] }),
      tick: s.tick,
      blocked,
      data,
      message,
      tension: Object.fromEntries(s.links.filter((q) => q.cable).map((q) => [q.id, s.flex(q)])),
    };
  }
  free() {
    this.sim.free();
  }
}
export function applyTest(rec: Recording, { data }: Feedback, yard = false) {
  // The off-board bell is the scout's navigation target, not a workshop
  // part. Retain slots for frame decoding, hide only its visual assembly.
  for (const b of data.bodies) rec.bodies[b.slot] = !yard && (b.frame || b.kind === 'bell') ? { ...b, died: b.born } : b;
  for (const f of data.frames) {
    if (rec.frames.at(-1)?.tick === f.tick) rec.frames.pop();
    rec.frames.push(f);
  }
  rec.events.push(...data.events);
  rec.notes.push(...data.notes);
  rec.aims.push(...data.aims);
  rec.shots.push(...data.shots);
  rec.wounds!.push(...data.wounds);
  rec.moods!.push(...data.moods);
  rec.winds?.push(...data.winds);
  addBuilt(rec, data.built);
}
