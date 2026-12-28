import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = (() => { const need = createRequire(import.meta.url); try { return need(process.env.HOME + '/code/tools/promo-studio/node_modules/playwright') /* the Mac's copy */; } catch { return need('playwright') /* setup.sh */; } })();
const SP = new URL('.', import.meta.url).pathname.replaceAll('%20', ' ').replace(/.$/, ''), FPS = 30, still = process.argv.includes('--still');
export const PORT = process.env.PORT || 4420;
export const init = () => {
  window.__log = []; window.__cap = -1;
  // the game and its gallery both hang things on window.lb: keep them all
  const L = {}; Object.defineProperty(window, 'lb', { get: () => L, set: v => { Object.assign(L, v); }, configurable: true });
  const f = window.fetch; window.fetch = async (...a) => { const r = await f(...a), ab = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const b = await ab(); b.__u = r.url; return b; }; return r; };
  const d = BaseAudioContext.prototype.decodeAudioData; BaseAudioContext.prototype.decodeAudioData = async function (b, ...r) { const u = b.__u, o = await d.call(this, b, ...r); o.__u = u; return o; };
  const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (n, ...r) { this.__to = n; return c.call(this, n, ...r); };
  const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (window.__cap >= 0 && !this.loop) window.__log.push({ f: window.__cap, u: this.buffer?.__u?.split('/').pop(), g: this.__to?.gain?.value ?? 1, p: this.__to?.__to?.pan?.value ?? 0, r: this.playbackRate.value }); return s.apply(this, a); };
  // the game may swap its camera at any time: whichever one draws the yard is held to the film's view
  window.__hold = c => { if (c.__o) return; c.__o = c.updateMatrixWorld;
    // the game reads this position to fade whoever stands at the lens, so it has to be the film's
    ['x', 'y', 'z'].forEach((k, i) => { let own = c.position[k]; Object.defineProperty(c.position, k, { get: () => window.__view ? window.__view[i] : own, set: v => { own = v; }, configurable: true, enumerable: true }); });
    // and the lens stays as it is at the start: the game's own highlight film zooms in late, at a moment that hangs on when the recording was stopped
    let own = c.fov, last; const lens = () => { if (last !== c.fov) { last = c.fov; c.updateProjectionMatrix(); } }; Object.defineProperty(c, 'fov', { get: () => window.__view ? 46 : own, set: v => { own = v; }, configurable: true, enumerable: true });
    c.updateMatrixWorld = function (...a) { const v = window.__view; if (v) { this.up.set(0, 1, 0); this.lookAt(v[3], v[4], v[5]); } lens(); return c.__o.apply(this, a); }; };
  // three.js tells developer tools about each renderer it makes: note the camera the yard is drawn with
  window.__THREE_DEVTOOLS__ = new EventTarget(); window.__THREE_DEVTOOLS__.addEventListener('observe', e => { const g = e.detail; if (!g?.isWebGLRenderer) return; const r = g.render; g.render = function (s, c) { if (c?.isPerspectiveCamera && c.aspect > 1.2 && s?.children?.length > 2) { window.lb.camera = c; if (window.__film) window.__hold(c); } return r.apply(this, arguments); }; });
  window.__cam = () => window.lb;
};
export const style = `nextjs-portal,[data-nextjs-toast]{display:none!important}#cap{position:fixed;left:0;right:0;bottom:44px;text-align:center;z-index:99999;font:600 34px/1.2 Georgia,serif;color:#f6ead0;text-shadow:0 2px 3px #000,0 0 14px #000}#cap small{display:block;font:400 20px/1.5 Georgia,serif;opacity:.92}`;
export async function shot(p, name, { ticks, cam, cap, sub = '' }) {
  fs.mkdirSync(`${name.startsWith("/") ? name : (process.env.FILM || SP + "/film") + "/" + name}`, { recursive: true });
  await p.evaluate(([cap, sub]) => { let d = document.getElementById('cap'); if (!d) document.body.append(d = Object.assign(document.createElement('div'), { id: 'cap' })); d.innerHTML = `${cap}<small>${sub}</small>`; }, [cap, sub]);
  // the film alone moves the clock: the replay's own director would keep setting it back
  await p.evaluate(() => { if (window.__locked) return; window.__locked = true; let t = lb.player.cursor; Object.defineProperty(lb.player, 'cursor', { get: () => t, set: () => {}, configurable: true }); window.__seek = v => { t = v; }; });
  await p.evaluate(() => { window.__film = true; window.__hold(lb.camera); });
  const frame = async (i, t) => { const u = i / (ticks.length - 1); await p.evaluate(async ([t, v, i]) => { window.__cap = i; /* the game's own shake, at film speed */ const S = window.__shake = Math.max(0, (window.__shake ?? 0) - 1 / 60), k = S * S * 1.6, a = i / 30; window.__view = v.map((x, j) => x + Math.sin(a * [61, 73, 57][j % 3] + j % 3) * k); (lb.live ??= {}).shake = 0; window.__seek(t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); window.__shake = i < 0 ? 0 : Math.max(window.__shake, lb.live.shake || 0); }, [t, cam(u), i]); };
  // once through quickly so sounds and models are loaded
  await p.evaluate(t => { window.__seek(t); lb.player.jumped++; }, ticks[0]); for (let i = 0; i < ticks.length; i += still ? 12 : 4) await frame(-1, ticks[i]); await p.waitForTimeout(1200);
  await p.evaluate(t => { window.__log = []; window.__seek(t); lb.player.jumped++; }, ticks[0]); await frame(-1, ticks[0]); await p.waitForTimeout(500);
  for (let i = 0; i < ticks.length; i++) { if (still && i % Math.floor(ticks.length / 3) !== Math.floor(ticks.length / 3) - 1) continue; await frame(i, ticks[i]); await p.screenshot({ path: `${name.startsWith("/") ? name : (process.env.FILM || SP + "/film") + "/" + name}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  fs.writeFileSync(`${name.startsWith("/") ? name : (process.env.FILM || SP + "/film") + "/" + name}.json`, JSON.stringify({ n: ticks.length, log: await p.evaluate(() => { window.__cap = -1; return window.__log; }) }));
}
/** Full speed up to the hit, slow through it, then full speed again. */
export const ramp = (hit, before = 36, slowTo = 45, after = 110, slow = 0.8) => { const out = []; let t = hit - before; while (t < hit + after) { out.push(t); t += t > hit - 5 && t < hit + slowTo ? slow : 2; } return out; };
export const launch = () => chromium.launch({ headless: true, ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }) /* a browser the machine already has */, args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']) /* a cloud machine has no graphics card: the processor draws */, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
