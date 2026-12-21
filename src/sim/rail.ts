// Runs and stops use horizontal metres, heights use the starting deck as
// the datum. The old flatbed settings describe the first span.
import type { Gear } from './fittings.ts';
export type RailSection = { run: number; rise: number };
export type RailPoint = { x: number; y: number; distance: number };
export const metres = (n: number) => +n.toFixed(6);
export const firstRun = (g: Gear) => metres(g.travel! - (g.sections ?? []).reduce((s, r) => s + r.run, 0));
export const startHeight = (g: Gear) => (g.drop ?? 0) + (g.endHeight ?? 0);
export function spans(g: Gear): RailSection[] {
  return [{ run: firstRun(g), rise: -(g.drop ?? 0) }, ...(g.sections ?? [])];
}

/** Half spacing and end allowances for the outer wheels and centre casters. */
export function railSizes(g: Gear, width: number, depth: number) {
  const grade = (g.drop ?? 0) / firstRun(g);
  return {
    offset: .3977 * width / 1.088, outer: .14,
    centre: g.sections ? .34 : grade ? Math.min(depth * .38, .2 / grade) + .1 : .56865 * depth / 1.17 + .12,
  };
}

export function trackIssue(g: Gear) {
  if (g.sections === undefined) return;
  if (
    g.kind !== 'cart' ||
    g.drop === undefined ||
    !Array.isArray(g.sections) ||
    !g.sections.length ||
    g.sections.length > 60
  )
    return 'Invalid rail sections';
  let length = g.travel!,
    height = g.endHeight ?? 0;
  for (const section of g.sections) {
    if (
      !section ||
      !Number.isFinite(section.run) ||
      !Number.isFinite(section.rise) ||
      section.run < 0.5 ||
      Math.abs(section.rise) > section.run * 0.75 + 1e-7
    )
      return 'Keep each rail at least 0.5 m long and within a 75% slope';
    length -= section.run;
    height += section.rise;
    if (height < -1e-6) return 'Raise the preceding rail first. The track would go underground.';
  }
  if (length < 0.1 - 1e-6 || g.drop > length * 0.75 + 1e-6) return 'Leave enough track for the first slope';
}

export function editRails(g: Gear, first: number, sections: RailSection[]): Gear {
  const travel = metres(first + sections.reduce((sum, r) => sum + r.run, 0));
  // An end stop follows extensions. Deliberate intermediate stops stay put.
  const stop = g.stop === g.travel ? travel : Math.min(g.stop!, travel);
  const next = { ...g, travel, stop };
  if (sections.length) next.sections = sections;
  else delete next.sections;
  return next;
}

// Round each internal vertex between two tangency points. Keep straight
// spans exact. The renderer and Rapier use the same short chords on bends.
export function railProfile(g: Gear) {
  const track = spans(g),
    points: RailPoint[] = [{ x: 0, y: 0, distance: 0 }];
  const add = (x: number, y: number) => {
    const p = points[points.length - 1];
    if (x - p.x > 1e-7) points.push({ x, y, distance: p.distance + Math.hypot(x - p.x, y - p.y) });
  };
  let x = 0,
    y = 0;
  const stations: number[] = [];
  track.forEach(({ run, rise }, i) => {
    const count = Math.ceil(run / 3.5);
    for (let j = 0; j < count; j++) stations.push(x + (run * j) / count);
    x += run;
    y += rise;
    const next = track[i + 1];
    if (!next) return add(x, y);
    const a = rise / run,
      b = next.rise / next.run;
    if (Math.abs(a - b) < 1e-7) return;
    const r = Math.min(1, run * 0.32, next.run * 0.32);
    for (let j = 0; j <= 8; j++) {
      const u = j / 8;
      add(x + r * (2 * u - 1), y + r * (b * u * u - a * (1 - u) * (1 - u)));
    }
  });
  stations.push(x);
  const legs = stations.map((at) => railPoint(points, at)).filter((p) => startHeight(g) + p.y >= 0.05 - 1e-6);
  return { points, legs, stations };
}

export const RAIL_RATE = 4;
export function railCost(g: Gear) {
  if (g.kind !== 'cart' || g.drop === undefined) return 0;
  // Round once for the entire track, including its first span.
  return Math.ceil(RAIL_RATE * spans(g).reduce((sum,s)=>sum+Math.hypot(s.run,s.rise),0)-1e-7);
}

export function bayAt(stations: number[], x: number) {
  let i=0;
  while (i+2<stations.length && stations[i+1]<=x) i++;
  return i;
}

// Split visual chords at the trestles without changing the cart solver's tangents.
export function railDeck(g: Gear) {
  const profile=railProfile(g);
  const points=profile.points.slice();
  for (const x of profile.stations.slice(1,-1)) {
    const p=railPoint(profile.points,x);
    if (x-profile.points[p.index].x>1e-6 && profile.points[p.index+1].x-x>1e-6) points.push(p);
  }
  points.sort((a,b)=>a.x-b.x);
  return {...profile,points};
}

// Preserve distance through a bend, including ticks that cross more than
// one chord. Extrapolation at the ends is clamped by the guide's stops.
export function railRun(points: RailPoint[], distance: number) {
  let i = 0;
  while (i + 2 < points.length && points[i + 1].distance < distance) i++;
  const a = points[i],
    b = points[i + 1];
  return a.x + ((distance - a.distance) * (b.x - a.x)) / (b.distance - a.distance);
}

export function railPoint(points: RailPoint[], x: number) {
  let lo = 0,
    hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (hi + lo) >> 1;
    if (points[mid].x <= x) lo = mid;
    else hi = mid;
  }
  const a = points[lo],
    b = points[hi],
    slope = (b.y - a.y) / (b.x - a.x);
  const factor = Math.hypot(1, slope);
  return { x, y: a.y + (x - a.x) * slope, distance: a.distance + (x - a.x) * factor, slope, factor, index: lo };
}
