import { canEquip, equipment } from './equipment.ts';
import { assignWork, type Trade, type Worker, type Workplace } from './staffing.ts';
import { affinity, JOBS, levelOf, paceOf, practise, REMEMBER, remember, RESERVE, TRADES, TRAINING, villager, withinArea, workArea, type Job, type VillageOrder, type WorkRow } from './villagers.ts';
import { Rescue } from './rescue.ts';
import { VillageMilitia } from './villageMilitia.ts';
import { fills } from './shards.ts';
import { ENGINE_LIMIT, joining } from './armies.ts';
// The Long Siege while it runs: stores, villagers, buildings, ideas and the waves that never stop.
// It also keeps a long run light, by carting rubble away and by starting a fresh recording now and then.
import { rearm } from './demolition.ts';
import { captureTraps, assessTraps, selectRigs, resetPieces, resetTotal, type Pattern, type ResetBill } from './trapRestoration.ts';
import { animal, canLift, cordIssue,pruneCords } from './fittings.ts';
import { RISE, riseShare, cableError, fasteningKey, wheels, fasteningMembers, wireError, suspensionError, SPEC, sizeOf, postShare, isBow, isBuilding, isTrap, isWreck, label, placementError, type BuildingKind, type Kind, type Piece, type RaiderType, type UnitKind, type Unit, type V3 } from './model.ts';
import { add as plus, axisQ, dist, hash, mul, qinv, qmul, rot, sub, v } from './math.ts';
import { rebuildBatches, throwsFire } from './survival.ts';
import { ANIM, HZ, ropeKey, type Command, type RopeEdit } from './tune.ts';
import { call, saved, type Call } from './saddle.ts';
import { comingWith, isTower, tallFor } from './belfry.ts';
import { hireCount, lockedCastle, raidBodies, GARRISON, rolls, cleanRig, knotAt } from './model.ts';
import { cableFor } from './cablePhysics.ts';
import { isPiece, isWooden, type Body, type Simulation } from './sim.ts';
import { able, type Person } from './units.ts';
import { aboard } from './dornak.ts';
import { CELLS, type CutKind } from './ruinCells.ts';
import { LOOSE, RUIN_SHARE, RUINS, ruinMass, ruinOf, type RuinName } from './ruins.ts';
import { march, standing } from './defenders.ts';
import { bodyKind, limpOf, gripOf } from './wounds.ts';
import { learn, observe } from './scouting.ts';
import { chief, decoys, FEINT, feints, scout, shunned } from './commander.ts';
import { specialize } from './veterans.ts';
import { add, HOUSE_UPGRADE, houseRoom, trainingPrice, forecast, holds, stageOf, yieldOf, SCAR_LIMIT, type Scar, ARMS, LINE, BASE, GOODS, PRICE, SITE, TIE, gapAfter, buildLock, lockOf, tiePrice, materialPrice, priceOf, short, tieLock, times, waveOf, IDEAS, HELP, open, type Good, type Ledger, type Price, type Village, type Wave } from './village.ts';

interface Place { b: Body; kind: BuildingKind; staff: Person[]; /** wear at the last look, to tell what burnt or broke since */ was: number; /** a barracks: the villager on the way to their gear, or putting it on */ recruit?: Person | null }
/** Its own parts fall into and out of a broken building, which is a solid block to everything else. */
const HOUSE = 0x0200ffff, INSIDE = 0xfffffdff;
/** What the first and the second stage take from a building that has neither roof nor walls. */
const LOST: Partial<Record<BuildingKind, [string, string]>> = { quarry: ['the arm of its crane', 'its crane'], farm: ['its fence', 'half its beds'], pile: ['its rack', 'half its floor'], barracks: ['its battlements', 'its upper floor'] };
const REFUND = 0.5, GRACE = 10 * HZ, ALARM = 4 * HZ;
/** Most raiders on their feet at once. The rest of a wave waits its turn. */

export class Realm {
  sim: Simulation; s: Village; places = new Map<string, Place>(); hiding = false;
  /** Tick something was bought, for a full refund while the paint is wet. */
  private bought = new Map<string, number>(); private danger = -9999; private still = new Map<Body, number>(); private queue: { type: RaiderType; tough: number; /** waits for the second attack */ real?: true }[] = []; /** a wave that attacks twice: the side of the loud attack, and the tick of the other */ private show?: { side: 'left' | 'right'; at: number }; private coming: Wave; private since = 0;
  /** What changed in the yard since the last survey went out. */
  dirty = true; private sent = -99;
  jams = new Map<string, { debris: string; clearing: boolean }>();
  private warned = new WeakMap<Body, number>();
  private traffic = new Map<number, number>();
  private pausedSites: Record<string, string> = {};
  private tasks = new Map<Person, { kind: 'clear' | 'repair'; b: Body; progress: number }>();
  private wet = -1;
  constructor(sim: Simulation, s: Village) {
    this.sim = sim; this.s = structuredClone(s); this.s.repairs ??= {}; this.s.scars ??= []; this.coming = waveOf(s.seed, s.wave + 1, s.level, s.army, s.intel, s.scouted, s.merciless);
    for (const p of sim.bp.pieces) if (isBuilding(p.kind)) this.found(p, this.s.sites[p.id]?.done ?? 1);
  }
  /** People who were in the yard when it was saved come back where they stood. Runs once everything else exists. */
  wake() {
    const S = this.sim; this.repeatScars();
    if (this.s.spills) {
      const casks = this.s.raidPattern?.pieces ?? S.bp.pieces;
      for (const spill of this.s.spills) {
        const cask = casks.find(p => p.id === spill.cask && p.gear?.kind === 'pitch');
        if (cask) S.traps.restoreSpill(cask,spill);
      }
      delete this.s.spills;
    }
    if (this.s.waiting) {
      // Older saves stored queued zombies as individual raiders with a health bonus.
      for (const rank of this.s.waiting) {
        if (rank.type === 'zombie' && this.s.army === 'zombies') this.s.zombieReserve = (this.s.zombieReserve ?? 0) + 1;
        else this.queue.push(rank);
      }
      delete this.s.waiting;
    }
    for(const key of this.s.raidPattern?.released??[])S.openedCatches.add(key);
    if(this.s.raidPattern)this.raidIds=new Set(this.s.raidPattern.pieces.map(p=>p.id));
    for (const p of this.places.values()) this.resize(p.b);
    for (const b of S.bodies) if (ruinOf(b.wreckPart) || b.shifted && [...this.places.values()].some(p => p.b.wear >= 0.55 && this.within(p.b, S.pos(b)) && S.pos(b)[1] < S.pos(p.b)[1] - p.b.dims[1] * (stageOf(p.b.wear) === 1 ? -0.14 : 0.18))) b.col.setCollisionGroups(INSIDE);
    for (const r of this.s.raid) {
      const u = S.units.recruit(r.type, r.x, r.z, undefined, r.crew, r.carriage);
      u.hp = Math.max(1, Math.min(u.maxHp, r.hp));
      if (r.cap) { u.cap = r.cap; u.pose = ANIM.capture; }
      if (r.type === 'soulReaper' && r.souls) {
        u.mem.souls = r.souls;
        S.emit('infernal', u.id, 'Souls in the lantern', S.units.at(u), { infernal: 'soul', power: r.souls });
      }
    }
    for (const m of this.s.machines) {
      const e = S.engines.bring(m.type, m.x, m.z, false, m.crew, m.garrison, m.hot === true || undefined, isTower(m.type) ? m.storeys : undefined);
      if (m.haul !== undefined && Number.isFinite(m.haul) && m.haul > S.s.build.z1 && m.haul < m.z) e.haul = m.haul;
      e.hp = Math.min(e.maxHp, Math.max(0.5, m.hp)); e.b.hp = e.hp / e.maxHp; S.engines.missing(e, m.lost ?? 0);
    }
    this.s.raid = []; this.s.machines = [];
    if (this.s.scouting) { S.study = this.s.scouting; delete this.s.scouting; }
    for (const u of S.units.home) if (u.type !== 'villager' && this.knows('armour')) { const hp = u.hp; this.pad(u); u.hp = hp; } // what was saved already counts the coat
    for (const u of this.villagers) this.person(u);
    // Claim trainees before the alarm can pick them for the temporary watch.
    for (const p of this.places.values()) {
      const site = this.s.sites[p.b.id];
      if (p.kind !== 'barracks' || !site.trainee) continue;
      const u = S.units.find(site.trainee);
      delete site.trainee;
      if (!u || u.type !== 'villager' || u.mem.arms || !site.queue?.length) continue;
      p.recruit = u;
      u.mem.arms = p.b.id;
      if (site.left !== undefined && this.usable(p) && p.b.fire < .1) this.goIn(u, p.b);
    }
    for (const u of S.units.home) if (this.s.aidPosts?.includes(u.id)) u.mem.sent = 1;
    delete this.s.aidPosts;
    if (this.s.alarm && this.s.alarm !== 'auto') this.watch();
    // Let people settle on the navigation mesh before the first regular assignment.
  }
  knows(id: string) { return this.s.known.includes(id); }
  private pad(u: Person) { if (u.mem.padded) return; u.mem.padded = 1; u.maxHp++; u.hp++; }
  get villagers() { return this.sim.units.list.filter(u => u.type === 'villager' && !u.b.gone && u.state !== 'down'); }
  get people() { return this.sim.units.list.filter(u => u.side === 'home' && !u.b.animal && !u.b.gone && u.state !== 'down').length; }
  private whole(kind: BuildingKind) { let n = 0; for (const p of this.places.values()) if (p.kind === kind && this.usable(p)) n++; return n; }
  get room() {
    let n = BASE.room;
    const lofts = this.knows('lofts');
    for (const p of this.places.values()) if (p.kind === 'house' && this.usable(p))
      n += houseRoom(this.s.sites[p.b.id], lofts);
    return n;
  }
  get cap() { let n = 0; for (const p of this.places.values()) if (this.usable(p)) n += holds(p.kind); return n || BASE.bare; }
  /** What part of all goods lies here. They are spread over the stockpiles by size. */
  private part(p: Place) { let n = 0; for (const o of this.places.values()) if (this.s.sites[o.b.id].done >= 1) n += holds(o.kind); return holds(p.kind) / Math.max(1, n); }
  /** Goods burn and break with what they lie on, bit by bit. */
  private spoil(p: Place, wear: number) {
    const d = Math.max(0, wear - p.was) * this.part(p); p.was = wear; if (!d || !holds(p.kind)) return; const gone = GOODS.map(g => { const n = this.s.stock[g] * d; this.s.stock[g] -= n; return [g, Math.round(n)] as const; }).filter(x => x[1]); this.dirty = true;
    if (gone.length && gone.reduce((n, x) => n + x[1], 0) >= 5) this.sim.emit('lost', p.b.id, `Lost ${gone.map(([g, n]) => `${n} ${g}`).join(', ')} with ${label(p.b.id)}`, this.sim.pos(p.b));
  }

  // ---- villagers and orders ----
  readonly militia = new VillageMilitia();
  readonly rescue = new Rescue();
  private person(u: Person) {
    const key = u.b.nameId ?? u.id;
    return (this.s.folk ??= {})[key] ??= villager(this.s.seed, key, this.s.wave);
  }
  private priority(u: Person, job: Job) { return this.person(u).priority[job] ?? 'auto'; }
  inZone([x, , z]: V3) { return withinArea(this.s.area, x, z); }
  rescueDone(helper: Person, patient: Person) {
    this.heal(patient, 1);
    remember(this.person(helper), this.s.wave, 'helped', { other: patient.b.nameId ?? patient.id });
    if (patient.type === 'villager' || this.s.folk?.[patient.b.nameId ?? patient.id])
      remember(this.person(patient), this.s.wave, 'rescued', { other: helper.b.nameId ?? helper.id });
  }
  injured(u: Person) {
    const s = this.s, key = u.b.nameId ?? u.id;
    if (u.side === 'home' && s.treated) delete s.treated[u.id];
    if (u.side !== 'home' || (u.type !== 'villager' && !s.folk?.[key])) return;
    remember(this.person(u), s.wave, u.hp > 0 ? 'hurt' : 'fell');
    if (u.hp <= 0) {
      const lost = s.fallen ??= [];
      lost.push(key);
      if (lost.length > REMEMBER) delete s.folk![lost.shift()!];
      this.dirty = true;
    }
  }
  private villageOrder(c: VillageOrder) {
    const s = this.s;
    if (this.sim.result) return;
    switch (c.type) {
      case 'autoWork':
      case 'priority': {
        const u = this.villagers.find(v => v.id === c.id);
        if (!u) return;
        const v = this.person(u);
        if (c.type === 'autoWork') v.priority = {};
        else if (!JOBS.includes(c.job)) return;
        else if (c.value === 'auto') delete v.priority[c.job];
        else if (c.value === 'prefer' || c.value === 'never') v.priority[c.job] = c.value;
        break;
      }
      case 'area': {
        const area = workArea(c.area ?? undefined, this.sim.s.build);
        if (c.area && !area) return this.no('Mark at least one metre each way');
        s.area = area;
        break;
      }
      case 'alarm':
        if (!['auto', 'shelter', 'rally'].includes(c.mode)) return;
        s.alarm = c.mode;
        break;
      case 'upkeep': s.upkeep = c.on; return;
      case 'refugees':
        if (!['auto', 'ask', 'closed'].includes(c.mode)) return;
        s.refugees = c.mode;
        if (c.mode === 'closed') delete s.guest;
        else if (c.mode === 'auto') this.welcome(false);
        break;
      case 'admit':
        if (c.accept) this.welcome(true);
        else delete s.guest;
        break;
    }
    // Also answer immediately when paused in the village book.
    this.watch();
    this.dispatch();
    this.assign();
  }
  private row(u: Person): WorkRow {
    const site = u.mem.site as string | undefined;
    const job = this.militia.has(u) ? 'militia' : this.hiding ? 'hide' : u.mem.arms ? 'train' :
      u.mem.hidden ? 'hide' : u.mem.fire || u.mem.pail ? 'fire' :
      u.mem.load ? 'carry' : this.rescue.busy(u) ? (this.rescue.helping(u) ? 'rescue' : 'rest') :
      this.tasks.get(u)?.kind ?? (site ? this.places.get(site)?.kind as Trade : undefined);
    return { id: u.id, key: u.b.nameId ?? u.id, site: site && this.places.get(site)?.kind === job ? site : undefined, job };
  }
  /** A skilled refugee may take an ordinary place after a raid. Never exceed
   * the housing cap, or take food from an empty larder to fill a place early. */
  private offerShelter() {
    const s = this.s;
    if (!s.wave || s.wave % 3 !== 1) return;
    if (s.offered !== s.wave) {
      s.offered = s.wave;
      if (s.refugees === 'closed') return;
      const trades = TRADES.filter(k => SITE[k].makes);
      s.guest = trades[Math.floor(hash(s.seed, s.wave + 907) * trades.length)];
      this.sim.emit('born', 'bell', 'A refugee seeks shelter until the next wave', this.sim.s.bell);
    }
    if (s.refugees !== 'ask') this.welcome(false);
  }
  private welcome(manual: boolean) {
    const S = this.sim, s = this.s, skill = s.guest;
    if (!skill) return;
    const why = this.fighting() || this.hiding ? 'Wait for the all clear' :
      this.people >= this.room ? 'Make room in a house first' :
      s.stock.food < BASE.grow ? 'Not enough food' : '';
    if (why) { if (manual) this.no(why); return; }
    if (!manual && s.stock.food < RESERVE.food + BASE.grow) return;
    s.stock.food -= BASE.grow;
    delete s.guest;
    s.grow = BASE.every;
    const home = [...this.places.values()].find(p => p.kind === 'house' && this.usable(p) && p.b.fire < .06 && this.entrance(p.b));
    const at = home ? this.door(home.b) : S.s.bell;
    const u = this.arrive(at[0], at[2]), v = this.person(u);
    v.experience[skill] = TRAINING[0];
    v.history = [{ wave: s.wave, kind: 'refugee', skill }];
    this.assign();
    S.emit('born', u.id, 'A skilled refugee joined the village', [u.x, 0, u.z]);
  }

