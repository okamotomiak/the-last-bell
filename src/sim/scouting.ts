import type { RaiderType } from './model.ts';
import { bodyCost, MACHINE_COST, TROOP_COST } from './armies.ts';
import type { Asset } from './commander.ts';

type Ranks = Partial<Record<Asset, number>>;
const isMachine = (k: string): k is keyof typeof MACHINE_COST => Object.hasOwn(MACHINE_COST, k);
const known = (k: string) => Object.hasOwn(TROOP_COST, k) || isMachine(k);
const threats = ['arrows','blades','traps','walls'] as const;
type Threat = typeof threats[number];
export type Observations = {
  entered: Ranks; points: Ranks; stopped: Record<Threat,number>; left: number; right: number; /** their captain fell */ fell?: number;
};
export const observe = (): Observations => ({entered:{},points:{},stopped:{arrows:0,blades:0,traps:0,walls:0},left:0,right:0});
export type Intel = { returns: Ranks; best: Asset; threat: Threat; side:'left'|'right'; waves:number; /** which captain leads, counted from 1 */ n?: number; /** the last one fell, and this one has yet to see a raid */ fresh?: true; /** what most of the last raid's money went on, and the harm those did for it */ sent?: { kinds: RaiderType[]; harm: number } };
const valid = (n:unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e8;
function ranks(r?: Ranks) {
  const out: Ranks = {};
  for (const k of [...Object.keys(TROOP_COST), ...Object.keys(MACHINE_COST)] as Asset[]) if (valid(r?.[k])) out[k] = r[k];
  return out;
}
function readSent(s: Intel['sent']) {
  return s && Array.isArray(s.kinds) && s.kinds.length === 2 && s.kinds.every(k => typeof k === 'string' && Object.hasOwn(TROOP_COST, k)) && valid(s.harm) ? {sent:{kinds:[...s.kinds],harm:s.harm}} : {};
}
export function readIntel(i?: Intel): Intel | undefined {
  if (!i || typeof i.best !== 'string' || !known(i.best) || !threats.includes(i.threat) || !valid(i.waves)) return;
  return {returns:ranks(i.returns),best:i.best,threat:i.threat,side:i.side === 'left'?'left':'right',waves:i.waves,...(valid(i.n) && i.n >= 1 && {n:Math.floor(i.n)}),...(i.fresh === true && {fresh:true as const}),...(readSent(i.sent))};
}
export function readObservations(o?: Observations) {
  const result = observe();
  if (!o) return result;
  result.entered = ranks(o.entered); result.points = ranks(o.points);
  for (const t of threats) if (valid(o.stopped?.[t])) result.stopped[t]=o.stopped[t];
  if (valid(o.left)) result.left=o.left;
  if (valid(o.right)) result.right=o.right;
  if (valid(o.fell)) result.fell=o.fell;
  return result;
}
export function credit(o: Observations, t: Asset, n: number, x: number) {
  o.points[t] = (o.points[t] ?? 0) + n;
  if (x < 0) o.left += n; else o.right += n;
}
/** What gets the blame when `by` brings a raider down. `rig`: that piece belongs to a trap, whatever it is made of. */
export const blame = (by: string, rig = false): Threat => /^(archer|crossbow|ballista|mangonel)-/.test(by) ? 'arrows' :
  /^(guard|knight|mason|pikeman|griffinKnight|griffin|reliefCavalry|giantEagle|warhorse)-/.test(by) ? 'blades' : rig || /^(pit|snare|caltrops|oil|logroll|gear|trap|bow|pitch|cart|swing)/.test(by) ? 'traps' : 'walls';
export function stopped(o: Observations, by: string, rig = false) { o.stopped[blame(by, rig)]++; }
// Compare progress, breaches and casualties per point invested. Smooth small
// samples and decay earlier results so a new defence can change the plan.
export function learn(old: Intel | undefined, o: Observations): Intel | undefined {
  const types = (Object.keys(o.entered) as Asset[]).filter(k=>k!=='crew' && o.entered[k]);
  if (!types.length) return old;
  const returns: Ranks = {};
  const fell = !!o.fell, n = (old?.n ?? 1) + Number(fell), lead = {n, ...(fell && {fresh:true as const})};
  for (const k of Object.keys(old?.returns ?? {}) as Asset[]) returns[k] = old!.returns[k]! * .65;
  for (const k of types) returns[k] = (returns[k]??0) + (o.points[k]??0)/((o.entered[k]!+1)*(isMachine(k) ? MACHINE_COST[k] : bodyCost(k)));
  const spent = (k: Asset) => isMachine(k) ? 0 : o.entered[k]! * bodyCost(k), two = types.filter((k): k is RaiderType => !isMachine(k)).sort((a,b)=>spent(b)-spent(a)).slice(0,2);
  const sent = two.length === 2 && !fell ? {kinds:two,harm:two.reduce((s,k)=>s+(o.points[k]??0),0)/(spent(two[0])+spent(two[1]))} : undefined;
  const best = (Object.keys(returns) as Asset[]).reduce((a,b)=>returns[a]! >= returns[b]! ? a:b);
  const threat = threats.reduce((a,b)=>o.stopped[a]>=o.stopped[b]?a:b);
  if (!o.stopped[threat] && !old) return;
  if (!o.stopped[threat] && old) return {...old,fresh:undefined,...lead,sent,returns:fell?{}:returns,best,waves:old.waves+1};
  return {...lead,...(sent && {sent}),returns:fell?{}:returns,best,threat,side:o.left>o.right?'left':'right',waves:(old?.waves??0)+1};
}
