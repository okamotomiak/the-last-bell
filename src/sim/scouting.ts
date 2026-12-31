import type { RaiderType } from './model.ts';
import { bodyCost, MACHINE_COST, TROOP_COST } from './armies.ts';
import type { Asset } from './commander.ts';

type Ranks = Partial<Record<Asset, number>>;
const isMachine = (k: string): k is keyof typeof MACHINE_COST => Object.hasOwn(MACHINE_COST, k);
const known = (k: string) => Object.hasOwn(TROOP_COST, k) || isMachine(k);
const threats = ['arrows','blades','traps','walls'] as const;
type Threat = typeof threats[number];
export type Observations = {
  entered: Ranks; points: Ranks; stopped: Record<Threat,number>; left: number; right: number; /** their captain fell */ fell?: number; /** where they fell */ falls?: [number,number][];
};
export const observe = (): Observations => ({entered:{},points:{},stopped:{arrows:0,blades:0,traps:0,walls:0},left:0,right:0});
/** A place where most of a raid fell, how many raids running, and how many have stayed clear of it since. */
export type Grave = { x:number; z:number; times:number; quiet:number };
export type Intel = { returns: Ranks; best: Asset; threat: Threat; side:'left'|'right'; waves:number; /** which captain leads, counted from 1 */ n?: number; /** the last one fell, and this one has yet to see a raid */ fresh?: true; /** what most of the last raid's money went on, and the harm those did for it */ sent?: { kinds: RaiderType[]; harm: number }; /** survivors tell this, so it outlives a captain */ graves?: Grave[] };
const valid = (n:unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e8;
function ranks(r?: Ranks) {
  const out: Ranks = {};
  for (const k of [...Object.keys(TROOP_COST), ...Object.keys(MACHINE_COST)] as Asset[]) if (valid(r?.[k])) out[k] = r[k];
  return out;
}
function readSent(s: Intel['sent']) {
  return s && Array.isArray(s.kinds) && s.kinds.length === 2 && s.kinds.every(k => typeof k === 'string' && Object.hasOwn(TROOP_COST, k)) && valid(s.harm) ? {sent:{kinds:[...s.kinds],harm:s.harm}} : {};
}
function readGraves(g: Intel['graves']) {
  const near = (n:unknown): n is number => typeof n === 'number' && Math.abs(n) <= 1e3;
  const ok = Array.isArray(g) ? g.filter(p => p && near(p.x) && near(p.z) && valid(p.times) && valid(p.quiet)).slice(0,3).map(({x,z,times,quiet}) => ({x,z,times,quiet})) : [];
  return ok.length ? {graves:ok} : {};
}
export function readIntel(i?: Intel): Intel | undefined {
  if (!i || typeof i.best !== 'string' || !known(i.best) || !threats.includes(i.threat) || !valid(i.waves)) return;
  return {returns:ranks(i.returns),best:i.best,threat:i.threat,side:i.side === 'left'?'left':'right',waves:i.waves,...(valid(i.n) && i.n >= 1 && {n:Math.floor(i.n)}),...(i.fresh === true && {fresh:true as const}),...(readSent(i.sent)),...(readGraves(i.graves))};
}
export function readObservations(o?: Observations) {
  const result = observe();
  if (!o) return result;
  result.entered = ranks(o.entered); result.points = ranks(o.points);
  for (const t of threats) if (valid(o.stopped?.[t])) result.stopped[t]=o.stopped[t];
  if (valid(o.left)) result.left=o.left;
  if (valid(o.right)) result.right=o.right;
  if (valid(o.fell)) result.fell=o.fell;
  if (Array.isArray(o.falls)) result.falls=o.falls.filter(p=>Array.isArray(p) && p.length === 2 && p.every(n=>Number.isFinite(n) && Math.abs(n) <= 1e3)).slice(0,FALLS);
  return result;
}
export function credit(o: Observations, t: Asset, n: number, x: number) {
  o.points[t] = (o.points[t] ?? 0) + n;
  if (x < 0) o.left += n; else o.right += n;
}
/** What gets the blame when `by` brings a raider down. `rig`: that piece belongs to a trap, whatever it is made of. */
export const blame = (by: string, rig = false): Threat => /^(archer|longbow|crossbow|ballista|mangonel|volley)-/.test(by) ? 'arrows' :
  /^(guard|knight|mason|pikeman|griffinKnight|vanguard|demolitionist|mountainMage|griffin|reliefCavalry|giantEagle|warhorse)-/.test(by) ? 'blades' : rig || /^(pit|snare|caltrops|oil|logroll|gear|trap|bow|pitch|cart|swing)/.test(by) ? 'traps' : 'walls';
export function stopped(o: Observations, by: string, rig = false, at?: [number,number]) {
  o.stopped[blame(by, rig)]++;
  if (at && (o.falls ??= []).length < FALLS) o.falls.push([+at[0].toFixed(1),+at[1].toFixed(1)]);
}
/** Enough of them to tell where a raid died, and no more than a save should hold. */
const FALLS = 240;
/** A place this wide, in metres from its middle, that took at least half of a raid of this many. */
const PLOT = 3.5, FEW = 5;
/** After this many raids that lost hardly anybody there, the place is forgotten. */
const FORGET = 3;
/** Where raids keep dying. The newest place comes first. */
export function bury(old: Grave[] = [], falls: [number,number][] = []): Grave[] {
  const close = (p: [number,number]) => falls.filter(q => Math.hypot(p[0]-q[0],p[1]-q[1]) < PLOT);
  const most = falls.reduce<[number,number][]>((a,p) => { const b = close(p); return b.length > a.length ? b : a; },[]);
  const deadly = falls.length >= FEW && most.length >= falls.length/2, mean = (k: 0|1) => +(most.reduce((s,p)=>s+p[k],0)/most.length).toFixed(1);
  const x = deadly ? mean(0) : 0, z = deadly ? mean(1) : 0, same = deadly ? old.find(g => Math.hypot(g.x-x,g.z-z) < PLOT+1) : undefined;
  const rest = old.filter(g => g !== same).map(g => ({...g,quiet:g.quiet+1})).filter(g => g.quiet < FORGET);
  return [...(deadly ? [{x,z,times:(same?.times ?? 0)+1,quiet:0}] : []),...rest].slice(0,3);
}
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
  const g = bury(old?.graves,o.falls), graves = g.length ? g : undefined;
  if (!o.stopped[threat] && old) return {...old,fresh:undefined,...lead,sent,graves,returns:fell?{}:returns,best,waves:old.waves+1};
  return {...lead,...(sent && {sent}),...(graves && {graves}),returns:fell?{}:returns,best,threat,side:o.left>o.right?'left':'right',waves:(old?.waves??0)+1};
}