  // ---- orders ----
  private no(text: string, at?: V3) { this.sim.emit('refused', 'bell', text, at ?? this.sim.s.bell); }
  private pay(p: Price): boolean { const g = short(this.s.stock, p); if (g) { this.no(`Not enough ${g}`); return false; } for (const k of GOODS) this.s.stock[k] -= p[k] ?? 0; return true; }
  private gain(p: Price) { for (const k of GOODS) this.s.stock[k] = Math.min(Math.max(this.cap, this.s.stock[k]), this.s.stock[k] + (p[k] ?? 0)); }
  /** Gives back what was paid, even when the stores are full. */
  private refund(p: Price) { for (const k of GOODS) this.s.stock[k] += p[k] ?? 0; }
  command(c: Command) {
    const S = this.sim, s = this.s; this.dirty = true;
    if (c.type === 'priority' || c.type === 'autoWork' || c.type === 'area' || c.type === 'alarm' ||
        c.type === 'upkeep' || c.type === 'refugees' || c.type === 'admit') return this.villageOrder(c);
    if (c.type === 'equip') {
      const u = S.units.find(c.id);
      if (!u || u.side !== 'home' || !canEquip(u.type) || u.equipment || u.state === 'down' || u.b.gone || S.result) return;
      const item = equipment[u.type];
      if (this.pay({wood:item.cost})) {
        u.equipment = u.type;
        S.emit('order',u.id,item.name + ' equipped',[u.x,u.y,u.z],{equipped:u.type});
      }
      return;
    }
    if (c.type === 'promote') {
      const u = S.units.find(c.id);
      if (!u?.career || u.state === 'down' || u.b.gone) return;
      const next = specialize(u.career,c.path);
      if (next) u.career = next;
      return;
    }
    if(c.type==='fundTrap')this.fund(c.id);
    else if (c.type === 'build') this.build(c.pieces, c.fastenings, c.units);
    else if (c.type === 'editRope') this.editRope(c);
    else if (c.type === 'sell') this.sell(c.id);
    else if (c.type === 'restep') this.restep(c.id, c.piece);
    else if (c.type === 'clear') {
      const jam = this.jams.get(c.id);
      if (jam) { jam.clearing = true; this.dispatch(); }
    }
    else if (c.type === 'mend') this.mend(c.id);
    else if (c.type === 'rebuild') this.rebuild();
    else if (c.type === 'expand') {
      const p = this.places.get(c.id), site = s.sites[c.id];
      if (S.result || !p || p.kind !== 'house' || p.b.gone || !site) return;
      if (site.expanded) return this.no('This house is already upgraded');
      if (site.done < 1) return this.no('Finish the house first');
      if (!this.usable(p) || p.b.fire > .02) return this.no('Make the house safe first');
      if (!this.pay(HOUSE_UPGRADE.price)) return;
      site.expanded = true;
      p.b.busy = 1; // The unused house activity channel carries the extra window in replays.
      S.emit('raised', c.id, `${label(c.id)} now has room for ${houseRoom(site, this.knows('lofts'))}`, S.pos(p.b));
    }
    else if (c.type === 'hands') { const p = this.places.get(c.id); if (p) s.sites[c.id].want = Math.max(0, Math.min(SITE[p.kind].hands, Math.round(c.want))); this.assign(); }
    else if (c.type === 'train') {
      const p = this.places.get(c.id), q = p && (s.sites[c.id].queue ??= []), lock = lockOf(c.kind, s.known); if (S.result) return; if (!q || p.kind !== 'barracks' || !ARMS[c.kind]) return this.no('Build a barracks first'); if (lock) return this.no(`${lock.name} has to be worked out first`);
      if (stageOf(p.b.wear)) return this.no(`${label(c.id)} needs repairs first`);
      const count = hireCount(c.kind);
      if (q.length + count > LINE) return this.no(count === 2 ? 'A longbow pair needs two places in the queue' : `${LINE} are waiting here already`);
      if (this.pay(trainingPrice(c.kind))) for (let i = 0; i < count; i++) q.push(c.kind);
    } else if (c.type === 'untrain') { const site = s.sites[c.id], k = site?.queue?.[c.at]; if (k) { site.queue!.splice(c.at, 1); if (!c.at) delete site.left; this.refund(PRICE[k]); } }
    else if (c.type === 'flag') { const site = s.sites[c.id], n = S.nav, at = standing(S.units, c.x, c.y, c.z), here: V3 = [c.x, c.y, c.z]; if (this.places.get(c.id)?.kind !== 'barracks') return; if (at < 0) return S.emit('noway', 'bell', 'Nobody can stand there', here); site.flag = [+n.x(at).toFixed(2), +n.height[at].toFixed(2), +n.z(at).toFixed(2)]; S.emit('moved', c.id, 'New soldiers gather here', site.flag); }
    else if (c.type === 'call') { if (s.next > 5) { s.next = 5; S.emit('order', 'bell', 'Order: let them come', S.s.bell); } }
    else if (c.type === 'study') {
      if (s.study) { const was = IDEAS.find(i => i.id === s.study!.id)!; this.refund(times(was.price, s.study.left / was.secs)); s.study = null; this.assign(); }
      const i = IDEAS.find(x => x.id === c.id); if (!i) return; if (!open(i, s.known)) return this.no(`${i.name} needs something else first`); if (!this.whole('study')) return this.no('Build a workshop first'); if (this.pay(i.price)) { s.study = { id: i.id, left: i.secs }; this.assign(); }
    } else if (c.type === 'tie') {
      if(this.ownsTrapPart(c.a)||this.ownsTrapPart(c.b))return this.no('Wait for the raid to end before changing this trap');
      if (S.bp.pieces.some(p => (p.cargo || p.sling?.deadfall) && (p.id === c.a || p.id === c.b))) return;
      const a = S.body(c.a), b = c.b === 'ground' ? null : S.body(c.b); if (!a || b === undefined) return; const lock = c.kind && tieLock(c.kind, s.known); if (lock) return this.no(`${lock.name} has to be worked out first`); if (c.kind && !this.pay(TIE[c.kind])) return;
      S.untie(c.a, c.b); if (c.kind) S.tie({ id: `f-${c.a}-${c.b}`, a: c.a, b: c.b, kind: c.kind });
    }
  }
  /** Paused only. Validate every host before disturbing an existing joint.
   * Redirects are physical anchors too, even though they aren't tie ends. */
  private editRope({ at, before, after }: RopeEdit) {
    const S = this.sim, id = before?.id ?? after?.id;
    if (S.result || S.tick !== at) return this.no('Pause and wait for the yard to settle');
    const old = S.bp.fastenings.find(f => f.id === id);
    if([old,after].some(f=>f&&fasteningMembers(f).some(k=>this.ownsTrapPart(k))))return this.no('Wait for the raid to end before changing this trap');
    if (!id || lockedCastle(S.s) || ropeKey(old) !== ropeKey(before) || ropeKey(old) === ropeKey(after) ||
        (old && old.kind !== 'rope') || (after && (after.id !== id || after.kind !== 'rope')) ||
        (!old && S.links.some(l => l.id === id))) return this.no('Check the rope again before editing it');
    if (old && !S.rigging.canEdit(id)) return this.no('This rope is gone, reinforced or in use');
    const releaseOnly = old && after && ropeKey({ ...old, rig: undefined }) === ropeKey({ ...after, rig: undefined });
    if (!releaseOnly && ((old && !old.cable) || (after && !after.cable))) return this.no('Use Fasten to change a joint');
    const spent=S.spentParts();
    if([old,after].some(f=>f && fasteningMembers(f).some(key=>spent.has(key))))
      return this.no('Use Rebuild to reset the released ropes first');
    const { pieces } = S.survey('live'), rig = cleanRig(after?.rig);
    if (after?.rig) {
      if (!rig || ropeKey({ ...after, rig }) !== ropeKey(after)) return this.no('Check the release settings');
      const host = pieces.find(p => p.id === after.a);
      if (!host) return this.no('The release needs a support');
      const error = wireError(host, S.s, rig);
      if (error) return this.no(error);
      if ((rig.lift && !pieces.some(p => p.id === rig.lift && canLift(p))) ||
          (rig.weight && !pieces.some(p => p.id === rig.weight && (p.kind === 'stone' || p.kind === 'block'))))
        return this.no('Check the pulley and weight');
    }
    for (const f of [old, after]) {
      if (!f) continue;
      const error = f.cable && cableError(f, pieces);
      if (error) return this.no(error);
      for (const key of fasteningMembers(f)) {
        const p = pieces.find(p => p.id === key), b = S.body(key);
        if (!p || p.fixed || !b || b.gone) return this.no('Choose an intact support');
        const lock = lockOf(p.kind, this.s.known) ?? (p.tree || p.sling ? lockOf('logroll', this.s.known) : null);
        if (lock) return this.no(lock.name + ' has to be worked out first');
        const speed = b.rb.linvel(), spin = b.rb.angvel();
        if (b.shifted || b.fire > .02 || dist(S.pos(b), b.home) > .08 ||
            Math.hypot(speed.x, speed.y, speed.z, spin.x, spin.y, spin.z) > .2)
          return this.no('Choose a steady support away from fire');
      }
      if (f.cable) {
        const line = cableFor(S, f);
        if (!line) return this.no('Check the rope anchors');
        const authored=[f.cable.a,...wheels(f.cable).map(w=>w.point),f.cable.b];
        for (const [i,anchor] of line.path.entries()) {
          if (!anchor) continue;
          const { body, local } = anchor, p = pieces.find(p => p.id === body.id)!;
          const knot = authored[i];
          if (dist(knotAt(p, knot), plus(S.pos(body), rot(S.rotation(body), local))) > .08)
            return this.no('That anchor has moved');
        }
      }
    }
    if (after) {
      const next = tiePrice(after,pieces), prior = old ? tiePrice(old,pieces) : {};
      const delta = add(next,prior,-1);
      for (const g of GOODS) if ((delta[g]??0)<0) delete delta[g];
      if (!this.pay(delta)) return;
    }
    if (releaseOnly) S.rigging.configure(id, rig);
    else {
      if (old) {
        // Unhook the control before removing its joint. Editing isn't a pull.
        S.rigging.install(id);
        S.untie(old.a, old.b, id);
      }
      if (after) S.tie(after);
    }
    const castle = this.s.castle;
    if (castle) {
      castle.ties = castle.ties.filter(f => f.id !== id);
      if (after && fasteningMembers(after).every(key => castle.pieces.some(p => p.id === key))) castle.ties.push(after);
    }
  }
  private build(pieces: Piece[], ties: Parameters<Simulation['tie']>[0][], units: Unit[]) {
    const S = this.sim, s = this.s; if (S.result) return; if (units.length) return this.no(this.whole('barracks') ? 'Order soldiers at the barracks' : 'Build a barracks first'); const lock = buildLock({ pieces, fastenings: ties }, s.known); if (lock) return this.no(`${lock.name} has to be worked out first`);
    const now = S.survey('live'), all = [...now.pieces];
    if(pieces.some(p=>p.inactive||p.motion||this.ownsTrapPart(p.id)||all.some(q=>q.id===p.id)))return this.no('This trap is still in use');
    if(pieces.some(p=>p.gear)){
      const issue=cordIssue(pieces,ties);
      if(issue)return this.no(issue);
    }
    if (pieces.some(p => p.sling?.deadfall || p.cargo)) {
      const order = (p: Piece) => p.cargo ? 2 : p.sling ? 1 : 0;
      pieces = [...pieces].sort((a, b) => order(a) - order(b));
      for (const p of pieces) {
        if (p.sling?.deadfall && (!pieces.some(q => q.cargo === p.id) ||
            !ties.some(f => f.a === p.id && f.b === 'ground' && f.kind === 'rope')))
          return this.no('A deadfall needs stones and a release rope');
        if (p.cargo && ties.some(f => f.a === p.id || f.b === p.id)) return this.no('Leave the stones loose on the deck');
      }
    }
    for (const p of pieces) { const e = S.body(p.id) ? 'That name is taken' : placementError(p, all, S.s, now.rubble) ?? (isTrap(p.kind) ? null : this.crowded(p)); if (e) return this.no(e, [p.x, p.y, p.z]); all.push(p); }
    const invalid = suspensionError(all);
    if (invalid) return this.no(invalid);
    for (const f of ties) {
      if (f.cable) {
        const error = cableError(f, all);
        if (error) return this.no(error);
        const ids = fasteningMembers(f);
        if (!pieces.some(p => ids.includes(p.id))) return this.no('Place the rope with its trap blueprint');
        if (now.fastenings.some(q => q.id === f.id) || ties.some(q => q !== f && q.id === f.id))
          return this.no('That rope is already in use');
      }
      if (f.rig?.wire) {
        const end = all.find(p => p.id === f.a);
        if (!end) return this.no('The tripwire needs a support');
        const error = wireError(end, S.s, f.rig);
        if (error) return this.no(error);
      }
    }
    if (!this.pay(priceOf({ pieces, fastenings: ties }))) return;
    for (const p of pieces) { S.raise(p); this.bought.set(p.id, S.tick); s.used[p.kind] = Math.max(s.used[p.kind] ?? 0, +p.id.split('-')[1]); if (isBuilding(p.kind)) { this.s.sites[p.id] = { done: 0, want: SITE[p.kind].hands }; this.found(p, 0); } }
    for (const f of ties) if (fasteningMembers(f).every(id => S.body(id))) S.tie(f); S.built(pieces, []);
    if(pieces.some(p=>p.assembly)&&this.fighting()){
      const plan=s.raidPattern??={pieces:[],fastenings:[]};
      const added=captureTraps({pieces,fastenings:ties});
      plan.pieces.push(...added.pieces);plan.fastenings.push(...added.fastenings);
      for(const p of added.pieces)this.raidIds.add(p.id);
    }
    // A player can place, trip and rebuild a blueprint between two wave
    // snapshots. Keep the paid-for assembly from the moment it exists, even
    // if the load later splinters or its ropes burn away. Ordinary construction
    // continues to be recorded at the bell as before.
    if (ties.some(f=>f.cable)&&!pieces.some(p=>p.assembly)) {
      const ledger = s.castle ??= {pieces:[],ties:[]};
      const ids = new Set(pieces.map(p=>p.id)), lines=new Set(ties.map(f=>f.id));
      ledger.pieces = [...ledger.pieces.filter(p=>!ids.has(p.id)),...pieces];
      ledger.ties = [...ledger.ties.filter(f=>!lines.has(f.id)),...ties];
    }
    if (pieces.length) { const p = pieces[0]; S.emit('built', p.id, pieces.length > 1 ? `${pieces.length} pieces went up` : `${label(p.id)} went up`, [p.x, p.y, p.z]); } this.clear(pieces); S.refresh(); this.assign();
  }
  /** Nobody gets walled into a piece: raiders in the way stop it, your own people step aside. */
  private crowded(p: Piece): string | null { const S = this.sim; return S.units.list.some(u => u.side === 'raid' && !u.b.gone && this.inside(u, p)) ? 'Raiders are standing there' : null; }
  private inside(u: Person, p: Piece) { const d = sizeOf(p), a = (p.yaw * Math.PI) / 180, x = u.x - p.x, z = u.z - p.z, r = p.kind === 'post' ? 0.1 : 0.3; return Math.abs(u.y - p.y) < d[1] / 2 + 0.9 && Math.abs(x * Math.cos(a) - z * Math.sin(a)) < d[0] / 2 + r && Math.abs(x * Math.sin(a) + z * Math.cos(a)) < d[2] / 2 + r; }
  private clear(pieces: Piece[]) { const S = this.sim; S.refresh(); for (const u of S.units.home) if (!u.b.gone && !u.mem.hidden && pieces.some(p => !isTrap(p.kind) && this.inside(u, p))) this.put(u, u.x, u.z); }
  /** Sets someone down on the nearest free ground. */
  private put(u: Person, x: number, z: number) { const n = this.sim.nav, c = n.nearestFree(Math.max(0, n.cell(x, z)), 1); u.b.rb.setTranslation({ x: n.x(c), y: Math.max(0, n.height[c]) + u.hh + u.r + 0.02, z: n.z(c) }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.x = n.x(c); u.z = n.z(c); u.path = []; u.plannedAt = -1; u.next = this.sim.tick + 1; }
  /** The grace period is for correcting placement. A mechanism that has
   * already fired is used equipment, even if bought a moment ago. */
  spent(ids:Set<string>){ for(const id of ids)this.bought.delete(id) }
  /** Pieces from the last wave or a blueprint placed during this wave. */
  private broke(): Piece[] {
    const S = this.sim;
    let armed: Set<string> | undefined;
    const spent=S.spentParts();
    const supported = new Set<string>();
    for (const l of S.links) if (l.cable) {
      supported.add(l.cable.a.body.id);
      supported.add(l.cable.b.body.id);
      for(const g of l.cable.guides)supported.add(g.body.id);
    }
    return (this.s.castle?.pieces ?? []).filter(p => {
      if(p.assembly)return false;
      const b = S.body(p.id);
      if (!b || b.gone) return true;
      if (!p.cargo && !p.sling?.deadfall) return spent.has(p.id) || (b.shifted && !supported.has(p.id));
      // Match survey(): the chute stays on its hinges after its catch is spent.
      armed ??= new Set(S.links.filter(l => l.retainer).map(l => l.b.id));
      return !armed.has(p.cargo ?? p.id) || (!!p.cargo && dist(S.pos(b), b.home) >= .4);
    });
  }
  /** Carts off what fell, mends what is worn and puts back what broke, lowest first, as far as the stores go. */
  private rebuild() {
    const S = this.sim; if (S.result || !this.s.castle) return; const now = S.survey('live'), keep = new Set(now.pieces.map(p => p.id));
    for (const b of [...S.bodies]) if (!b.gone && !b.frame && isPiece(b) && b.side !== 'raid' && !keep.has(b.id)) this.sell(b.id, true);
    this.mend(null); const after = S.survey('live'), all = [...after.pieces], have = new Set(all.map(p => p.id)), take: Piece[] = [], ties: typeof this.s.castle.ties = [], stock = { ...this.s.stock };
    for (const batch of rebuildBatches(this.broke())) {
      const checking = [...all];
      for (const p of batch) {
        if (S.body(p.id) || have.has(p.id) || placementError(p, checking, S.s, after.rubble) || (!isTrap(p.kind) && this.crowded(p))) break;
        checking.push(p);
      }
      if (checking.length !== all.length + batch.length ||
          (batch.some(p => p.sling || p.cargo) && suspensionError(checking))) continue;
      const ids = new Set(batch.map(p => p.id));
      const mine = this.s.castle.ties.filter(f => {
        const members = fasteningMembers(f);
        return members.some(id => ids.has(id)) && members.every(id => have.has(id) || ids.has(id)) &&
          (!f.cable || !cableError(f, checking));
      });
      if (batch.some(p => p.sling?.deadfall && (!batch.some(q => q.cargo === p.id) ||
          !mine.some(f => f.a === p.id && f.b === 'ground' && f.kind === 'rope')))) continue;
      const price = add(priceOf({ pieces: batch }),mine.reduce<Price>((sum,f)=>add(sum,tiePrice(f,checking)),{}));
      if (short(stock, price)) continue;
      for (const k of GOODS) stock[k] -= price[k] ?? 0;
      for (const id of ids) have.add(id);
      take.push(...batch); ties.push(...mine); all.push(...batch);
    }
    if (take.length) this.build(take, ties, []); else this.no(this.broke().length ? 'Not enough in store to rebuild' : 'Nothing left to rebuild');
  }
  private fullRefund(b: Body) {
    return !b.parent && this.sim.tick - (this.bought.get(b.id) ?? -1e9) < GRACE && b.wear < 0.05 && !b.fire;
  }
  private sell(id: string, quiet = false) {
    const part=this.sim.body(id);
    if(this.ownsTrapPart(part?.origin??part?.parent??id)){
      if(!quiet)this.no('Wait for the raid to end before changing this trap');
      return;
    }
    if (!quiet) {
      // Use both records: the last wave may have already spent the rack, and
      // the player may have fitted a fresh one since that wave started.
      const castle = this.s.castle, parts = [...this.sim.bp.pieces, ...(castle?.pieces ?? [])];
      const decks = new Set<string>();
      for (const p of parts) {
        if (p.sling?.deadfall && [p.id, p.sling.left, p.sling.right].includes(id)) decks.add(p.id);
        if (p.id === id && p.cargo) decks.add(p.cargo);
      }
      const removed = new Set(parts.filter(p => p.cargo && decks.has(p.cargo)).map(p => p.id));
      for (const deck of decks) removed.add(deck);
      removed.add(id);
      if (castle) {
        castle.pieces = castle.pieces.filter(p => !removed.has(p.id));
        castle.ties = castle.ties.filter(f => !fasteningMembers(f).some(id => removed.has(id)));
      }
      // Dismantle the load first, or removing a support would fire it.
      for (const other of removed) if (other !== id) this.sell(other, true);
    }
    const S = this.sim, u = S.units.find(id); if (u && !u.b.animal) { if (u.side !== 'home' || u.type === 'villager' || u.b.gone || u.state === 'down') return; const fresh = S.tick - (this.bought.get(id) ?? -1e9) < GRACE; S.units.quit(u); const [x, z] = [u.x, u.z]; S.remove(u.b); if (fresh) this.refund(PRICE[u.type as 'guard']); const worker = this.arrive(x, z, u.b.nameId ?? u.id); remember(this.person(worker), this.s.wave, 'returned'); this.assign(); S.emit('built', id, `${label(id)} went back to work`, [x, 0, z]); return; }
    const b = S.body(id); if (!b || b.frame || b.kind === 'bell' || (b.kind === 'unit' && !b.animal) || b.side === 'raid') return; const kind = b.animal ? 'plank' : b.type as Kind | undefined; if (!kind || !PRICE[kind]) return; const fresh = this.fullRefund(b);
    const original = S.bp.pieces.find(p=>p.id===id);
    const cost = kind === 'house' && this.s.sites[id]?.expanded ? add(PRICE.house, HOUSE_UPGRADE.price) :
      original?.cut ? priceOf({pieces:[original]}) :
      kind === 'post' && !b.parent ? times(PRICE.post, postShare(b.dims[1])) :
      original?.tree || original?.sling || (original?.rise && !b.parent) ? priceOf({pieces:[original]}) : PRICE[kind];
    if (fresh) this.refund(cost); else if (!isWreck(b.id)) this.gain(times(cost, REFUND * (1 - b.wear) * (b.parent ? this.share(b) : 1))); S.emit('salvage', id, `${label(id)} was taken down`, S.pos(b)); this.drop(b); S.refresh();
  }
  /** Puts stairs of another height where these ones stand. More steps cost what they add. Fewer give back as much as selling them would. */
  private restep(id: string, piece: Piece) {
    const S = this.sim, b = S.body(id), now = S.survey('live'), was = now.pieces.find(p => p.id === id), n = piece.rise ?? 6; if (S.result || !b || b.gone || b.side === 'raid' || !was) return;
    if (was.kind !== 'stairs' || was.cut || piece.kind !== 'stairs' || piece.cut || !Number.isInteger(n) || n < RISE.min || n > RISE.max || S.body(piece.id)) return this.no('These stairs cannot be changed');
    if (this.ownsTrapPart(id)) return this.no('Wait for the raid to end before changing this trap');
    if (b.wear > 0.03 || b.fire > 0.02) return this.no('Repair the stairs first');
    if (now.fastenings.some(f => fasteningMembers(f).includes(id))) return this.no('Untie the stairs first');
    const e = placementError(piece, now.pieces.filter(p => p.id !== id), S.s, now.rubble) ?? this.crowded(piece); if (e) return this.no(e, [piece.x, piece.y, piece.z]);
    const more = (PRICE.stairs.wood ?? 0) * (riseShare(piece) - riseShare(was)), bought = this.bought.get(id), fresh = this.fullRefund(b);
    if (more > 0 ? !this.pay({ wood: more }) : false) return;
    if (more < 0) { if (fresh) this.refund({ wood: -more }); else this.gain({ wood: -more * REFUND }); }
    this.drop(b); S.raise(piece); this.bought.delete(id); if (fresh && bought !== undefined) this.bought.set(piece.id, bought);
    this.s.used.stairs = Math.max(this.s.used.stairs ?? 0, +piece.id.split('-')[1]); S.built([piece], []);
    const kept = this.s.castle?.pieces, at = kept?.findIndex(p => p.id === id) ?? -1; if (kept && at >= 0) kept[at] = piece;
    S.emit('built', piece.id, `${label(piece.id)} went up`, [piece.x, piece.y, piece.z]); this.clear([piece]); S.refresh(); this.assign();
  }
  /** How much of a whole piece a broken part is. */
  private share(b: Body) {
    if (ruinOf(b.wreckPart)) return RUIN_SHARE;
    if (b.parent && isBuilding(b.parent.split('-')[0])) return b.kind === 'stone' ? 0.3 : 0.2;
    if (b.type === 'post') return postShare(b.dims[1]);
    const d = SPEC[b.type as Kind]?.size, ax = b.kind === 'log' ? 1 : 0;
    if (d && b.shard) return Math.min(1, fills(b.shard) * b.dims[0] * b.dims[1] * b.dims[2] / (d[0] * d[1] * d[2]));
    return d ? Math.min(1, b.dims[ax] / Math.max(...d)) : 0.3;
  }
  private drop(b: Body) { const p = this.places.get(b.id); if (p) this.close(p); delete this.s.repairs![b.id]; this.jams.delete(b.id); this.sim.discard(b); }
  costToMend(b: Body): Price { const k = b.type as Kind;
    const original = this.sim.bp.pieces.find(p=>p.id===b.id);
    if(original?.cut || original?.rise) return b.wear > .02 ? times(materialPrice(original),b.wear*.6) : {};
    return PRICE[k] && b.wear > 0.02 ? times(PRICE[k], b.wear * 0.6 * (k === 'post' ? postShare(b.dims[1]) : 1)) : {}; }
  private mend(id: string | null) {
    const S = this.sim;
    const target = id && S.body(id);
    if (target && !this.inZone(target.home)) return this.no('Outside the work area');
    const list = S.bodies.filter(b => this.inZone(b.home) && !b.gone && !b.frame && b.side !== 'raid' && b.kind !== 'unit' && b.kind !== 'ladder' && (b.kind !== 'trap' || b.type === 'sand' || b.type === 'moat') && !b.parent && !isWreck(b.id) && !this.s.repairs![b.id] && b.wear > 0.02 && b.fire < 0.05 && (!id || b.id === id)).sort((a, b) => b.wear - a.wear); let n = 0;
    if (list.length && this.villagers.length && this.villagers.every(u => this.priority(u, 'repair') === 'never'))
      return this.no('No villager allows repairs. Change work priorities in Village.');
    for (const b of list) { const p = this.costToMend(b); if (short(this.s.stock, p)) { if (!n) this.no(`Not enough ${short(this.s.stock, p)}`); break; } this.pay(p); this.s.repairs![b.id] = b.wear; n++; }
    if (n) { this.dispatch(); S.emit('repair', id ?? 'bell', `${n} repair${n > 1 ? 's' : ''} ordered`, S.pos(list[0])); }
  }

  // Only loose debris can be assigned to a crew. A standing wall is never sold by a gate order.
  block(gate: Body, b: Body) {
    if (b.frame || !(b.kind === 'boulder' || b.kind === 'bolt' || (isPiece(b) && b.shifted))) return;
    if (this.jams.get(gate.id)?.debris === b.id) return;
    const resume = this.s.blocked?.[gate.id];
    this.jams.set(gate.id, { debris: b.id, clearing: resume?.clearing ?? false });
    if (resume) delete this.s.blocked![gate.id];
    this.dirty = true;
    this.sim.emit('jam', gate.id, `${label(gate.id)} jammed by debris`, this.sim.pos(b), { other: b.id });
  }
  private supporting(b: Body) {
    const S = this.sim, y = S.pos(b)[1];
    return S.touching(b).some(id => {
      const top = S.body(id);
      return top && !top.gone && isPiece(top) && S.pos(top)[1] > y + 0.1;
    });
  }
  strain(b: Body, at: V3, load: number, fatigue = true) {
    const S = this.sim;
    if (S.tick - (this.warned.get(b) ?? -999) < 3 * HZ) return;
    this.warned.set(b, S.tick);
    if (fatigue && b.wear < 0.85) b.wear += 0.025;
    S.emit('strain', b.id, `${label(b.id)} is giving way`, at, { power: load });
  }
  private usable(p: Place) { return this.s.sites[p.b.id].done >= 1 && !stageOf(p.b.wear); }
  private resize(b: Body) {
    const [w,h,d] = b.dims, height = h * [1, 0.64, 0.32][stageOf(b.wear)];
    b.col.setHalfExtents(v([w / 2, height / 2, d / 2]));
    b.col.setTranslationWrtParent(v([0, (height - h) / 2, 0]));
  }
  stage(b: Body, was: number) {
    const S = this.sim, stage = stageOf(b.wear);
    if (stage === stageOf(was)) return;
    this.resize(b); this.dirty = true;
    // mended: what still lay inside went back into the walls
    if (stage < stageOf(was)) { for (const o of S.bodies) if (!o.gone && (o.parent === b.id || ruinOf(o.wreckPart)) && this.within(b, S.pos(o))) S.later(() => S.discard(o)); return; }
    const pos = S.pos(b);
    S.emit('ruin', b.id, `${label(b.id)} lost ${LOST[b.type as BuildingKind]?.[stage - 1] ?? (stage === 1 ? 'its roof' : 'its walls')}. Repairs needed`, pos);
    for (const u of S.units.home) if (u.mem.hidden === b.id) this.comeOut(u);
    this.crash(b, stageOf(was), stage);
    if (b.fire) this.mark(pos, 'ash');
  }
  /** Whether a place lies between the walls of a building. */
  private within(b: Body, at: V3) { const o = rot(qinv(this.sim.rotation(b)), sub(at, this.sim.pos(b))); return Math.abs(o[0]) < b.dims[0] / 2 && Math.abs(o[2]) < b.dims[2] / 2; }
  private bits = 0;
  /** Three letters after the name of the building. The halves of a bit add one more. */
  private bitId(b: Body) { let n = this.bits++, t = ''; for (let i = 0; i < 3; i++) { t = 'abcdefghijklmnopqrstuvwxyz'[n % 26] + t; n = Math.floor(n / 26); } return b.id + t; }
  /** Walls that are still up for a moment after the roof has gone from under a single blow. */
  private folds: { b: Body; at: number; go: () => void }[] = [];
  /** Brings down what belongs to the stages after `from`, up to and with `to`: first the roof slides and drops in, then the walls fold over their feet. */
  private crash(b: Body, from: number, to: number) {
    const S = this.sim, q = S.rotation(b), base = plus(S.pos(b), rot(q, [0, -b.dims[1] / 2, 0])), fire = b.fire * 0.6, kind = b.type as BuildingKind; b.col.setCollisionGroups(HOUSE);
    const loose = (k: Body, wait: number, go: () => void) => { k.shifted = true; if (k.kind !== 'stone' && (to === 3 || k.wreckPart)) k.fire = fire; if (wait) this.folds.push({ b: k, at: S.tick + wait, go }); else go(); };
    const wait = (stage: number) => to === 3 && from < stage - 1 ? (stage - 1 - from) * 20 : 0;
    if (kind in CELLS) CELLS[kind as CutKind].forEach((c, i) => {
      if (c.stage <= from || c.stage > to) return; const box = RUINS[kind as CutKind][i], n = this.bits, r = (j: number) => S.rand(S.tick + n, j) - 0.5;
      const k = S.make(this.bitId(b), b.id, 'board', box.size, plus(base, rot(q, box.at)), qmul(q, box.turn), false, { type: 'plank', wear: 0.4, mass: ruinMass(box.size), wreckPart: `${kind}-${i}` as RuinName });
      const out = mul(rot(q, c.away), c.fold === 'in' ? -1 : 1), spin: V3 = [r(1) * 0.7, r(2) * 0.5, r(3) * 0.7];
      k.col.setCollisionGroups(INSIDE);
      loose(k, c.fold === 'drop' ? 0 : wait(c.stage), () => {
        const w = c.fold === 'in' || c.fold === 'out' ? (c.stage === 3 ? 2.5 : 1.9) + r(4) * 0.5 : 0, half = box.size[2] / 2;
        const go: V3 = w ? mul(out, w * half) : c.fold === 'slide' ? [out[0] * 2.3, -0.4, out[2] * 2.3] : c.fold === 'stack' ? mul(out, 0.9) : [-out[0] * 0.5, -0.3, -out[2] * 0.5];
        k.rb.setLinvel(v(go), true); k.rb.setAngvel(v(plus(spin, [out[2] * w, 0, -out[0] * w])), true);
      });
    }); else for (const l of LOOSE[kind as keyof typeof LOOSE]) {
      if (l.stage <= from || l.stage > to) continue; const n = this.bits, r = (j: number) => S.rand(S.tick + n, j) - 0.5, turn = l.lies === 'x' ? axisQ([0, 0, 1], Math.PI / 2) : l.lies === 'z' ? axisQ([1, 0, 0], Math.PI / 2) : axisQ([0, 1, 0], l.kind === 'stone' ? r(0) : 0);
      const k = S.make(this.bitId(b), b.id, l.kind, l.size, plus(base, rot(q, l.at)), qmul(q, turn), false, { type: l.type, wear: 0.4, cut: l.kind === 'stone' ? [false, false] : [true, true] }), out = rot(q, [l.at[0], 0, l.at[2]]);
      // half of what breaks off the middle of a stone hall stays lying on the courses below
      const far = kind === 'barracks' ? 1.1 : 0.7, rests = kind === 'barracks' && l.stage === 2 && n % 2; if (!rests) k.col.setCollisionGroups(INSIDE);
      loose(k, 0, () => { k.rb.setLinvel(v(rests ? [0, 0, 0] : [out[0] * (far + r(1) * 0.5), 0.2, out[2] * (far + r(2) * 0.5)]), true); k.rb.setAngvel(v([r(3) * 2, r(4) * 1.4, r(5) * 2]), true); });
    }
  }
  /** A part of a building that is hit again comes apart into its boards. */
  burst(b: Body, by: string, power: number, why: string) {
    const S = this.sim, p = S.pos(b), q = S.rotation(b), [x, , z] = b.dims, lv = b.rb.linvel(), n = Math.min(3, Math.max(1, Math.round(z / 0.45))), L = Math.min(1.5, Math.max(0.5, x * 0.85));
    S.emit('split', b.id, `A piece of ${label(b.parent ?? b.id)} fell to boards`, p, { other: by, contacts: S.touching(b), power, inferred: why }); S.remove(b);
    for (let i = 0; i < n; i++) { const r = (j: number) => S.rand(S.tick + b.slot, i * 5 + j) - 0.5, k = S.make(b.id + 'abc'[i], b.id, 'board', [L * (1 + r(0) * 0.4), 0.07, 0.17], plus(p, rot(q, [r(1) * 0.2, 0, (i + 0.5 - n / 2) * (z / n)])), qmul(q, axisQ([0, 1, 0], r(2) * 0.5)), false, { type: 'plank', cut: [true, true], wear: 0.5 }); k.shifted = true; k.fire = b.fire; k.rb.setLinvel({ x: lv.x + r(3), y: lv.y + 0.4, z: lv.z + r(4) }, true); }
    return true;
  }
  mark(at: V3, kind: Scar['kind']) {
    const [x,,z] = at, marks = this.s.scars!;
    if (marks.some(m => m.kind === kind && Math.hypot(m.x - x, m.z - z) < (kind === 'path' ? 0.54 : 0.85))) return;
    const mark = { x, z, kind }; marks.push(mark);
    if (marks.length > SCAR_LIMIT) marks.shift();
    this.showMark(mark);
  }
  private showMark(m: Scar) { this.sim.emit('scar', 'ground', m.kind, [m.x, 0, m.z]); }
  repeatScars() { for (const m of this.s.scars!) this.showMark(m); }
  private weather() {
    const S = this.sim, f = forecast(this.s.seed, this.s.time);
    S.weather.rain = f.rain; S.weather.wind = f.wind;
    if (f.until > 10 - 1 / HZ && f.until <= 10) S.emit('front', 'bell', 'Rain in 10 seconds · Expect gusts and slippery ground', S.s.bell);
    // Avoid walking every collider on every tick during the transition.
    const wet = Math.round(f.rain * 12);
    if (this.wet === wet) return;
    this.wet = wet;
    S.wetGround();
    for (const b of S.bodies) if (!b.gone && isPiece(b)) b.col.setFriction(S.grip(isWooden(b) ? S.T.woodFriction : S.T.stoneFriction));
  }

  // ---- buildings ----
  private found(p: Piece, done: number) { const b = this.sim.body(p.id)!; this.s.sites[p.id] ??= { done, want: SITE[p.kind as BuildingKind].hands }; b.aux = done; if (p.kind === 'house') b.busy = this.s.sites[p.id].expanded ? 1 : 0; this.places.set(p.id, { b, kind: p.kind as BuildingKind, staff: [], was: b.wear }); }
  private close(p: Place) { for (const k of this.s.sites[p.b.id].queue ?? []) this.refund(PRICE[k]); if (p.recruit) p.recruit.mem.arms = null; for (const u of p.staff) { u.mem.site = null; u.mem.job = ''; } for (const u of this.sim.units.list) if (u.mem.hidden === p.b.id) this.comeOut(u); this.places.delete(p.b.id); delete this.s.sites[p.b.id]; this.dirty = true; }
  /** A building gives way: what it held is lost and what is left falls into the yard. */
  fall(b: Body, why: string, by: string, was = b.wear) {
    const S = this.sim, p = this.places.get(b.id); if (b.gone) return; const at = S.pos(b), fire = b.fire; S.emit('wrecked', b.id, `${label(b.id)} was ${by === 'fire' ? 'burnt down' : 'pulled down'}`, at, { other: by, inferred: why }); if (p) { this.spoil(p, 1); const folk = S.units.list.filter(u => u.mem.hidden === b.id); this.close(p); for (const u of folk) S.units.hurt(u, 1, b.id, `Caught inside ${label(b.id)}`, fire ? 'burn' : 'blow'); } this.crash(b, stageOf(was), 3); S.discard(b);
    if (p && holds(p.kind)) for (const g of GOODS) this.s.stock[g] = Math.min(this.s.stock[g], this.cap); this.assign();
  }
  /** Keep building staffing limits as hard caps. A finished job makes its
   * workers available, even if their favourite job was at that building. */
  private assign() {
    const s = this.s, V = this.villagers, cap = this.cap;
    const jobs: Workplace[] = [];
    const war = this.sim.units.war;
    this.pausedSites = {};
    for (const p of this.places.values()) {
      const site = s.sites[p.b.id], K = SITE[p.kind];
      if (!K.hands || !this.usable(p)) continue;
      const reason = !site.want ? 'Worker limit set to zero' : !this.inZone(p.b.home) ? 'Outside the work area' :
        p.b.fire >= .06 ? 'On fire' : !this.entrance(p.b) ? 'No clear path from the bell' :
        K.makes && s.stock[K.makes] >= cap ? 'Stores full' :
        p.kind === 'study' && !s.study ? 'Choose an idea to research' :
        p.kind === 'healer' && !this.sim.units.home.some(u => !u.b.gone && u.state !== 'down' &&
          u.hp < u.maxHp && Math.hypot(u.x - p.b.home[0], u.z - p.b.home[2]) < 14) ? 'No wounded nearby' : '';
      if (reason) {
        this.pausedSites[p.b.id] = reason;
        continue;
      }
      const [x, , z] = p.b.home;
      let need = 1;
      if (K.makes) {
        const stock = s.stock[K.makes];
        // Broad bands and a bonus for staying put keep two close stocks
        // from sending the same worker back and forth every second.
        if (K.makes === 'food' && stock < BASE.grow * 2) need = 3;
        else if (stock < RESERVE[K.makes] * 2) need = 2;
      } else need = 3;
      jobs.push({ id: p.b.id, kind: p.kind as Trade, x, z, need, limit: Math.min(site.want, K.hands) });
    }
    const crew = V.filter(u => !u.mem.arms && !this.tasks.has(u) && !this.militia.has(u) && !this.rescue.busy(u) &&
      (this.sim.tick === 0 || u.mem.hidden || war.at(u) === war.home));
    const plan = assignWork(crew.map(u => {
      const v = this.person(u);
      const skill: Worker['skill'] = {};
      for (const k of TRADES) skill[k] = levelOf(v, k) + (affinity(v.trait, k) ? .5 : 0);
      return { id: u.id, x: u.x, z: u.z, site: v.site, priority: v.priority, skill };
    }), jobs);
    for (const p of this.places.values()) p.staff = [];
    for (const u of V) {
      const id = plan.get(u.id);
      if (id) {
        this.places.get(id)!.staff.push(u);
        this.person(u).site = id;
      }
      if (id !== (u.mem.site ?? undefined)) {
        u.mem.site = id ?? null;
        u.mem.at = null;
        if (!u.mem.load) u.mem.job = '';
      }
    }
  }
  private leave(u: Person) { for (const p of this.places.values()) p.staff = p.staff.filter(x => x !== u); if (u.mem.hidden) this.comeOut(u); this.putBack(u); this.sim.remove(u.b); }
  /** An armful that will not get there goes back to where it was made. */
  private putBack(u: Person) { const site = this.s.sites[u.mem.from as string]; if (u.mem.load && site) site.waiting = (site.waiting ?? 0) + Number(u.mem.load); u.mem.load = 0; }
  private arrive(x: number, z: number, nameId?: string) { const S = this.sim, n = (this.s.used.villager = (this.s.used.villager ?? 0) + 1), c = S.nav.nearestFree(Math.max(0, S.nav.cell(x, z)), 1), u = S.units.enlist({ id: `villager-${n}`, nameId, kind: 'villager', x: S.nav.x(c), y: Math.max(0, S.nav.height[c]), z: S.nav.z(c), yaw: 0 }); this.person(u); this.dirty = true; return u; }

  /** A barracks at work: one villager at a time goes in, puts on the gear and marches to the flag. */
  private muster(p: Place, dt: number) {
    const S = this.sim, s = this.s, id = p.b.id, site = s.sites[id], q = site.queue ?? []; let u = p.recruit ?? null; p.b.busy = u?.mem.hidden === id ? 1 : 0;
    if (u && (u.b.gone || u.state === 'down' || u.mem.arms !== id)) { u = p.recruit = null; delete site.left; this.dirty = true; }
    if (!q.length || !this.usable(p) || p.b.fire > 0.1) { if (u) { u.mem.arms = null; p.recruit = null; if (u.mem.hidden === id) this.comeOut(u); this.dirty = true; } return; }
    // A manual shelter order also holds the training queue. Leave the recruit
    // and remaining training time intact so an all-clear resumes the lesson.
    if (s.alarm === 'shelter') return;
    if (!u) { // whoever is missed the least: idle first, then the trade with the most in store, the last hand of a trade late, the workshop and the healer last
      const most = Math.max(1, ...GOODS.map(g => s.stock[g])), hands = (g?: Good) => [...this.places.values()].reduce((n, x) => n + (SITE[x.kind].makes === g ? x.staff.length : 0), 0);
      const miss = (o: Person) => { const g = SITE[this.places.get(o.mem.site as string)?.kind ?? 'house'].makes; return !o.mem.site ? 0 : !g ? 90 : 18 + 30 * (1 - s.stock[g] / most) + (hands(g) < 2 ? 40 : 0); };
      const far = (o: Person) => miss(o) + (o.mem.load || this.tasks.has(o) || o.mem.fire ? 9 : 0) + Math.hypot(o.x - p.b.home[0], o.z - p.b.home[2]); u = this.villagers.filter(o => able(o) && !o.mem.arms && !this.rescue.busy(o) && !this.militia.has(o)).sort((a, b) => far(a) - far(b) || a.i - b.i)[0]; if (!u) return;
      p.recruit = u; for (const o of this.places.values()) o.staff = o.staff.filter(x => x !== u); this.putBack(u); this.tasks.delete(u); u.mem.arms = id; u.mem.site = u.mem.fire = u.mem.at = null; u.mem.job = ''; this.dirty = true;
    }
    if (u.mem.hidden !== id) return; site.left = (site.left ?? ARMS[q[0]]!) - dt; if (site.left > 0) return;
    const kind = q.shift()!, n = (s.used[kind] = (s.used[kind] ?? 0) + 1), at = this.door(p.b); delete site.left; p.recruit = null; remember(this.person(u), s.wave, 'trained'); this.leave(u); this.dirty = true;
    const c = S.nav.nearestFree(Math.max(0, S.nav.cell(at[0], at[2])), 1), o = S.units.enlist({ id: `${kind}-${n}`, nameId: u.b.nameId ?? u.id, kind, x: S.nav.x(c), y: Math.max(0, S.nav.height[c]), z: S.nav.z(c), yaw: 0 }); if (this.knows('armour')) this.pad(o); this.bought.set(o.id, S.tick); S.emit('built', o.id, `${label(o.id)} is ready to fight`, [o.x, o.y, o.z]);
    const f = site.flag ?? plus(p.b.home, rot(S.rotation(p.b), [0, -p.b.home[1], p.b.dims[2] / 2 + 2])); march(S.units, [o.id], f[0], f[1], f[2], true); o.mem.sent = 0;
  }

  // ---- every tick ----
  before() {
    const S = this.sim, s = this.s; if (S.result) return; s.time += 1 / HZ; s.next -= 1 / HZ; this.weather();
    if (s.next <= 0) this.wave(); if (this.show && S.tick === this.show.at) S.units.war.feint(this.show.side); if (S.tick % 12 === 5 && this.pendingRaiders) this.admit();
  }
  /** A raid is on, and whoever learns something in it is honoured once it is over. */
  private manned = false;
  after() {
    const S = this.sim, t = S.tick, s = this.s; if (S.result) return;
    if (this.manned && t % 6 === 0 && !this.fighting()) { this.manned = false; S.units.honours(); }
    if(s.raidPattern&&t%6===0&&!this.fighting())this.finishRaid();
    if (this.folds.length) this.folds = this.folds.filter(f => { if (!f.b.gone && t >= f.at) f.go(); return !f.b.gone && t < f.at; });
    if (t % 15 === 3) this.watch();
    if (t % 30 === 4) {
      if (!this.fighting()) { this.assessRaid(); this.offerShelter(); }
      this.dispatch();
      for (const u of S.units.list) if (able(u) && !u.mem.hidden && u.y < 1.2 && Math.hypot(u.vx,u.vz) > 0.7) {
        const cell = S.nav.cell(u.x, u.z); if (cell < 0) continue;
        const count = (this.traffic.get(cell) ?? 0) + 1;
        this.traffic.set(cell, count);
        if (count === 4) this.mark([u.x,0,u.z], 'path');
      }
    }
    if (t % 30 === 9) this.earn(0.5); if (t % 60 === 21) { this.assign(); this.tidy(); this.tend(); if (t % (10 * HZ) === 21) this.maintain(); } if (t % 60 === 41) s.peak = Math.max(s.peak, this.people);
    if (this.since && t - this.since > 45 * HZ && (s.next > 25 || t - this.since > 240 * HZ) && (!this.hiding || t - this.since > 240 * HZ) && !S.units.list.some(u => u.cap > 0)) { this.since = t; S.restart(); }
  }
  /** Is anyone in who could hurt the villagers? */
  private watch() {
    const S = this.sim, W = S.units.war, B = S.s.bell, in_ = S.units.list.some(u => u.side === 'raid' && able(u) && u.state !== 'retreat' && W.reach(u) && (Math.hypot(u.x - B[0], u.z - B[2]) < 9 || [...this.places.values()].some(p => { const q = p.b.home; return Math.hypot(u.x - q[0], u.z - q[2]) < 8; }) || this.villagers.some(v => !v.mem.hidden && Math.hypot(u.x - v.x, u.z - v.z) < 6))); if (in_) this.danger = S.tick;
    const mode = this.s.alarm ?? 'auto', now = mode === 'shelter' || S.tick - this.danger < ALARM;
    // A bucket or a load left in a hidden worker's hands would otherwise
    // disqualify that worker from the watch for the whole alarm.
    if (now && !this.hiding) for (const u of this.villagers) {
      this.putBack(u);
      u.mem.fire = u.mem.fill = null;
      u.mem.pail = u.mem.empty = 0;
    }
    this.militia.update(S, mode, this.villagers.filter(u => !this.rescue.busy(u)),
      u => this.priority(u, 'militia'), u => this.person(u).trait === 'brave',
      u => remember(this.person(u), this.s.wave, 'militia'));
    if (now !== this.hiding) { this.hiding = now; S.emit('hide', 'bell', now ? mode === 'shelter' ? 'Villagers ordered to shelter' : 'Raiders are in, the villagers run for cover' : 'The villagers go back to work', B); }
  }
  private better(kind: BuildingKind) { return this.knows({ lumber: 'saws', quarry: 'picks', farm: 'crops' }[kind as 'farm'] ?? '-') ? 4 / 3 : 1; }
  private working(p: Place) {
    if (!p.staff.length || this.hiding || p.b.fire >= .06 || stageOf(p.b.wear)) return [];
    return p.staff.filter(u => !u.mem.load && u.mem.at === p.b.id && u.state === 'work');
  }
  /** How far a workplace has to carry what it makes. */
  private way(p: Place) { const to = this.depot(p.b.home[0], p.b.home[2])?.b.home ?? this.sim.s.bell; return Math.max(0, Math.hypot(to[0] - p.b.home[0], to[2] - p.b.home[2]) - 2.2); }
  /** The nearest place that takes goods. */
  private depot(x: number, z: number): Place | null { let best: Place | null = null, bd = 1e9; for (const p of this.places.values()) { const d = Math.hypot(p.b.home[0] - x, p.b.home[2] - z); if (d < bd && holds(p.kind) && this.usable(p) && p.b.fire < 0.06 && this.entrance(p.b)) { bd = d; best = p; } } return best; }
  private earn(dt: number) {
    const S = this.sim, s = this.s; let up = false;
    for (const p of this.places.values()) {
      this.spoil(p, p.b.wear); const site = s.sites[p.b.id], K = SITE[p.kind]; if (site.done < 1) { site.done = Math.min(1, site.done + dt / K.build); p.b.aux = site.done; if (site.done >= 1) { up = true; S.emit('raised', p.b.id, `${label(p.b.id)} is ready`, S.pos(p.b)); } continue; }
      const workers = this.working(p);
      const n = workers.length;
      p.b.aux = 1;
      p.b.busy = p.kind === 'house' ? (site.expanded ? 1 : 0) : K.hands ? n / K.hands :
        p.kind === 'pile' ? GOODS.reduce((a, g) => a * 5 + Math.min(4, Math.ceil((s.stock[g] / Math.max(1, this.cap)) * 4 - 0.02)), 0) / 124 : 0;
      if (!n || (K.makes && (s.stock[K.makes] >= this.cap || (site.waiting ?? 0) >= BASE.load * 2)) ||
        (p.kind === 'study' && !s.study) || p.kind === 'healer') continue;
      let effort = 0;
      for (const u of workers) {
        const v = this.person(u), trade = p.kind as Trade;
        effort += paceOf(v, trade);
        practise(v, trade, dt, s.wave);
      }
      if (K.makes) {
        // Nothing counts until it is set down.
        site.waiting = Math.min(BASE.load * 2, (site.waiting ?? 0) + K.rate * this.better(p.kind) * effort * dt / K.hands);
      } else if (p.kind === 'study' && s.study) s.study.left -= K.rate * effort * dt;
    }
    if (s.study && s.study.left <= 0) { const i = IDEAS.find(x => x.id === s.study!.id)!; s.known.push(i.id); s.study = null; this.assign(); this.dirty = true; S.emit('learnt', 'bell', `${i.name} worked out`, S.s.bell, { inferred: i.line, other: i.id }); if (i.id === 'armour') for (const u of S.units.home) if (u.type !== 'villager' && u.state !== 'down') this.pad(u); if (i.id === 'iron') S.orders.fire = S.orders.fire && this.knows('oil'); }
    for (const p of this.places.values()) if (p.kind === 'barracks' && s.sites[p.b.id].done >= 1) this.muster(p, dt);
    if (up) this.assign();
    // While awaiting an answer, keep one bed and one share of food for the
    // visitor. Other families can still move in. Auto never blocks growth.
    const waiting = s.guest && s.refugees === 'ask' ? 1 : 0;
    if (this.hiding || this.people + waiting >= this.room || s.stock.food < BASE.grow * (1 + waiting)) {
      s.grow = Math.max(s.grow, 2);
      return;
    }
    s.grow -= dt;
    if (s.grow > 0) return;
    s.grow = BASE.every;
    s.stock.food -= BASE.grow;
    const home = [...this.places.values()].filter(p => p.kind === 'house' && this.usable(p) && p.b.fire < .06 && this.entrance(p.b));
    const p = home[Math.floor(S.rand(S.tick, 77) * home.length)], at = p ? this.door(p.b) : S.s.bell;
    const u = this.arrive(at[0], at[2] + (p ? 0 : 2));
    this.person(u).history = [{ wave: s.wave, kind: 'joined' }];
    S.emit('born', u.id, 'A new villager moved in', [u.x, 0, u.z]);
  }
  private heal(u: Person, amount: number) {
    u.hp = Math.min(u.maxHp, u.hp + amount);
    if (u.wounds.length <= Math.ceil(u.maxHp - u.hp)) return;
    const i = u.wounds.findIndex(w => !w.off);
    if (i < 0) return; // what is gone does not grow back
    u.wounds.splice(i, 1);
    u.limp = limpOf(u.wounds, bodyKind(u.type));
    u.grip = gripOf(u.wounds, isBow(u.type));
    this.sim.emit('repair', u.id, label(u.id) + ' is on the mend', [u.x, u.y, u.z]);
  }
  /** Wounds close when nobody is fighting nearby. A healer speeds it up a lot. */
  private tend() {
    const S = this.sim, healers = [...this.places.values()].filter(p => p.kind === 'healer')
      .flatMap(p => this.working(p).map(u => ({ u, at: p.b.home })));
    const used = new Set<Person>();
    for (const u of S.units.home) {
      if (u.b.gone || u.state === 'down' || u.hp >= u.maxHp || S.units.list.some(o => o.side === 'raid' && able(o) && o.state !== 'retreat' && Math.hypot(o.x - u.x, o.z - u.z) < 9)) continue;
      const healer = healers.find(h => Math.hypot(h.at[0] - u.x, h.at[2] - u.z) < 14)?.u;
      if (healer) used.add(healer);
      this.heal(u, healer ? .09 * paceOf(this.person(healer), 'healer') : .018);
    }
    for (const u of used) practise(this.person(u), 'healer', 1, this.s.wave);
  }
  /** What has fallen and lies still is carried off for what it is worth. */
  private tidy() {
    const S = this.sim, t = S.tick; for (const b of S.bodies) {
      if (b.gone || b.frame || this.ownsTrapPart(b.origin??b.parent??b.id)) { this.still.delete(b); continue; } const stone = b.kind === 'boulder' || b.kind === 'bolt'; if (!stone && !(isPiece(b) && b.shifted)) { if (b.kind === 'ladder' && S.units.ladders.loose(b, 25 * HZ)) S.later(() => S.units.ladders.scrap(b)); continue; }
      const p = b.rb.translation(), q = b.rb.linvel(); if (p.y < -0.5) { S.later(() => S.discard(b)); continue; } if (b.fire > 0.02 || Math.hypot(q.x, q.y, q.z) > 0.15 || p.y > 1.1 || (!stone && S.links.some(l => l.a === b || l.b === b))) { this.still.delete(b); continue; }
      const from = this.still.get(b) ?? t; this.still.set(b, from); if (t - from < (stone ? 12 : 22) * HZ || (!stone && this.hiding)) continue;
      if (this.supporting(b) || [...this.jams.values()].some(j => j.debris === b.id)) continue;
      this.still.delete(b); this.dirty = true;
      S.later(() => { if (b.gone) return; if (!stone && !isWreck(b.id) && b.type && PRICE[b.type as Kind]) this.gain(times(PRICE[b.type as Kind], 0.3 * this.share(b))); S.discard(b); });
    }
  }

  // A wave number is a scheduling event. Do not reload a trap until the
  // last attacker, including anyone still waiting at the edge, is gone.
  private raidIds=new Set<string>();
  ownsTrapPart(id:string){ return this.raidIds.has(id); }
  fighting(){
    const S=this.sim;
    return !!this.pendingRaiders || S.units.list.some(u=>u.side==='raid'&&!u.b.gone&&u.state!=='down') || S.engines.threat();
  }
  private finishRaid(){
    const s=this.s,S=this.sim,plan=s.raidPattern!;
    const end=S.survey();
    const bills=assessTraps(plan,end);
    const canPay=!short(s.stock,resetTotal(bills).stock);
    const wait:ResetBill[]=[],reset:ResetBill[]=[];
    for(const bill of bills){
      const charge=GOODS.some(k=>bill.stock[k]);
      if(canPay||!charge)reset.push(bill);else wait.push(bill);
    }
    if(!this.pay(resetTotal(reset).stock))return;
    delete s.raidPattern;this.raidIds.clear();
    s.pending=[...s.pending??[],...wait];
    this.refit(plan,wait);
    const first=plan.pieces[0];
    if(first){
      const cost=resetTotal(reset).stock;
      const fee=GOODS.filter(k=>cost[k]).map(k=>cost[k]+' '+k).join(', ');
      S.emit('repair',first.id,wait.length?
        'Choose which traps to restore · '+wait.length+' waiting':
        (reset.length===1?'Trap reset':reset.length+' traps reset')+' · '+(fee||'Free'),[first.x,first.y,first.z]);
    }
    this.dirty=true;
  }
  private refit(plan:Pattern,waiting:ResetBill[]){
    const S=this.sim, ids=new Set(plan.pieces.map(p=>p.id));
    const lines=new Set(plan.fastenings.map(f=>f.id));
    // Keep existing external contacts if both their hosts survive.
    const adjacent=S.bp.fastenings.filter(f=>!lines.has(f.id)&&
      fasteningMembers(f).some(id=>ids.has(id))&&S.links.some(l=>l.id===f.id));
    // Sand scattered by the raid stays scattered until somebody tops it up.
    const beds=new Map(plan.pieces.map(p=>[p.id,S.traps.sand.wear(p.id)]));
    S.withdrawTrap(ids,lines);
    const parts=resetPieces(plan.pieces,waiting).map(p=>beds.get(p.id)===undefined?p:{...p,wear:beds.get(p.id)||undefined}),live=parts.filter(p=>!p.inactive);
    for(const p of parts){
      this.bought.delete(p.id);delete this.s.repairs![p.id];this.jams.delete(p.id);
      if(p.inactive)S.bp.pieces.push(p);else S.raise(p);
    }
    for(const f of [...plan.fastenings,...adjacent]){
      if(fasteningMembers(f).every(id=>S.body(id)))S.tie(f);
      else if(lines.has(f.id))S.bp.fastenings.push(f);
    }
    S.built(parts,[]);
    S.refresh();this.clear(live);this.dirty=true;
  }
  private fund(id:string){
    const S=this.sim,s=this.s,bill=s.pending?.find(b=>b.id===id);
    if(!bill||S.result)return;
    if(s.raidPattern||this.fighting())return this.no('Wait until the yard is clear');
    const plan=selectRigs(S.bp,bill.rigs);
    if(!plan.pieces.length||plan.pieces.some(p=>!p.inactive)||!this.pay(bill.stock))return;
    s.pending=s.pending!.filter(b=>b!==bill);
    this.refit(plan,[]);
    const p=plan.pieces[0];
    S.emit('repair',p.id,bill.name+' is ready',[p.x,p.y,p.z]);
  }

  /** Sends for help. Goods are only taken when somebody comes. */
  summon(who: Call) {
    const { name, price, needs, rest } = HELP[who], s = this.s, lock = IDEAS.find(i => i.id === needs)!, wait = Math.ceil((s.called?.[who] ?? 0) - s.time), g = short(s.stock, price);
    if (this.sim.result) return; if (!s.known.includes(needs)) return this.no(`${lock.name} has to be worked out first`); if (wait > 0) return this.no(`${name} can be used again in ${wait} s`); if (g) return this.no(`Not enough ${g}`);
    if (call(this.sim.units, who, true) && this.pay(price)) { s.called = { ...s.called, [who]: s.time + rest }; this.dirty = true; }
  }
  // ---- waves ----
  /** Which wave it is, seconds until the next, and whether some of this one still wait at the edge. */
  raid() { return { n: this.s.wave, next: this.s.next, pending: !!this.pendingRaiders }; }
  /** The next tick sends a raid. */
  dawn() { return this.s.next <= 1 / HZ; }
  private assessRaid() {
    const S = this.sim, s = this.s;
    if (!S.study || !Object.keys(S.study.entered).length) return;
    s.intel = learn(s.intel,S.study);
    S.study = observe();
    if (s.army !== 'zombies') { const now = S.survey(); s.scouted = scout(now.pieces, now.units); }
    this.coming = waveOf(s.seed,s.wave+1,s.level,s.army,s.intel,s.scouted,s.merciless);
    this.dirty = true;
  }
  private wave() {
    this.assessRaid();
    const S = this.sim, s = this.s, w = this.coming;
    // Keep service history separate from promotions.
    if (s.wave) for (const u of S.units.home) if (u.type !== 'villager' && !u.b.gone && u.state !== 'down' && S.tick - (this.bought.get(u.id) ?? -1e9) > 30 * HZ) {
      u.mem.held = ((u.mem.held as number) ?? 0) + 1;
    }
    S.units.war.refuse(shunned({ army: s.army ?? 'classic', seed: s.seed, chief: chief(s.army ?? 'classic', s.intel), intel: s.intel }).map(({ x, z }) => ({ x, z })));
    delete s.guest; s.wave = w.n; s.next += gapAfter(w.n, s.level); this.coming = waveOf(s.seed, w.n + 1, s.level, s.army,s.intel,s.scouted,s.merciless); if (!this.since) this.since = S.tick;
    let size = w.people.zombie ?? 0;
    if (s.army === 'zombies') {
      s.zombieReserve = (s.zombieReserve ?? 0) + size;
      // Bears are real queued units. Only ordinary walkers use the compact reserve.
      for (let i = 0; i < (w.people.zombear ?? 0); i++) {
        this.queue.push({ type: 'zombear', tough: 0 });
        size++;
      }
    } else {
      // Mix the ranks so shields and ladders arrive alongside the footmen.
      const folk = Object.entries(w.people) as [RaiderType, number][];
      while (folk.some(e => e[1] > 0)) {
        for (const e of folk) if (e[1] > 0) {
          e[1]--;
          this.queue.push({ type: e[0], tough: w.tough });
          size += raidBodies(e[0]);
        }
      }
    }
    const side = feints({ army: s.army ?? 'classic', seed: s.seed, chief: chief(s.army ?? 'classic', s.intel), intel: s.intel }); this.show = side && { side, at: S.tick + FEINT.wait * HZ };
    if (side) {
      const few = decoys(w.people); for (const q of this.queue) if (few[q.type]) few[q.type]!--; else q.real = true;
      this.queue.sort((a, b) => Number(!!a.real) - Number(!!b.real));
    }
    // Keep a lane for each machine, even when the previous wave is still here.
    const live = S.engines.list.filter(e => e.side === 'raid' && e.alive);
    const occupied = live.map(e => S.pos(e.b)[0]);
    let room = S.units.raidRoom();
    const lanes = Array.from({length: ENGINE_LIMIT}, (_,i) => (i - (ENGINE_LIMIT - 1) / 2) * 3.15);
    let back = 0;
    w.engines.forEach((type, i) => {
      const { storeys } = tallFor(type, s.scouted?.wall), bodies = comingWith(type, storeys);
      if (occupied.length >= ENGINE_LIMIT || room < bodies) return;
      const desired = (i - (w.engines.length - 1) / 2) * Math.min(5.5, 22 / Math.max(1, w.engines.length - 1));
      const x = (live.length ? lanes : [desired]).filter(x => occupied.every(at => Math.abs(at - x) >= 3))
        .sort((a,b) => Math.abs(a - desired) - Math.abs(b - desired))[0];
      if (x === undefined) return;
      occupied.push(x);
      room -= bodies;
      // Furthest forward the crew can haul. Artillery stops at bell range.
      const z = type === 'trebuchet' ? S.s.entry.z1 + 8 // beyond every bow on the wall
        : rolls(type) ? S.s.build.z1 + 10 : S.s.build.z1 + 5.2;
      const own = S.bodies.filter(b => !b.gone && isPiece(b) && !b.parent && b.side !== 'raid'), hot = type === 'trebuchet' && throwsFire(s.wave + back++, own.length ? own.filter(isWooden).length / own.length : 0, S.weather.rain);
      S.engines.bring(type, x, z, true, undefined, undefined, hot || undefined, storeys);
    });
    if(!s.raidPattern){
      // A pen may already have opened between raids. Keep its animal in
      // the design even though the save survey no longer counts it as stock.
      const yard = S.survey();
      const present = new Set(yard.pieces.map(p => p.id));
      for (const p of S.bp.pieces) {
        if (!p.assembly || !animal(p.gear?.kind) || present.has(p.id)) continue;
        if (S.body(p.id)?.animal || S.units.escaped.has(p.id)) yard.pieces.push(p);
      }
      const start=captureTraps(yard);
      if(start.pieces.length){
        start.pieces=pruneCords(start.pieces,start.fastenings).map(p=>{
          const {motion,...part}=p;
          return p.gear?.kind==='slide'&&motion?.at?{...part,motion:{at:motion.at}}:part;
        });
        s.raidPattern=start;this.raidIds=new Set(start.pieces.map(p=>p.id));
        this.dirty=true;
      }
    }
    // Rebuild alone uses the authored positions and unspent reserves.
    // Live saves keep the actual slack and transforms.
    const now = S.survey('pattern'), ids = new Set(now.pieces.map(p => p.id)), still = this.broke().filter(p => !ids.has(p.id)), pieces = [...now.pieces.filter(p => !p.assembly && !isTrap(p.kind)).map(({ wear: _, ...p }) => p), ...still], mine = new Set(pieces.map(p => p.id));
    // A contact tie, two independent ropes and a routed rope may all share endpoints.
    const seen = new Set<string>();
    const ties = [...now.fastenings, ...(s.castle?.ties ?? [])].filter(f => {
      const key = fasteningKey(f);
      if (seen.has(key) || !fasteningMembers(f).every(id => mine.has(id))) return false;
      seen.add(key);
      return true;
    });
    s.castle = { pieces, ties };
    const fresh = joining(s.army ?? 'classic', w.n, true);
    rearm(S.units); this.manned = true; S.emit('wave', 'bell', `Wave ${w.n}${w.big ? ', a large one' : ''}${fresh && '. ' + fresh}`, [0, 0, S.s.entry.z0], { power: size });
  }
  private get pendingRaiders() { return this.queue.length + (this.s.zombieReserve ?? 0); }
  private admit() {
    const S = this.sim, e = S.s.entry;
    let room = S.units.raidRoom();
    for (let k = 0; k < 3 && this.pendingRaiders && room; k++) {
      const type = this.queue[0]?.type ?? 'zombie';
      const real = this.queue[0]?.real, half = this.show && type !== 'zombie' ? Number((this.show.side === 'right') !== !!real) : -1; if (real && this.show && S.tick < this.show.at) break;
      if (room < raidBodies(type)) break; // A mount and its riders arrive together.
      for (let i = 0; i < 12; i++) {
        const bias = type === 'zombie' && this.s.intel && i < 6 && S.rand(S.tick+k,61) < .30;
        const lane = S.rand(S.tick + k * 13,i);
        const x = e.x0 + .6 + (half >= 0 ? (lane + half) / 2 : bias ? (lane + Number(this.s.intel?.side === 'right'))/2 : lane) * (e.x1-e.x0-1.2);
        const z = e.z0 + .6 + S.rand(S.tick + k * 13, i + 50) * (e.z1 - e.z0 - 1.2);
        if (!S.units.clearEntry(type, x, z)) continue;
        S.units.recruit(type, x, z);
        room -= raidBodies(type);
        if (this.queue.length) this.queue.shift();
        else this.s.zombieReserve = this.s.zombieReserve! - 1;
        break;
      }
    }
  }

  // ---- villagers ----
  /** Only give work to a building with a clear approach from the village.
   * The fallback used when evacuating a ruin can be on the far side of a wall. */
  private entrance(b: Body, k = 0, region = this.sim.units.war.home): V3 | undefined {
    const S = this.sim, n = S.nav, [w, , d] = b.dims, q = S.rotation(b);
    const out: V3[] = [[0, 0, d / 2 + 0.5], [w / 2 + 0.5, 0, 0.2], [-w / 2 - 0.5, 0, -0.2],
      [w * 0.3, 0, d / 2 + 0.5], [-w * 0.3, 0, d / 2 + 0.5], [0, 0, -d / 2 - 0.5]];
    const ok = out.map(o => plus(b.home, rot(q, o))).filter(p => {
      const c = n.cell(p[0], p[2]);
      return c >= 0 && !n.blocked[1][c] && (S.units.war.comp[c] === region || S.tick === 0);
    });
    return ok.length ? ok[k % ok.length] : undefined;
  }
  door(b: Body, k = 0): V3 {
    const door = this.entrance(b, k);
    if (door) return door;
    const n = this.sim.nav, c = n.nearestFree(Math.max(0, n.cell(b.home[0], b.home[2] + b.dims[2] / 2 + 0.5)), 1);
    return [n.x(c), 0, n.z(c)];
  }
  private goIn(u: Person, b: Body) { u.mem.hidden = b.id; u.b.col.setEnabled(false); u.b.rb.setGravityScale(0, true); u.b.rb.setTranslation({ x: b.home[0], y: u.hh + u.r, z: b.home[2] }, true); u.b.rb.setLinvel(v([0, 0, 0]), true); this.sim.units.go(u, null); this.sim.units.note(u, 'hide', `Hiding in ${label(b.id)}`); }
  /** Someone who died in there stays dead: what is left of them lies by the door, or is gone already. */
  comeOut(u: Person) { const b = this.sim.body(u.mem.hidden as string); u.mem.hidden = null; u.mem.job = ''; if (u.b.gone) return; const at = b ? this.door(b, u.i) : [u.x, 0, u.z]; u.b.col.setEnabled(true); u.b.rb.setGravityScale(1, true); this.put(u, at[0], at[2]); if (u.state !== 'down') this.sim.units.note(u, 'guard', 'Coming out again'); }
  /** Check a real standing spot within tool reach before spending any stores. */
  private repairReachable(b: Body) {
    if (b.kind === 'building') return !!this.entrance(b);
    const S = this.sim, war = S.units.war, [x, , z] = S.pos(b);
    for (const dx of [-.85, 0, .85]) for (const dz of [-.85, 0, .85]) {
      const c = S.nav.cell(x + dx, z + dz);
      if (c >= 0 && !S.nav.blocked[1][c] && war.comp[c] === war.home) return true;
    }
    return false;
  }
  /** One job at a time between raids. Use the same prices and repair queue
   * as a direct order. Never spend the reserve or restore a trap this way. */
  private maintain() {
    const S = this.sim, s = this.s;
    if (s.upkeep === false || !s.wave || this.hiding || this.fighting()) return;
    if (Object.keys(s.repairs!).some(id => {
      const b = S.body(id);
      return b && this.inZone(b.home);
    })) return;
    const free = this.villagers.some(u => able(u) && !u.mem.hidden && S.units.war.at(u) === S.units.war.home && !u.mem.arms && !u.mem.load && !u.mem.fire &&
      !this.rescue.busy(u) && !this.militia.has(u) && !this.tasks.has(u) && this.priority(u, 'repair') !== 'never' &&
      (!u.mem.site || this.priority(u, 'repair') === 'prefer'));
    if (!free) return;
    const pieces = S.bodies.filter(b => !b.gone && !b.frame && !b.parent && !b.shifted && b.side !== 'raid' &&
      b.wear >= .1 && b.fire < .05 && !isWreck(b.id) && !this.ownsTrapPart(b.id) && this.inZone(b.home) &&
      this.repairReachable(b) &&
      (b.kind === 'building' || b.kind === 'gate' || b.kind === 'stone' || b.type === 'post' || b.kind === 'board'))
      .sort((a, b) => b.wear - a.wear);
    for (const b of pieces) {
      const cost = this.costToMend(b);
      if (!GOODS.some(g => cost[g]) || GOODS.some(g => cost[g] && s.stock[g] - cost[g]! < RESERVE[g])) continue;
      this.mend(b.id);
      break;
    }
  }
  /** One worker per job. A rescue takes priority over starting the next repair. */
  private dispatch() {
    const S = this.sim, repairs = this.s.repairs!;
    for (const [gate,j] of this.jams) if (!S.body(gate) || !S.body(j.debris)) this.jams.delete(gate);
    const jobs = new Map<Body, 'clear' | 'repair'>();
    for (const j of this.jams.values()) if (j.clearing) jobs.set(S.body(j.debris)!, 'clear');
    for (const id of Object.keys(repairs)) {
      const b = S.body(id);
      if (!b || b.gone || b.wear <= 0) delete repairs[id];
      else if (!jobs.has(b) && b.fire < 0.05 && this.inZone(b.home)) jobs.set(b, 'repair');
    }
    const ready = this.villagers.filter(u => able(u) && !u.mem.load && !u.mem.arms && !u.mem.fire && !this.militia.has(u));
    this.rescue.dispatch(this, ready.filter(u => !this.tasks.has(u)), u => this.priority(u, 'rescue'));
    const pool = ready.filter(u => !this.rescue.busy(u) && this.priority(u, 'repair') !== 'never' &&
      (S.tick === 0 || S.units.war.at(u) === S.units.war.home));
    for (const [u, task] of this.tasks) {
      if (!pool.includes(u) || jobs.get(task.b) !== task.kind) this.tasks.delete(u);
      else jobs.delete(task.b);
    }
    if (this.hiding) return;
    for (const [b, kind] of jobs) {
      const p = S.pos(b);
      const score = (u: Person) => (this.priority(u, 'repair') === 'prefer' ? -80 : 0) +
        (u.mem.site ? 18 : 0) + Math.hypot(u.x-p[0], u.z-p[2]) - 50 * (paceOf(this.person(u), 'repair') - 1);
      const u = pool.filter(u => !this.tasks.has(u)).sort((a,b) => score(a)-score(b))[0];
      if (u) this.tasks.set(u, { kind, b, progress: 0 });
    }
  }
  private serve(u: Person) {
    const task = this.tasks.get(u);
    if (!task) return false;
    const { b, kind } = task, S = this.sim, U = S.units;
    if (b.gone || b.fire > 0.05) return false;
    if (kind === 'clear' && ![...this.jams.values()].some(j => j.clearing && j.debris === b.id)) return false;
    const p = S.pos(b), dest: V3 = b.kind === 'building' ? this.door(b, u.i) : p;
    const why = kind === 'clear' ? 'Clearing the gate' : `Mending ${label(b.id)}`;
    u.mem.at = null; u.mem.job = ''; u.face = null;
    const reach = b.kind === 'building' ? 0.78 : b.kind === 'engine' ? Math.max(b.dims[0], b.dims[2])/2 + 0.85 : 1.25;
    if (Math.hypot(u.x - dest[0], u.z - dest[2]) > reach) {
      U.go(u, { x: dest[0], z: dest[2], r: reach * 0.7, why }, { map: S.nav.homeDanger, fear: 1 });
      U.note(u, 'return', why); return true;
    }
    U.go(u,null); U.root(u); u.face = p;
    u.pose = ANIM.repair; u.poseT = (S.tick % HZ) / HZ; U.note(u, 'repair', why);
    if (kind === 'clear') {
      if (++task.progress < HZ) return true;
      S.emit('salvage', b.id, 'Gate cleared', p); S.later(() => { if (!b.gone) S.discard(b); });
    } else {
      const v = this.person(u);
      const paid = this.s.repairs!, was = b.wear, amount = Math.min(paid[b.id] ?? 0, was, 0.14 * paceOf(v, 'repair') / HZ);
      if (amount > 0) practise(v, 'repair', 1 / HZ, this.s.wave);
      b.wear = Math.max(0, was - amount); paid[b.id] -= amount;
      if (b.kind === 'building') this.stage(b, was);
      if (b.type === 'sand') S.traps.sand.level(b);
      if (b.type === 'moat') S.moats.level(b);
      const e = S.engines.find(b.id); if (e) { b.hp = 1 - b.wear; e.hp = b.hp * e.maxHp; }
      if (b.wear > 0 && paid[b.id] > 1e-6) return true;
      if (e && b.wear < 0.02) S.engines.mended(b);
      remember(v, this.s.wave, 'mended', { other: b.id });
      delete paid[b.id]; S.emit('repair', b.id, `Finished work on ${label(b.id)}`, p);
    }
    this.tasks.delete(u); this.dirty = true; return true;
  }
  /** An armful on its way to the nearest stockpile. It counts when it is set down. */
  private carry(u: Person) {
    const S = this.sim, U = S.units, due = (S.tick + u.i) % 30 === 0, good = u.mem.good as Good; let to = this.places.get(u.mem.drop as string); if (!to || due) { to = this.depot(u.x, u.z) ?? undefined; u.mem.drop = to?.b.id ?? null; }
    if (S.tick < Number(u.mem.lift)) { U.root(u); u.pose = ANIM.carry; u.face = null; U.note(u, 'work', `Picking up ${good}`); return; }
    const B = S.s.bell, dest: V3 = to ? this.door(to.b, u.i) : [B[0], 0, B[2] + 1.4], why = `Carrying ${good} to ${to ? label(to.b.id) : 'the bell'}`, r = to ? 0.7 : 1.1; u.mem.at = null; u.mem.job = ''; u.face = null; u.pose = ANIM.carry; u.slow = u.equipment === 'villager' ? .86 * 1.25 : .86;
    if (Math.hypot(u.x - dest[0], u.z - dest[2]) > r) { U.go(u, { x: dest[0], z: dest[2], r: r * 0.6, why }, { map: S.nav.homeDanger, fear: 1 }); U.note(u, 'return', why); return; }
    const n = Number(u.mem.load); U.go(u, null); this.gain({ [good]: n }); u.mem.load = 0; this.dirty = true; S.emit('delivered', u.id, `Set down ${Math.round(n)} ${good}`, dest, { other: to?.b.id ?? 'bell', power: n });
  }
  /** A raider helps themself. What they took is theirs until they are brought down. */
  steal(u: Person) { const s = this.s.stock, g = [...GOODS].sort((a, b) => s[b] - s[a])[0], n = Math.min(BASE.grab, Math.floor(s[g])); if (n < 1) return; s[g] -= n; u.mem.load = n; u.mem.good = g; this.dirty = true; this.sim.emit('looted', u.id, `${label(u.id)} took ${n} ${g}`, [u.x, u.y, u.z], { power: n }); }
  /** Whatever somebody drops on the way. Loot comes back to you, an armful of your own is trodden into the mud. */
  dropped(u: Person) { const n = Number(u.mem.load ?? 0); u.mem.load = 0; if (n && u.side === 'raid') { this.refund({ [u.mem.good as Good]: n }); this.dirty = true; this.sim.emit('recovered', u.id, `Got ${n} ${u.mem.good} back from ${label(u.id)}`, [u.x, u.y, u.z], { power: n }); } }
  think(u: Person) {
    const S = this.sim, U = S.units, t = S.tick; u.pose = 0; u.poseT = 0; if (u.mem.hidden && this.militia.has(u)) this.comeOut(u); if (u.mem.arms && u.mem.hidden === u.mem.arms) { u.pose = ANIM.hide; u.b.rb.setLinvel(v([0, 0, 0]), false); return; } if (u.mem.hidden) { if ((u.mem.arms && this.s.alarm !== 'shelter') || !this.hiding || (S.body(u.mem.hidden as string)?.fire ?? 1) > 0.25) this.comeOut(u); else { u.pose = ANIM.hide; const p = u.b.rb; p.setLinvel(v([0, 0, 0]), false); return; } }
    const due = (t + u.i) % 10 === 0; if (due && U.war.dodge(u)) return; if (u.state === 'dodge') { if (!due) return; u.mem.job = ''; u.state = 'guard'; u.reason = ''; }
    const walk = (p: V3, why: string, state: 'return' | 'hide' | 'work' = 'return', r = 0.25) => { U.go(u, { x: p[0], z: p[2], r, why }, { map: S.nav.homeDanger, fear: 1 }); U.note(u, state, why); };
    if (u.mem.arms && this.s.alarm !== 'shelter') { // an order for a soldier goes on whoever is in the yard
      const b = S.body(u.mem.arms as string); u.face = null; if (!b || b.gone) { u.mem.arms = null; return; } const at = this.door(b);
      if (Math.hypot(at[0] - u.x, at[2] - u.z) < 0.8) S.later(() => { if (!b.gone && !u.b.gone && u.state !== 'down' && u.mem.arms === b.id) { this.goIn(u, b); U.note(u, 'work', `Putting on gear in ${label(b.id)}`); } }); else walk(at, `Off to ${label(b.id)} to take up arms`); return;
    }
    if (this.militia.think(S, u)) return;
    if (this.hiding) {
      u.mem.at = null; u.face = null; let b = u.mem.shelter ? S.body(u.mem.shelter as string) : undefined; if (!b || stageOf(b.wear) || b.fire > 0.1 || due) { const all = [...this.places.values()].filter(p => p.b.dims[1] > 1 && p.b.fire < 0.1 && this.usable(p)), far = (p: Place) => Math.hypot(p.b.home[0] - u.x, p.b.home[2] - u.z) - (p.kind === 'house' ? 3 : 0); b = all.sort((x, y) => far(x) - far(y))[0]?.b; u.mem.shelter = b?.id ?? null; }
      if (!b) { const B = S.s.bell, d = Math.hypot(u.x - B[0], u.z - B[2]); if (d > 3) walk([B[0] + (u.i % 2 ? 1.6 : -1.6), 0, B[2] - 2], 'Running to the bell', 'hide', 0.8); else { u.pose = ANIM.cower; u.poseT = 0.5; U.root(u); U.note(u, 'hide', 'Nowhere to hide'); } return; }
      const at = this.door(b, u.i); if (Math.hypot(at[0] - u.x, at[2] - u.z) < 0.8 || Math.hypot(b.home[0] - u.x, b.home[2] - u.z) < Math.max(b.dims[0], b.dims[2]) / 2 + 0.75) { const to = b; S.later(() => { if (!to.gone && !u.b.gone && u.state !== 'down') this.goIn(u, to); }); } else walk(at, `Running to ${label(b.id)}`, 'hide'); return;
    }
    // a fire close to home comes before everything else
    if (due) { const f = this.blaze(u); u.mem.fire = f?.id ?? null; } const f = u.mem.fire ? S.body(u.mem.fire as string) : undefined;
    if (f && f.fire > 0.03) {
      u.pose = ANIM.water; u.mem.pail = 1;
      u.mem.at = null; u.mem.job = '';
      if (u.mem.empty) {
        const B = S.s.bell, well: V3 = [B[0],0,B[2]+1.4];
        if (Math.hypot(u.x-well[0],u.z-well[2]) > 1.1) {
          u.poseT = .9; // empty bucket on the return trip
          walk(well, 'Refilling water at the bell', 'return', 0.7); return;
        }
        // It takes a second to draw it full.
        const k = t - Number(u.mem.fill ??= t); if (k < 60) { U.root(u); U.go(u, null); u.poseT = .5 + k / 60 * .19; U.note(u, 'repair', 'Drawing water at the bell'); return; }
        u.mem.empty = 0; u.mem.fill = null;
      }
      const p = S.pos(f), r = Math.max(f.dims[0], f.dims[2]) / 2 + 1.5, d = Math.hypot(p[0] - u.x, p[2] - u.z); if (d < r + 0.4) { U.root(u); u.face = p; u.pose = ANIM.throw; u.poseT = ((t + u.i * 7) % HZ) / HZ; U.note(u, 'repair', `Throwing water on ${label(f.id)}`); if ((t + u.i * 7) % HZ === 30) { S.fire.douse(f, 0.42, u.id); remember(this.person(u), this.s.wave, 'fire', { other: f.id }); u.mem.empty = 1; } } else { const n = S.nav, c = n.nearestFree(Math.max(0, n.cell(p[0] + ((u.x - p[0]) / d) * r, p[2] + ((u.z - p[2]) / d) * r)), 1); walk([n.x(c), 0, n.z(c)], `Running with water for ${label(f.id)}`, 'return', 0.3); } return;
    }
    if (u.mem.pail) { // the fire is out: down with the bucket
      const k = t - Number(u.mem.fill = u.mem.pail === 1 ? t : u.mem.fill); u.mem.pail = 2; u.mem.empty = 0; if (k < 60) { U.root(u); U.go(u, null); u.pose = ANIM.water; u.poseT = .7 + k / 60 * .18; U.note(u, 'repair', 'Setting the bucket down'); return; }
      u.mem.pail = 0; u.mem.fill = null;
    }
    if (due && !u.mem.fire) {
      // A worker downwind of a blaze steps out of its plume. The bucket crew can approach.
      const [x,z] = S.weather.wind, speed = Math.hypot(x,z) || 1;
      for (const p of this.places.values()) if (p.b.fire > 0.55) {
        const dx = u.x - p.b.home[0], dz = u.z - p.b.home[2], along = (dx*x + dz*z) / speed;
        if (along > 0 && along < 4 && Math.abs(dx*z-dz*x) < 1.55*speed) {
          u.mem.smoke = t + HZ; u.mem.job = ''; u.mem.at = null;
          walk([u.x-z*2/speed,0,u.z+x*2/speed], 'Moving out of smoke'); break;
        }
      }
    }
    if (t < Number(u.mem.smoke ?? 0)) return;
    if (u.mem.load) return this.carry(u); if (this.rescue.think(this, u) || this.serve(u)) return;
    const b = u.mem.site ? S.body(u.mem.site as string) : undefined; if (b && !stageOf(b.wear) && b.fire < 0.06) {
      const k = this.places.get(b.id)?.staff.indexOf(u) ?? 0; if (u.mem.job !== 'work' || (due && t % 300 < 10)) { const p = this.door(b, k * 3 + (b.slot % 2)); u.mem.job = 'work'; u.mem.wx = p[0]; u.mem.wz = p[2]; } const x = u.mem.wx as number, z = u.mem.wz as number;
      if (Math.hypot(x - u.x, z - u.z) < 0.5) { const site = this.s.sites[b.id], good = SITE[b.type as BuildingKind].makes, full = !!good && this.s.stock[good] >= this.cap; if (good && !full && (site.waiting ?? 0) >= BASE.load) { site.waiting! -= BASE.load; u.mem.load = BASE.load; u.mem.good = good; u.mem.from = b.id; u.mem.drop = null; u.mem.lift = t + 66; return this.carry(u); }
        if (u.goal) U.go(u, null); u.mem.at = b.id; u.face = S.pos(b); u.pose = ANIM.work; u.poseT = ((t + (u.seed % 50)) % 66) / 66; U.note(u, 'work', full ? `No room for more ${good}` : `Working at ${label(b.id)}`); } else { u.mem.at = null; walk([x, 0, z], `Going to work at ${label(b.id)}`); } return;
    }
    u.mem.at = null; if (!due) return; // nothing to do: a stroll near the bell
    if (u.mem.job !== 'idle' || t > (u.mem.until as number)) { u.mem.job = 'idle'; u.mem.until = t + 400 + (u.seed % 400); const B = S.s.bell, a = S.rand(t, u.i) * 6.283, d = 2.4 + S.rand(t, u.i + 99) * 2.4, n = S.nav, c = n.nearestFree(Math.max(0, n.cell(B[0] + Math.cos(a) * d, B[2] + Math.sin(a) * d)), 1); if (U.war.comp[c] === U.war.at(u)) U.go(u, { x: n.x(c), z: n.z(c), r: 0.3, why: 'Looking for something to do' }, { map: n.homeDanger, fear: 1 }); }
    U.note(u, 'guard', 'Waiting for work'); if (U.arrived(u)) U.go(u, null);
  }
  /** The nearest thing of ours on fire, for at most three people. */
  private blaze(u: Person): Body | null { const S = this.sim; let best: Body | null = null, bd = 16; for (const b of S.bodies) { if (b.gone || b.frame || b.fire < 0.06 || b.side === 'raid' || !isWooden(b) || b.parent) continue; const d = Math.hypot(b.home[0] - u.x, b.home[2] - u.z) - (b.kind === 'building' ? 4 : 0); if (d < bd && S.units.list.filter(o => o !== u && o.mem.fire === b.id).length < (b.kind === 'building' ? 3 : 2)) { bd = d; best = b; } } return best; }

  // ---- for the screen ----
  /** How far off the screen's picture is. Null when nothing new needs telling. */
  report(force = false): { ledger: Ledger; survey: boolean } | null {
    const S = this.sim, t = S.tick; if (!force && t - this.sent < 30 && !(this.dirty && t - this.sent >= 10)) return null; this.sent = t; const survey = this.dirty; this.dirty = false; return { ledger: this.ledger(), survey };
  }
  private ledger(): Ledger {
    const S = this.sim, s = this.s, income = { wood: 0, stone: 0, food: 0 }, hands: Record<string, number> = {}, ways: Record<string, number> = {};
    for (const p of this.places.values()) {
      const K = SITE[p.kind];
      hands[p.b.id] = p.staff.length;
      if (!K.makes) continue;
      ways[p.b.id] = this.way(p);
      if (p.b.fire >= .06 || !this.usable(p) || this.hiding || s.stock[K.makes] >= this.cap) continue;
      for (const u of p.staff) if (!this.tasks.has(u) && !u.mem.fire && !this.rescue.busy(u) && !this.militia.has(u))
        income[K.makes] += yieldOf(p.kind, ways[p.b.id], 1, this.better(p.kind) * paceOf(this.person(u), p.kind as Trade));
    }
    // Count riders while the whole formation is waiting off the field.
    const reserves = (s.zombieReserve ?? 0) + this.queue.reduce((n, q) => n + raidBodies(q.type), 0);
    const fullRefunds: string[] = [];
    for (const [id, tick] of this.bought) {
      if (S.tick - tick >= GRACE) continue;
      const b = S.body(id);
      if (b && !b.gone && this.fullRefund(b)) fullRefunds.push(id);
    }
    const V = this.villagers, gone = this.broke(), roster = V.map(u => this.row(u)); return { ...structuredClone({ ...s, castle: undefined,raidPattern:undefined }), fullRefunds, roster, pausedSites: this.pausedSites, fighting:this.fighting(), broke: gone.length, again: priceOf({ pieces: gone }), jams: [...this.jams].map(([gate,j]) => ({gate,...j})), cap: this.cap, room: this.room, people: this.people, villagers: V.length, arms: Object.fromEntries([...this.places.values()].filter(p => p.recruit).map(p => [p.b.id, p.recruit!.mem.hidden === p.b.id ? 'inside' : 'coming'] as const)), idle: roster.filter(r => !r.job).length, hiding: this.hiding, income, ways, hands, coming: this.coming, reserves, left: reserves + S.units.activeRaiders() };
  }
  /** Everything needed to carry on later. */
  save(): Village {
    const S = this.sim, s = structuredClone(this.s); s.scouting = structuredClone(S.study); for (const u of S.units.list) { const n = Number(u.mem.load ?? 0), site = s.sites[u.mem.from as string]; if (!n || u.b.gone || u.state === 'down') continue; if (u.side === 'raid') s.stock[u.mem.good as Good] += n; else if (site) site.waiting = (site.waiting ?? 0) + n; } // nobody carries anything in a save
    for (const p of this.places.values()) {
      const u = p.recruit;
      if (u && !u.b.gone && u.state !== 'down' && s.sites[p.b.id].queue?.length)
        s.sites[p.b.id].trainee = u.id;
    }
    s.aidPosts = S.units.home.filter(u => u.mem.sent && !u.b.gone && u.state !== 'down').map(u => u.id);
    const spills = S.traps.spills();
    if (spills.length) s.spills = spills;
    s.blocked = Object.fromEntries([...this.jams].map(([gate, j]) => [gate, { open: S.gateOpen(gate), clearing: j.clearing }]));
    s.downed = this.s.downed;
    s.raid = S.units.list.filter(u => u.side === 'raid' && !u.engine && saved(u) && !u.b.gone && u.state !== 'down' && u.state !== 'retreat' && S.nav.cell(u.x, u.z) >= 0).map(u => ({
      type: u.type as RaiderType, x: +u.x.toFixed(2), z: +u.z.toFixed(2), hp: u.hp, cap: u.cap || undefined,
      ...(u.type === 'dornak' && { crew: aboard(S.units, u).length }),
      ...(u.type === 'infernalGolem' && { crew: Number(u.mem.riders), carriage: Number(u.mem.carriage) }),
      ...(u.type === 'soulReaper' && { souls: Number(u.mem.souls ?? 0) }),
    }));
    if (this.queue.length) s.waiting = structuredClone(this.queue);
    if (s.raidPattern) {
      s.raidPattern.released = [...S.openedCatches];
      const alive = new Set([...(s.raidPattern.releasedAlive ?? []), ...S.units.releasedAlive()]);
      s.raidPattern.releasedAlive = s.raidPattern.pieces.filter(p => animal(p.gear?.kind) && alive.has(p.id)).map(p => p.id);
    }
    s.machines = S.engines.list.filter(e => e.side === 'raid' && e.alive).map(e => { const p = S.pos(e.b); return { type: e.type as 'ram', x: +p[0].toFixed(2), z: +p[2].toFixed(2), ...(e.haul !== undefined && { haul: e.haul }), hp: e.hp, lost: e.b.lost, ...(e.spec?.hot && { hot: true as const }), ...(e.b.storeys && { storeys: e.b.storeys }), ...(e.type === 'bastion' && { garrison: e.came ? aboard(S.units, e).length : GARRISON }), crew: e.came ? e.crew.length : e.need }; }); return s;
  }
}
