import type { RaiderType } from './model.ts';
import { hash } from './math.ts';
import { bodyCost, TROOP_COST, type Army } from './armies.ts';

type Ranks = Partial<Record<RaiderType, number>>;
const threats = ['arrows','blades','traps','walls'] as const;
type Threat = typeof threats[number];
export type Observations = {
  entered: Ranks; points: Ranks; stopped: Record<Threat,number>; left: number; right: number;
};
export const observe = (): Observations => ({entered:{},points:{},stopped:{arrows:0,blades:0,traps:0,walls:0},left:0,right:0});
export type Intel = { returns: Ranks; best: RaiderType; threat: Threat; side:'left'|'right'; waves:number };
const valid = (n:unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e8;
function ranks(r?: Ranks) {
  const out: Ranks = {};
  for (const k of Object.keys(TROOP_COST) as RaiderType[]) if (valid(r?.[k])) out[k] = r[k];
  return out;
}
export function readIntel(i?: Intel): Intel | undefined {
  if (!i || !Object.hasOwn(TROOP_COST,i.best) || !threats.includes(i.threat) || !valid(i.waves)) return;
  return {returns:ranks(i.returns),best:i.best,threat:i.threat,side:i.side === 'left'?'left':'right',waves:i.waves};
}
export function readObservations(o?: Observations) {
  const result = observe();
  if (!o) return result;
  result.entered = ranks(o.entered); result.points = ranks(o.points);
  for (const t of threats) if (valid(o.stopped?.[t])) result.stopped[t]=o.stopped[t];
  if (valid(o.left)) result.left=o.left;
  if (valid(o.right)) result.right=o.right;
  return result;
}
export function credit(o: Observations, t: RaiderType, n: number, x: number) {
  o.points[t] = (o.points[t] ?? 0) + n;
  if (x < 0) o.left += n; else o.right += n;
}
export function stopped(o: Observations, by: string) {
  const threat = /^(archer|crossbow|ballista|mangonel)-/.test(by) ? 'arrows' :
    /^(guard|knight|mason)-/.test(by) ? 'blades' : /^(pit|snare|caltrops|oil|logroll|gear|trap|bow|pitch|cart|swing)/.test(by) ? 'traps' : 'walls';
  o.stopped[threat]++;
}
// Compare progress, breaches and casualties per point invested. Smooth small
// samples and decay earlier results so a new defence can change the plan.
export function learn(old: Intel | undefined, o: Observations): Intel | undefined {
  const types = (Object.keys(o.entered) as RaiderType[]).filter(k=>k!=='crew' && o.entered[k]);
  if (!types.length) return old;
  const returns: Ranks = {};
  for (const k of Object.keys(old?.returns ?? {}) as RaiderType[]) returns[k] = old!.returns[k]! * .65;
  for (const k of types) returns[k] = (returns[k]??0) + (o.points[k]??0)/((o.entered[k]!+1)*bodyCost(k));
  const best = (Object.keys(returns) as RaiderType[]).reduce((a,b)=>returns[a]! >= returns[b]! ? a:b);
  const threat = threats.reduce((a,b)=>o.stopped[a]>=o.stopped[b]?a:b);
  if (!o.stopped[threat] && !old) return;
  if (!o.stopped[threat] && old) return {...old,returns,best,waves:old.waves+1};
  return {returns,best,threat,side:o.left>o.right?'left':'right',waves:(old?.waves??0)+1};
}
const counters = {
  classic:{arrows:'shield',blades:'bowman',traps:'ladder',walls:'axeman'},
  fantasy:{arrows:'shield',blades:'bowman',traps:'warg',walls:'orc'},
} as const;
export function counter(i:Intel,army:Army) { return army==='zombies'?'zombie':counters[army][i.threat]; }
export function experiment(types:RaiderType[],seed:number,wave:number) {
  return types[Math.floor(hash(seed, wave+981)*types.length)];
}
// Blend the discretionary budget, leaving the authored introductions,
// engine crews and giant formations protected. Return relative headcounts.
export function adapt(base:Ranks, i:Intel | undefined, army:Army, seed:number, wave:number):Ranks {
  if (!i || army==='zombies') return base;
  const types=(Object.keys(base) as RaiderType[]).filter(k=>base[k]);
  const weights:Ranks={};
  const best=Math.max(.01,...types.map(k=>i.returns[k]??0));
  let total=0;
  for(const k of types) {
    const weight=base[k]! * (1+3*(i.returns[k]??0)/best);
    weights[k]=weight; total+=weight*TROOP_COST[k];
  }
  if(!total)return base;
  for(const k of types) weights[k]=weights[k]!*.60/total;
  const more=(k:RaiderType,f:number)=>{weights[k]=(weights[k]??0)+f/TROOP_COST[k];};
  more(counter(i,army),.25);
  more(experiment(types,seed,wave),.15);
  return weights;
}
