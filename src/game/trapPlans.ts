import { mechanismLock } from '../sim/unlocks.ts';
import { buildKind, canLift, cordIssue, remapGear } from '../sim/fittings.ts';
import {
  lockedCastle, stopError,
  wheels, FASTEN_COST, SPEC, TOUCH, cutError, aabbHalf, cableError, cleanRig, controlAt, fasteningMembers, groundUnder, hooked, payoutError,
  isKind, isTrap, nextId, nextSet, obb, parseBlueprint, placementError, runError, suspensionError, touch, unitError, wireError,
  isStone, restY, surfaceAt,
  type Blueprint, type FastenKind, type Fastening, type Piece, type Scenario,
} from '../sim/model.ts';
import { buildLock, constructionIssue, type BuildingSupplies } from '../sim/village.ts';
import { NO_HOLD, tie as fasten, within, type Ghost, type Spot } from './editing.ts';
import { load, save, storage } from './storage.ts';

/** Local coordinates, with the cursor between the two suspension posts or at the release timber. */
export interface TrapPlan {
  /** A complete workbench, including disconnected parts and loose cargo. */
  workshop?: true;
  /** Explicit on a new save, including designs made from older stock. */
  resetAfterRaid?: true;
  name: string;
  pieces: Piece[];
  fastenings: Fastening[];
}

// Only created from the active yard. A saved plan can't opt out of the trap
// library's narrower part restrictions by including a flag in its JSON.
export class YardCopy implements TrapPlan {
  name: string;
  pieces: Piece[];
  fastenings: Fastening[];
  /** It stood on something when it was copied, so its posts have no stakes of their own. */
  raised: boolean;
  constructor(pieces: Piece[], fastenings: Fastening[], raised = false) {
    this.raised = raised;
    this.name = pieces.length > 1 ? 'Group × ' + pieces.length : SPEC[pieces[0].kind].name;
    this.pieces = pieces;
    this.fastenings = fastenings;
  }
}

const key = 'trap-plans-v1';
const title = (s: string) => s.trim().slice(0, 40).trimEnd();
const base = (p: Piece) => p.y - aabbHalf(obb(p))[1];
export const trapFoot = (p: Piece) => !p.sling && !p.mounted && Math.abs(base(p)) < TOUCH;
const top = (p: Piece) => p.y + aabbHalf(obb(p))[1];
const eligible = (p: Piece) => !p.fixed && isKind(p.kind) && ['wood', 'stone', 'trap'].includes(SPEC[p.kind].mat);
const round = (n: number) => +n.toFixed(6);
/** What a copied group stands on: its lowest pieces, never a load on ropes or a rack on hooks. */
export const footOf = (pieces: Piece[]) => { const low = pieces.filter(trapFoot); return low.length ? low : [pieces.reduce((a, p) => (base(p) < base(a) ? p : a))]; };
/** Lies across things and may reach out past them. Posts and stones need something under each. */
const laid = (p: Piece) => p.kind === 'beam' || p.kind === 'plank' || p.kind === 'brace' || p.kind === 'wedge';
/** The height a copied group stands at, like a single piece: on whatever is under its feet. Lift below zero goes beneath that. */
function standOn(feet: Piece[], all: Piece[], sc: Scenario, lift: number) {
  const steady = feet.filter(p => p.kind !== 'brace' && p.kind !== 'wedge'), on = steady.length ? steady : feet;
  const highest = (rest: Piece[]) => Math.max(...on.map(p => restY(p, rest, sc.terrain) - aabbHalf(obb(p))[1]));
  let rest = all, floor = highest(rest);
  if (lift < 0) {
    const roof = all.filter(q => !isTrap(q.kind) && Math.abs(top(q) - floor) < 0.04 && on.some(p => highest([]) < floor - 0.04 && restY(p, [q], []) - aabbHalf(obb(p))[1] > floor - 0.04));
    if (roof.length) { const low = Math.min(...roof.map(base)); rest = all.filter(q => top(q) < low - 0.04); floor = highest(rest); }
  }
  return { rest, floor };
}

