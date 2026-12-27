// film.mjs <version> [shots, comma separated] [--still]: a knight takes a footman's LEFT (shield) arm off and kills him, in fixed shots for before and after. PORT=4427 unless told otherwise.
// Frames go to <version>/<shot>/0000.jpg at 30 a second, contact sheets to <version>/sheets/<shot>.jpg. NEVER change SCENES or a tick list between versions: the pictures are compared one to one.
// Nothing here follows the men or shakes: every camera is a fixed eye and look, worked out from the spot written in SCENES. A battle that plays out otherwise stops the film with an error.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { init, style, launch } from './lib.mjs';
const args = process.argv.slice(2), still = args.includes('--still'), [version, pick] = args.filter(a => !a.startsWith('--')), only = pick?.split(','), PORT = process.env.PORT || 4427;
if (!/^[\w-]+$/.test(version ?? '')) throw new Error('film.mjs <version> [shots] [--still]');
const OUT = new URL(`./${version}/`, import.meta.url).pathname.replaceAll('%20', ' '), span = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + i * by);
const FULL = span(-46, 120, 2) /* normal speed: 60 ticks a second, 30 pictures */, SLOW = span(-24, 48, .5) /* quarter speed */;
// from, at: where the knight and his victim stand at the cut (x, z), out of the battle itself. A camera looks at the middle between them:
// [ticks, angle, distance, eye height, look height]. Angle 0 looks the knight in the face over his victim, + goes round to his left, where the sword ends up and the arm may fly, - to his right, where the sword starts.
// GAME is the game's own camera at the start of a level, slid across without turning or zooming until the pair is in the middle.
const GAME = [3.39, 8.61, 13.05];
// The gallery stages no arm cut off a footman, so mix-10387 (nobody within 2.3 m) stands in for the staged scene of pair/film.mjs. Cameras stand further back than there, so that an arm, a shield or a sword flying 2 m stays in the picture.
const SCENES = {
  'mix-10387': { knight: 'knight-05', victim: 'footman-6', tick: 516, from: [3.23, 0], at: [4, .45], shots: { 'a-open-front': [FULL, 1.85, 6.2, 2.3, .7], 'b-open-close-slow': [SLOW, 1.85, 5, 2.1, .5], 'c-open-opposite': [FULL, -1.0, 6.2, 2.3, .7], 'c-open-opposite-slow': [SLOW, -1.0, 5.2, 2.3, .4] } },
  'foot-10892': { knight: 'knight-01', victim: 'footman-7', tick: 503, from: [-2.99, .46], at: [-2.39, 1.32], shots: { 'd2-foot10892-game': [FULL], 'd2-foot10892-close': [FULL, -1, 6.2, 2.7, .7], 'd2-foot10892-slow': [SLOW, -1, 5.2, 2.4, .4] } },
  'mix-12306': { knight: 'knight-04', victim: 'footman-7', tick: 750, from: [.87, 1.91], at: [1.63, 2.44], shots: { 'd1-mix12306-game': [FULL], 'd1-mix12306-close': [FULL, -1, 6.2, 2.7, .7], 'd1-mix12306-slow': [SLOW, -1, 5.2, 2.4, .4] } },
};
const view = (S, [, turn, d, high, look]) => { const x = (S.from[0] + S.at[0]) / 2, z = (S.from[1] + S.at[1]) / 2; if (turn === undefined) return [x + GAME[0], .6 + GAME[1], z + GAME[2], x, .6, z]; const a = Math.atan2(S.at[0] - S.from[0], S.at[1] - S.from[1]) + turn; return [x + Math.sin(a) * d, high, z + Math.cos(a) * d, x, look, z]; };
const b = await launch(), errs = [];
for (const [name, S] of Object.entries(SCENES)) { const mine = Object.entries(S.shots).filter(([n]) => !only || only.some(o => n.startsWith(o))); if (!mine.length) continue;
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => errs.push(`${name}: ${e.message.slice(0, 200)}`)); p.setDefaultTimeout(600000) /* without a graphics card a page or one picture can take minutes */; await p.addInitScript(init);
  await p.goto(`http://localhost:${PORT}${S.url ?? '/?debug'}`);
  if (!S.url) { const { id, bp, scenario } = JSON.parse(fs.readFileSync(new URL(`./battles/${name}.json`, import.meta.url)));
    await p.waitForFunction(() => window.lb?.useGame?.getState().loaded, null, { timeout: 600000 });
    await p.evaluate(async ([id, bp, scenario]) => { const g = lb.useGame.getState(); g.set({ gore: true, coach: -1, seen: scenario.groups.map(g => 'raid:' + g.type) }); await g.open(id); lb.useGame.getState().set({ bp, scenario: () => scenario }); await new Promise(r => setTimeout(r, 2500)); lb.useGame.getState().start(); }, [id, bp, scenario]);
    await p.waitForFunction(t => { const r = lb.useGame.getState().rec; return r?.ended || r?.frames.at(-1)?.tick > t; }, S.tick + 200, { timeout: 1800000 });
    // the game's own highlight film zooms towards the end of the recording, so every machine has to end it at the same tick, however late it noticed. 201 is where the Mac's films ended.
    await p.evaluate(end => { const g = lb.useGame.getState(), on = l => l.filter(x => x.tick <= end); g.set({ rec: { ...g.rec, frames: on(g.rec.frames), events: on(g.rec.events) }, playing: false, phase: 'review', cinema: true, sel: null }); }, S.tick + 201); }
  else await p.waitForFunction(() => window.lb?.useGame?.getState().rec && window.lb.camera, null, { timeout: 600000 });
  await p.addStyleTag({ content: style + 'body *{visibility:hidden} canvas{visibility:visible!important}' }); await p.waitForTimeout(3500);
  await p.evaluate(() => { for (let e = document.querySelector('canvas').parentElement; e && e !== document.body; e = e.parentElement) Object.assign(e.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', maxWidth: 'none', maxHeight: 'none', transform: 'none', margin: '0', padding: '0' }); dispatchEvent(new Event('resize')); });
  await p.waitForFunction(() => window.lb.camera); await p.evaluate(() => lb.camera.clearViewOffset()); await p.waitForTimeout(800);
  // a batch that was on its way when the recording was cut still landed on it, so it is cut again now that no more are asked for
  if (!S.url) await p.evaluate(end => { const g = lb.useGame.getState(), on = l => l.filter(x => x.tick <= end); g.set({ rec: { ...g.rec, frames: on(g.rec.frames), events: on(g.rec.events) } }); }, S.tick + 201);
  if (!S.url) { const head = await p.evaluate(() => lb.useGame.getState().rec.frames.at(-1).tick); if (head !== S.tick + 201) throw new Error(`${name}: the recording ends at ${head}, not ${S.tick + 201}`); }
  const w = await p.evaluate(who => lb.useGame.getState().rec.wounds.find(w => w.id === who && w.last), S.victim); if (w?.tick !== S.tick || w.by !== S.knight || w.part !== 'armL' || w.how !== 'cut') throw new Error(`${name}: the battle went another way: ${JSON.stringify(w)}`);
  // the film alone moves the battle's clock, the camera and the wall clock (slow frames make the game lower its own sky and detail, even half way through a shot)
  await p.evaluate(() => { let t = lb.player.cursor; Object.defineProperty(lb.player, 'cursor', { get: () => t, set: () => {}, configurable: true }); window.__seek = v => { t = v; }; window.__now = 1e6; performance.now = () => window.__now; window.__film = true; window.__hold(lb.camera); });
  // a sky already lowered while the battle ran is built afresh
  for (const quality of ['low', 'high']) { await p.evaluate(quality => lb.useGame.getState().set({ quality }), quality); await p.waitForTimeout(2500); }
  const see = (t, v) => p.evaluate(async ([t, v]) => { window.__view = v; window.__now += 10; lb.live.shake = 0; lb.live.t = 40; /* wind and clouds stand still at one moment, the same in every film */ window.__seek(t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, [t, v]);
  for (const [shot, C] of mine) { const v = view(S, C), dir = OUT + shot, ticks = still ? C[0].filter(t => [-46, -16, -2, 0, 8, 24, 48, 104].includes(t)) : C[0]; fs.mkdirSync(dir, { recursive: true });
    // every shot plays the battle from its beginning, two ticks a picture, so blood and dropped weapons lie the same whatever was filmed or watched before
    const lead = async n => { await p.evaluate(n => { window.__now = n; window.__seek(0); const g = lb.useGame.getState(); g.set({ rec: { ...g.rec } }); /* a new recording object: the game forgets all it had worked out for the old one */ lb.player.jumped++; }, 1e7 * (1 + Object.keys(S.shots).indexOf(shot)) + n); await p.waitForTimeout(500); for (let t = S.tick % 2; t < S.tick + C[0][0]; t += 2) await see(t, v); };
    if (!still) { await lead(0); for (const t of span(C[0][0], C[0].at(-1), 8)) await see(S.tick + t, v); await p.waitForTimeout(800); } // once through, so everything is loaded
    await lead(5e6); let i = 0; for (const t of ticks) { await see(S.tick + t, v); await p.screenshot({ path: `${dir}/${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); }
    fs.writeFileSync(`${OUT}${shot}.json`, JSON.stringify({ hit: S.tick, view: v, ticks })); execFileSync('/usr/bin/python3', [new URL('sheet.py', import.meta.url).pathname.replaceAll('%20', ' '), OUT, shot]); console.log(shot, ticks.length, await p.evaluate(() => lb.useGame.getState().quality)); }
  await p.close();
}
console.log(errs.slice(0, 5)); await b.close();
