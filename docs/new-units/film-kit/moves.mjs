// moves.mjs <port> <out dir> [only 0,3,..]: the movement reel, from real battles. Same battles, moments and cameras every round.
import fs from 'node:fs'; import { init, style, shot, launch } from './film.mjs';
// name, battle, who to follow, [from, to] ticks (or a rule), camera {a: angle from the way they face, d, h, look}, caption, sub, slow window
const at = (from, to, res = 'hit', n = 0, a = 60, b = 70) => ({ from, to, res, n, a, b });
export const CLIPS = [
  ['march', 'm-duel', 'footman-1', [120, 300], { a: 1.1, d: 4.2, h: 1.3 }, 'Footmen march in', 'Walking and running, real speed'],
  ['spear', 'm-duel', 'guard-01', at('guard-01', 'footman-2', 'hit', 0, 100, 60), { a: -1.75, d: 3.4, h: 1.5 }, 'Guard and footman', 'Spear against sword'],
  ['knight', 'm-duel', 'knight-04', at('footman-1', 'knight-04', 'parry', 0, 34, 90), { a: -1.4, d: 3.7, h: 1.4 }, 'Knight', 'Parries, turns and strikes'],
  ['shields', 'm-duel', 'guard-01', at('shield-2', 'guard-01', 'block', 1, 90, 170), { a: 1.4, d: 3.8, h: 1.4 }, 'Shield against shield', 'Guard and shield bearer'],
  ['archer', 'm-bows', 'archer-02', [225, 385], { a: -1.5, d: 2.7, h: 1.35 }, 'Archer', 'Nock, draw, loose'],
  ['orcbow', 'm-bows', 'orcbow-3', [340, 480], { a: 1.3, d: 3.2, h: 1.35 }, 'Orc bowman', 'Nock, draw, loose'],
  ['crossbow', 'm-bows', 'crossbow-05', [300, 500], { a: -1.0, d: 2.9, h: 1.35 }, 'Crossbowman', 'Aim, shoot, span the bow again'],
  ['shamble', 'm-horde', 'zombie-1', [130, 310], { a: .5, d: 6.2, h: 1.7 }, 'Zombies', 'The shamble in'],
  ['maul', 'm-horde', 'guard-01', at('zombie-2', 'guard-01', 'hit', 0, 40, 100), { a: 1.5, d: 3.8, h: 1.5 }, 'Zombies attack', 'Guards hold them off'],
  ['orcs', 'm-orcs', 'orc-1', [150, 325], { a: .9, d: 4.0, h: 1.4 }, 'Orcs charge', 'Walking and running, real speed'],
  ['brawl', 'm-orcs', 'knight-03', at('orc-2', 'knight-03', 'hit', 0, 50, 80), { a: 1.35, d: 3.6, h: 1.5 }, 'Orc and knight', 'Trading blows'],
  ['troll', 'm-orcs', 'troll-1', at('troll-1', 'guard-02', 'hit', 0, 150, 90), { a: 1.57, d: 7.5, h: 2.6, y: 1.2 }, 'Troll', 'Walks up and swings'],
  ['ladder', 'ladders-best', 'ladderman-1', [120, 330], { a: 1.1, d: 5.2, h: 1.6 }, 'Ladder carriers', 'Hurrying with a load'],
  ['wallside', 'ladders-starter', 'ladderman-1', [780, 1060], { a: 1.3, d: 4.6, h: 2, y: .7 }, 'Over the wall', 'Up the ladder, over the edge, down inside'],
  ['wallin', 'ladders-starter', 'footman-3', [960, 1260], { a: .5, d: 4.6, h: 2, y: .5 }, 'Over the wall', 'With a shield, seen from inside'],
  ['dogrun', 'm-dogs', 'plank-1', 'dog', { a: 1.4, d: 3.4, h: 1.0, y: .4 }, 'War dog', 'Out of the pen'],
  ['dogbite', 'm-dogs', 'plank-1', at('plank-1', '', 'hit', 0, 60, 120), { a: 2.4, d: 3.4, h: 1.7, y: .4 }, 'War dog attacks', 'Leap, bite, let go'],
  ['bearrun', 'm-bears', 'plank-1', 'bear', { a: 1.4, d: 4.8, h: 1.3, y: .6 }, 'Bear', 'Out of the pen'],
  ['bearhit', 'm-bears', 'plank-1', at('plank-1', '', 'hit', 0, 60, 120), { a: -1.2, d: 3.8, h: 1.4, y: .7 }, 'Bear attacks', 'With its whole weight'],
];
/** The big creatures' own reel: node moves.mjs <port> <out> units [only]. ev() finds an event: its type, whose it is, which one. */
const ev = (type, n = 0, a = 60, b = 90) => ({ ev: type, n, a, b });
export const UNITS = [
  ['dwalk', 'm-dornak', 'dornak', [150, 330], { a: .8, d: 8.5, h: 2.6, y: 1.5 }, 'Dornak', 'Walks up with three bowmen on its back'],
  ['dram', 'm-dornak', 'dornak', ev('slam', 1, 90, 110), { a: -1.4, d: 6.8, h: 2.4, y: 1.5 }, 'Dornak rams a palisade', 'Four tonnes against a wall'],
  ['dkneel', 'm-dornak', 'dornak', ev('kneel', 0, 30, 270), { a: -2.4, d: 5.8, h: 3.2, y: 1.5 }, 'Dornak lets its riders down', 'Kneels, and they climb off'],
  ['ddeath', 'gallery:dornak&only=death', 'dornak', ev('down', 0, 70, 230), { a: .9, d: 8.5, h: 2.8, y: 1.2 }, 'Dornak is killed', 'With its riders still aboard'],
  ['zrun', 'm-zombear', 'zombear', [125, 212], { a: 1.45, d: 5.4, h: 1.2, y: .8 }, 'Zombie bear', 'Runs at the nearest person'],
  ['zclimb', 'm-zombear', 'zombear-2', ev('climb', 0, 30, 215), { a: -1.35, d: 6, h: 2.2, y: 1.1 }, 'Zombie bear climbs a wall', 'Up, over and down with its claws'],
  ['zmaul', 'm-zombear', 'zombear-2', { from: 'zombear-2', to: '', res: 'hit', n: 0, a: 60, b: 110 }, { a: -1.5, d: 4, h: 1.5, y: 1 }, 'Zombie bear attacks', 'Rears up and throws itself in'],
  ['zdeath', 'm-bearkill', 'zombear-1', ev('down', 0, 50, 130), { a: 1.3, d: 4.6, h: 1.7, y: .7 }, 'Zombie bear is killed', 'In a real battle'],
  ['garm', 'gallery:golem&only=armshot', 'golem', ev('part', 0, 60, 170), { a: .4, d: 11, h: 1, y: .6 }, 'Golem', 'A ballista bolt takes its arm off'],
  ['gleg', 'gallery:golem&only=trap', 'golem', ev('part', 0, 60, 230), { a: .5, d: 9.5, h: 1.6, y: .5 }, 'Golem and a swinging log', 'The trap takes its leg off'],
  ['gcrawl', 'gallery:golem&only=crawl', 'golem', [430, 740], { a: .75, d: 9, h: .2, y: 0 }, 'Golem without a leg', 'Hauls itself on and grabs'],
];
if (process.argv[1].endsWith('moves.mjs')) {
  const units = process.argv[4] === 'units', SET = units ? UNITS : CLIPS, [port, out] = process.argv.slice(2), which = process.argv[units ? 5 : 4], only = which && !which.startsWith('--') ? which.split(',') : SET.map(c => c[0]), b = await launch(), errs = [], meta = {};
  fs.mkdirSync(out, { recursive: true });
  const list = SET.filter((c, i) => only.includes(c[0]) || only.includes(String(i))), jobs = [...new Set(list.map(c => c[1]))];
  await Promise.all([0, 1, 2].map(async () => { for (let battle; battle = jobs.shift();) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => errs.push(battle + ': ' + e.message)); await p.addInitScript(init);
    const staged = battle.startsWith('gallery:'); if (staged) { await p.goto(`http://localhost:${port}/?gallery&gore&t=0.5&scene=${battle.slice(8)}`); await p.waitForFunction(() => window.lb?.useGame?.getState().rec && window.lb.camera, null, { timeout: 120000 }); await p.addStyleTag({ content: style }); await p.waitForTimeout(3500); }
    else { const { id, bp, scenario } = JSON.parse(fs.readFileSync(new URL(`./bp/${battle}.json`, import.meta.url)));
    await p.goto(`http://localhost:${port}/?debug`); await p.waitForFunction(() => window.lb?.useGame?.getState().loaded, null, { timeout: 120000 }); await p.addStyleTag({ content: style });
    await p.evaluate(async ([id, bp, scenario]) => { const g = lb.useGame.getState(); g.set({ gore: true, coach: -1, seen: ['raid:footman'] }); await g.open(id); lb.useGame.getState().set(scenario ? { bp, scenario: () => scenario } : { bp }); if (!scenario) { const own = lb.useGame.getState().scenario; lb.useGame.setState({ scenario: () => ({ ...own(), weather: { sky: 'day', rain: 0, wind: [2, 1] } }) }); } await new Promise(r => setTimeout(r, 2500)); lb.useGame.getState().start(); }, [id, bp, scenario]);
    await p.waitForFunction(() => { const r = lb.useGame.getState().rec; return r?.ended || r?.frames.at(-1)?.tick > (r?.scenario.duration > 45 ? 3000 : 1100); }, null, { timeout: 90000 });
    await p.evaluate(() => lb.useGame.getState().set({ playing: false, phase: 'review', cinema: true, sel: null })); await p.addStyleTag({ content: 'body *{visibility:hidden} canvas,#cap,#cap *{visibility:visible!important}' });
    await p.evaluate(() => { for (let e = document.querySelector('canvas').parentElement; e && e !== document.body; e = e.parentElement) Object.assign(e.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', maxWidth: 'none', maxHeight: 'none', transform: 'none', margin: '0', padding: '0' }); dispatchEvent(new Event('resize')); });  await p.waitForFunction(() => window.lb.camera, null, { timeout: 20000 }); await p.evaluate(() => lb.camera.clearViewOffset()); await p.waitForTimeout(800); }
    for (const [name, , who, when, cam, cap, sub] of list.filter(c => c[1] === battle)) {
      const path = await p.evaluate(([who, when]) => { const r = lb.useGame.getState().rec, find = n => r.bodies.find(x => x?.id === n) ?? r.bodies.find(x => x?.type === n), S = r.frames[0].xf.length / r.frames[0].n; let u = find(who), span, hit;
        const ex = r.frames.flatMap(f => f.exchanges ?? []);
        const pos = (s, t) => { let i = r.frames.findIndex(f => f.tick >= t); if (i < 0) i = r.frames.length - 1; const f = r.frames[i], a = f.xf, o = s * S; return s < f.n ? [a[o], a[o + 1], a[o + 2]] : null; };
        if (Array.isArray(when)) span = when; else if (typeof when === 'string') { let t = 60; const z = pos(u.slot, 60); while (t < 1000 && Math.hypot(pos(u.slot, t)[0] - z[0], pos(u.slot, t)[2] - z[2]) < 400) t += 3; span = [t + 26, t + 160]; }
        else if (when.ev) { const m = r.events.filter(e => e.type === when.ev && (e.id === u.id || when.ev === 'part')); if (!m[when.n]) return { none: [...new Set(r.events.filter(e => e.id === u.id).map(e => e.type + '@' + e.tick))].join(' ') }; hit = m[when.n].tick; span = [hit - when.a, hit + when.b]; }
        else { const m = ex.filter(e => e.result === when.res && (r.bodies[e.from]?.id === when.from || r.bodies[e.from]?.type === when.from) && (!when.to || r.bodies[e.to]?.id === when.to)); if (!m[when.n]) return { none: ex.length }; hit = m[when.n].tick; span = [hit - when.a, hit + when.b]; }
        const foe = hit && ex.find(e => e.tick === hit && (e.from === u.slot || e.to === u.slot)), o = foe ? (foe.from === u.slot ? foe.to : foe.from) : null, pts = [];
        for (let t = span[0]; t <= span[1]; t += 2) { const a = pos(u.slot, t) ?? pts.at(-1), c = o === null ? null : pos(o, t); pts.push(c && a ? [(a[0] + c[0]) / 2, (a[1]), (a[2] + c[2]) / 2] : a); }
        // the way they are going, or facing the foe
        const A = o === null ? pts[0] : pos(u.slot, hit), B = o === null ? pts.at(-1) : pos(o, hit); return { span, hit, pts, face: Math.atan2(B[0] - A[0], B[2] - A[2]), end: r.frames.at(-1).tick }; }, [who, when]);
      if (path.none !== undefined) { errs.push(name + ': that moment does not happen in this battle ' + path.none); continue; }
      const QP = 500, P = path.pts.map(q => q.map(v => v / QP)), sm = P.map((_, i) => { const w = P.slice(Math.max(0, i - 14), i + 15); return [0, 1, 2].map(k => w.reduce((s, q) => s + q[k], 0) / w.length); });
      const ticks = []; for (let t = path.span[0]; t < path.span[1];) { ticks.push(t); t += path.hit && t > path.hit - 14 && t < path.hit + 18 ? 1 : 2; }
      meta[name] = { span: path.span, hit: path.hit };
      await shot(p, out + '/' + name, { ticks, cap, sub, cam: u => { const t = ticks[Math.max(0, Math.round(u * (ticks.length - 1)))], q = sm[Math.min(sm.length - 1, Math.round((t - path.span[0]) / 2))], a = path.face + cam.a + .12 * u; return [q[0] + Math.sin(a) * cam.d, q[1] - .8 + cam.h, q[2] + Math.cos(a) * cam.d, q[0], q[1] - .87 + (cam.y ?? .8), q[2]]; } });
    }
    await p.close(); } }));
  console.log(JSON.stringify(meta)); if (errs.length) console.log('ERRORS', errs.slice(0, 8)); await b.close();
}