// Never let a stale id bind to an unrelated piece with the same name in the next yard.
export function validTrapPlan(plan: TrapPlan) {
  if (!plan || typeof plan.name !== 'string' || !title(plan.name) ||
      !Array.isArray(plan.pieces) || !plan.pieces.length || plan.pieces.length > 1200 ||
      !Array.isArray(plan.fastenings) || plan.fastenings.length > 5000) return false;
  const ids = new Map<string, Piece>();
  for (const p of plan.pieces) {
    if (!p || !eligible(p) || p.motion !== undefined || p.inactive || cutError(p) || typeof p.id !== 'string' || !new RegExp('^' + p.kind + '-[0-9]{1,5}$').test(p.id) || ids.has(p.id) ||
        ![p.x, p.y, p.z, p.yaw, p.pitch ?? 0, p.roll ?? 0, p.postHeight ?? 0, p.rise ?? 0].every(Number.isFinite)) return false;
    ids.set(p.id, p);
  }
  if (suspensionError(plan.pieces) || cordIssue(plan.pieces,plan.fastenings)) return false;
  for (const p of plan.pieces) {
    if (p.cargo !== undefined && (p.kind !== 'stone' || !ids.get(p.cargo)?.sling?.deadfall)) return false;
    if (p.sling?.deadfall) {
      if (ids.get(p.sling.left)?.tree || ids.get(p.sling.right)?.tree) return false;
      if (!plan.pieces.some(q => q.cargo === p.id)) return false;
      if (!plan.fastenings.some(f => f?.a === p.id && f.b === 'ground' && f.kind === 'rope')) return false;
    }
  }
  if (plan.workshop && (plan.workshop !== true || plan.pieces.some(p=>p.sling || p.cargo || !['beam','post','plank','merlon','stone','block','wedge','brace','gate','logroll','sand'].includes(p.kind)))) return false;
  if (!plan.workshop && !plan.pieces.some(p => p.gear||p.sling || isTrap(p.kind)) && !plan.fastenings.some(f => f?.rig || f?.cable)) return false;
  return plan.fastenings.every(f => {
    if (!f || !ids.has(f.a) || (f.b !== 'ground' && !ids.has(f.b)) || !Object.hasOwn(FASTEN_COST, f.kind)) return false;
    if (f.hinge !== undefined && (f.hinge !== true || f.kind !== 'iron' || f.pivot || f.cable || f.rig)) return false;
    if (f.pivot !== undefined && (f.pivot !== true || f.kind !== 'iron' || f.cable || f.rig)) return false;
    if (stopError(f, ids.get(f.a))) return false;
    if (ids.get(f.a)?.cargo || ids.get(f.b)?.cargo) return false;
    if (payoutError(f) || (f.cable && cableError(f, plan.pieces))) return false;
    const r = f.rig;
    if (!r) return true;
    if (f.kind !== 'rope' || cleanRig(r)?.threshold !== r.threshold || ![r.dx, r.dz, r.threshold].every(Number.isFinite)) return false;
    if (r.wire && (r.mode !== 'wire' || !Array.isArray(r.wire) || r.wire.length !== 4 || !r.wire.every(Number.isFinite))) return false;
    if (r.lift === undefined && r.weight === undefined) return true;
    return canLift(ids.get(r.lift ?? '')) &&
      ['stone', 'block'].includes(ids.get(r.weight ?? '')?.kind ?? '');
  });
}

/** Follow the load path down. Never flood-fill lateral ties into a neighbouring wall. */
export function extractTrap(bp: Blueprint, selectedId: string, name: string): TrapPlan | null {
  const selected = bp.pieces.find(p => p.id === selectedId);
  if (!selected || !eligible(selected) || !title(name)) return null;
  const members = new Map<string, Piece>();
  const add = (id?: string) => {
    if (!id || id === 'ground') return;
    const p = members.get(id) ?? bp.pieces.find(q => q.id === id);
    if (!p || !eligible(p)) return;
    members.set(id, p);
    return p;
  };
  // Lower posts in a stack and the braces touching its feet also select the swing.
  const supports = (id?: string) => {
    if (!id || !['post', 'brace'].includes(selected.kind)) return false;
    let post = bp.pieces.find(q => q.id === id);
    while (post?.kind === 'post' && !post.fixed && !post.tree) {
      if (post === selected || (selected.kind === 'brace' && touch(obb(selected), obb(post)))) return true;
      const upper: Piece = post;
      post = bp.pieces.find(q => q.kind === 'post' && q.y < upper.y &&
        Math.abs(top(q) - base(upper)) < TOUCH && touch(obb(q), obb(upper)));
    }
    return false;
  };
  const load = bp.pieces.find(p => p.sling && (p.id === selected.cargo || [p.id, p.sling.left, p.sling.right, p.sling.rear].includes(selected.id))) ??
    bp.pieces.find(p => p.sling && [p.sling.left, p.sling.right, p.sling.rear].some(supports));
  const joint = bp.fastenings.find(f => f.cable && fasteningMembers(f).includes(selectedId)) ??
    bp.fastenings.find(f => f.rig && [f.a, f.b, f.rig.lift, f.rig.weight].includes(selectedId));
  let { x, z } = selected;
  if (selected.assembly) {
    // Keep the exact authored group, including disconnected signal targets.
    // A neighbouring foundation does not belong to the saved design.
    for (const p of bp.pieces) if (p.assembly === selected.assembly && !add(p.id)) return null;
  } else if (load?.sling) {
    const left = add(load.sling.left), right = add(load.sling.right);
    if (!left || !right || !add(load.id)) return null;
    x = (left.x + right.x) / 2;
    z = (left.z + right.z) / 2;
  } else if (joint) {
    const timber = add(joint.a);
    if (!timber || (joint.b !== 'ground' && !add(joint.b))) return null;
    x = timber.x;
    z = timber.z;
  } else if (selected.gear) {
    add(selected.id);
  } else if (isTrap(selected.kind)) {
    add(selected.id);
    if (selected.mounted) {
      // Copy just the timbers/masonry carrying the two hooks, never a built-in castle.
      const carriers = bp.pieces.filter(p => eligible(p) && Math.abs(top(p) - base(selected)) < TOUCH);
      if (!hooked(selected, carriers, [])) return null;
      for (const p of carriers) if (!hooked(selected, carriers.filter(q => q !== p), [])) add(p.id);
    }
  } else return null;

  const internal = (f: Fastening) => fasteningMembers(f).every(id => members.has(id));
  // Map iteration also visits newly added feet, latch posts and pulley parts.
  for (const p of members.values()) {
    if (selected.assembly) break;
    if (p.sling) {
      add(p.sling.left);
      add(p.sling.right);
      add(p.sling.rear);
      if (p.sling.deadfall) for (const stone of bp.pieces) if (stone.cargo === p.id) add(stone.id);
    }
    for (const f of bp.fastenings) {
      // Follow authored ropes in either direction, including a pulley selected
      // midway along the cable. Ordinary side ties still stop at the trap.
      if (f.cable && fasteningMembers(f).includes(p.id)) {
        for (const id of fasteningMembers(f)) if (!add(id)) return null;
      }
      if (!f.rig || !internal(f)) continue;
      add(f.rig.lift);
      add(f.rig.weight);
    }
    if (p.sling || p.cargo || p.tree || isTrap(p.kind)) continue;
    for (const q of bp.pieces) {
      if (members.has(q.id) || !eligible(q) || q.sling || q.cargo || q.tree || isTrap(q.kind)) continue;
      const foot = Math.abs(base(p) - top(q)) < TOUCH;
      const brace = p.kind === 'post' && q.kind === 'brace';
      const payload = (p.kind === 'plank' || p.kind === 'beam') && (q.kind === 'stone' || q.kind === 'block') &&
        Math.abs(base(q) - top(p)) < TOUCH;
      if ((foot || brace || payload) && touch(obb(p), obb(q))) members.set(q.id, q);
    }
  }
  if (!members.has(selectedId)) return null;
  const floor = Math.min(...[...members.values()].filter(p => !p.sling && !p.mounted).map(base));
  const pieces = bp.pieces.filter(p => members.has(p.id)).map(p => {
    const copy = { ...p, x: round(p.x - x), y: round(p.y - floor), z: round(p.z - z) };
    delete copy.wear;delete copy.motion;delete copy.assembly;delete copy.group;delete copy.designName;delete copy.inactive;
    if (p.sling) copy.sling = { ...p.sling };
    return copy;
  });
  const fastenings = structuredClone(bp.fastenings.filter(internal));
  const plan: TrapPlan = { name: title(name), pieces, fastenings };
  if (selected.assembly) {
    plan.workshop = true;
    plan.resetAfterRaid = true;
  }
  return validTrapPlan(plan) ? plan : null;
}

export function previewTrap(plan: TrapPlan, at: Pick<Spot, 'x' | 'z' | 'yaw'>, bp: Blueprint, sc: Scenario, supplies?: BuildingSupplies,
    how: { on?: number; lift?: number; kind?: FastenKind } = {}):
    { ghosts: Ghost[]; next: Blueprint; error: string | null; uneven?: { first: number; other: number; rise: number } } {
  const copying = plan instanceof YardCopy;
  if ((!copying && !validTrapPlan(plan)) || ![at.x, at.z, at.yaw].every(Number.isFinite))
    return { ghosts: [], next: bp, error: 'This trap blueprint is incomplete' };
  const a = at.yaw * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const ids = new Map<string, string>();
  const pieces: Piece[] = [];
  for (const p of plan.pieces) {
    const id = nextId(p.kind, [...bp.pieces, ...pieces]);
    ids.set(p.id, id);
    pieces.push({ ...(copying ? structuredClone(p) : p), id, x: round(at.x + p.x * c + p.z * s), z: round(at.z + p.z * c - p.x * s),
      yaw: ((p.yaw + at.yaw) % 360 + 360) % 360 });
  }
  const foot = pieces.find(trapFoot);
  // A completely loose design falls from its drawn height above the
  // surface under its lowest part, even when placed on a raised plateau.
  const datum = foot ?? pieces.reduce((low, p) => base(p) < base(low) ? p : low);
  // A copy goes on what is built there, as a single piece does. A saved trap keeps to the ground.
  const feet = copying ? footOf(pieces) : [], lift = Math.max(0, how.lift ?? 0);
  const stand = copying ? standOn(feet, within(bp.pieces, how.on), sc, how.lift ?? 0) : null;
  const floor = stand ? stand.floor + lift : groundUnder(obb(datum), sc.terrain);
  const aloft = !!stand && floor > groundUnder(obb(datum), sc.terrain) + TOUCH;
  let error = mechanismLock(plan.pieces, sc.survivalWave);
  let uneven;
  for (const p of pieces) {
    if (p.cargo) p.cargo = ids.get(p.cargo)!;
    if (p.sling) {
      const { left, right, rear } = p.sling;
      p.sling = { ...p.sling, left: ids.get(left)!, right: ids.get(right)!, ...(rear && { rear: ids.get(rear)! }) };
    }
    if (!uneven && !aloft && trapFoot(p)) {
      const rise = groundUnder(obb(p), sc.terrain) - floor;
      if (Math.abs(rise) >= TOUCH) {
        uneven = { first: pieces.indexOf(datum), other: pieces.indexOf(p), rise };
        error = 'Move the supports onto level ground';
      }
    }
    p.y = round(p.y + floor);
  }
  const taken = new Set(bp.fastenings.map(f => f.id)), joints=new Map<string,string>();
  const fastenings = plan.fastenings.flatMap(f => {
    const timber = pieces.find(p => p.id === ids.get(f.a))!;
    // Stakes stay behind when the copy goes up on something.
    if (stand && f.b === 'ground' && !f.rig && !f.cable && base(timber) > groundUnder(obb(timber), sc.terrain) + TOUCH) return [];
    const stem = (timber.sling ? 'hold-' : f.cable ? 'cable-' : 'tie-') + timber.id;
    let id = stem;
    for (let i = 2; taken.has(id); i++) id = stem + '-' + i;
    taken.add(id);joints.set(f.id,id);
    const tie: Fastening = { id, a: timber.id, b: f.b === 'ground' ? 'ground' : ids.get(f.b)!, kind: f.kind };
    if (f.pivot) tie.pivot = true;
    if (f.hinge) tie.hinge = true;
    if (f.stops) tie.stops = structuredClone(f.stops);
    if (f.cable) {
      // Attachment points are in each part's local frame, so yaw has already
      // rotated them. Only their parent identifiers change.
      tie.cable = structuredClone(f.cable);
      for (const via of wheels(tie.cable)) via.id = ids.get(via.id)!;
    }
    if (f.rig) {
      const { dx, dz, lift, weight } = f.rig;
      const rig = { ...f.rig, dx: round(dx * c + dz * s), dz: round(dz * c - dx * s) };
      if (lift && weight) { rig.lift = ids.get(lift)!; rig.weight = ids.get(weight)!; }
      if (rig.wire) {
        // Wire endpoints, unlike the rope grips, are world-axis offsets from A.
        const [x1, z1, x2, z2] = rig.wire;
        rig.wire = [round(x1 * c + z1 * s), round(z1 * c - x1 * s),
          round(x2 * c + z2 * s), round(z2 * c - x2 * s)];
        rig.dx = (rig.wire[0] + rig.wire[2]) / 2;
        rig.dz = (rig.wire[1] + rig.wire[3]) / 2;
        error ??= wireError(timber, sc, rig);
      } else {
        if (Math.max(Math.abs(rig.dx), Math.abs(rig.dz)) > 6) error ??= 'Turn the trap to keep its release in reach';
        const [x, , z] = controlAt(timber, sc, rig);
        if (rig.mode !== 'weak' && Math.hypot(x - timber.x - rig.dx, z - timber.z - rig.dz) > 0.001)
          error ??= 'Keep the release inside the build area';
      }
      tie.rig = rig;
    }
    return [tie];
  });
  const managed=(plan.workshop&&plan.resetAfterRaid)||plan.pieces.some(p=>p.gear)||!!(plan.workshop && (plan.pieces.some(p=>p.cut)||plan.fastenings.some(f=>f.cable?.material)));
  const set=nextSet(bp.pieces);
  const rigs = new Map<string, string>();
  const used = new Set(bp.pieces.map(p => p.assembly));
  let serial = 1;
  function newRig(key: string) {
    if (!rigs.has(key)) {
      while (used.has('rig-' + serial)) serial++;
      rigs.set(key, 'rig-' + serial++);
    }
    return rigs.get(key)!;
  }
  for(const p of pieces){
    if(p.gear)p.gear=remapGear(p.gear,ids,joints,([x,y,z])=>[round(x*c+z*s),y,round(z*c-x*s)]);
    delete p.motion; delete p.inactive; delete p.group;
    if (copying) {
      // Player groups can contain several independently resettable traps.
      if (p.assembly) p.assembly = newRig(p.assembly);
      if (pieces.length > 1) p.group = set;
    } else if (managed) {
      p.assembly = newRig('plan'); p.designName = title(plan.name);
    } else {
      delete p.assembly; delete p.designName;
      if (pieces.length > 1) p.group = set;
    }
  }
  if ((lockedCastle(sc) || bp.pieces.some(p => p.fixed)) && fastenings.length) error ??= 'No new fastenings in this castle';
  // Reuse import rules for allowed parts, suspension geometry and physical fastening contacts.
  if (!error) {
    try {
      parseBlueprint({ version: 2, scenario: sc.id, scenarioVersion: sc.version, seed: sc.seed, pieces, fastenings }, { [sc.id]: sc });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Invalid trap blueprint';
    }
  }
  if (stand) {
    // Tied to what it now stands on or against. Traps keep just the ties they were drawn with.
    const own = new Set(pieces.map(p => p.id)), all = [...bp.pieces, ...pieces];
    const trap = pieces.some(p => p.assembly || p.sling || p.cargo || p.gear), fixed = lockedCastle(sc) || bp.pieces.some(p => p.fixed);
    const ties = error || trap || fixed ? [] : fasten([...own], all, [...bp.fastenings, ...fastenings], sc, how.kind ?? 'rope')
      .filter(f => (f.b === 'ground' ? (plan as YardCopy).raised : own.has(f.a) !== own.has(f.b)));
    if (aloft || lift) {
      const held = new Set(ties.filter(f => f.b !== 'ground').map(f => (own.has(f.a) ? f.a : f.b)));
      if (!lift) for (const p of feet) if (Math.abs(restY(p, stand.rest, sc.terrain) - p.y) < 0.04) held.add(p.id);
      const joined = new Set(held);
      for (const id of joined) for (const f of fastenings) if (!f.cable && !f.rig && f.b !== 'ground') { if (f.a === id) joined.add(f.b); if (f.b === id) joined.add(f.a); }
      if (!feet.every(p => (laid(p) ? joined : held).has(p.id))) error ??= lift ? NO_HOLD : 'Part of the group has nothing under it';
      if (!lift && feet.some(p => isStone(p.kind) && base(p) - surfaceAt(p.x, p.z, stand.rest, sc.terrain) > 0.04)) error ??= 'Part of the base hangs over the edge';
    }
    fastenings.push(...ties);
  }
  const next = { ...bp, pieces: [...bp.pieces, ...pieces], fastenings: [...bp.fastenings, ...fastenings] };
  for (const p of pieces) error ??= placementError(p, p.mounted ? next.pieces : bp.pieces, sc, bp.rubble);
  for (const u of bp.units) error ??= unitError(u, pieces, [], sc);
  if (supplies) error ??= constructionIssue({pieces, fastenings}, supplies);
  else if (sc.village) error ??= planIssue(plan, sc);
  error ??= runError(next, sc);
  return { ghosts: pieces.map(piece => ({ piece, error })), next: error ? bp : next, error, uneven };
}

/** Why this yard will not take the plan at all, whatever it costs or wherever it stands. */
export function planIssue(plan: TrapPlan, sc: Scenario, supplies?: BuildingSupplies | null): string | null {
  if (plan.pieces.some(p => !sc.allowed.includes(buildKind(p))) || (lockedCastle(sc) && plan.fastenings.length))
    return 'Unavailable in this yard';
  const issue = mechanismLock(plan.pieces, sc.survivalWave);
  if (issue) return issue;
  const village = supplies ?? sc.village;
  const lock = village && buildLock(plan, village.known);
  return lock ? 'Needs ' + lock.name + ' in Ideas' : null;
}

export async function loadTrapPlans(): Promise<TrapPlan[]> {
  const saved = await load<TrapPlan[]>(key);
  return Array.isArray(saved) ? saved.filter(validTrapPlan) : [];
}

// Serialise read/modify/write so two quick saves cannot overwrite one another.
let writing = Promise.resolve(true);
function change(name: string, plan?: TrapPlan): Promise<boolean> {
  const update = async () => {
    const plans = await loadTrapPlans();
    if (!storage.usable) return false;
    const kept = plans.filter(p => p.name.toLowerCase() !== name.toLowerCase());
    if (plan) kept.unshift(plan);
    return (await save(key, kept)) !== undefined;
  };
  writing = writing.then(update, update);
  return writing;
}
export async function saveTrapPlan(plan: TrapPlan): Promise<boolean> {
  if (!validTrapPlan(plan)) return false;
  const name = title(plan.name);
  return change(name, { ...plan, name });
}
export async function deleteTrapPlan(name: string): Promise<boolean> {
  return !!title(name) && change(title(name));
}
