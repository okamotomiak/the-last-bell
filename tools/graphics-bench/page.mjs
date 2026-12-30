// Opens one benchmark scene with the clock held and the camera fixed, for the scripts that look at the JavaScript of a frame.
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { SCENES as THIRTEEN } from './scenes.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), here = n => new URL(n, import.meta.url).pathname, CACHE = process.env.BENCH_CACHE ?? here('cache');
/** Two more that are only for same.mjs and paces.mjs, see more.ts. */
export const SCENES = { ...THIRTEEN, undead: { play: 'undead', from: 330, step: 2, cam: [6, 9, 17, 0, .5, 3] }, dwarfs: { play: 'dwarfs', from: 330, step: 2, cam: [6, 9, 17, 0, .5, 3] } };
export const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
export const browser = () => chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--js-flags=--expose-gc ${process.env.JSF ?? ''}`] });
/** A small picture by default: it costs the drawing nothing and the script the same. */
export async function open(b, url, name, { q = 'high', size = [320, 180], draw = false, witness = false } = {}) {
  const S = SCENES[name], ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 }), p = await ctx.newPage(); p.setDefaultTimeout(240000);
  const errors = []; p.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  const net = await ctx.newCDPSession(p); await net.send('Network.enable'); let busy = 0, last = Date.now(); net.on('Network.loadingFinished', () => { busy--; last = Date.now(); }); net.on('Network.requestWillBeSent', () => { busy++; }); net.on('Network.loadingFailed', () => { busy--; });
  await p.addInitScript({ path: here('probe.js') });
  // The clock is held from the first picture on, so that every run has drawn just as many when the looking begins.
  await p.addInitScript(() => { let gl; Object.defineProperty(__probe, 'gl', { get: () => gl, set: v => { gl = v; __probe.free = false; } }); });
  // Nothing is drawn unless asked for: the script does all it would do, and a software renderer does not take seconds over it.
  if (witness) await p.addInitScript({ path: here('witness.js') }); else if (!draw) await p.addInitScript(() => { const W = WebGL2RenderingContext.prototype; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'generateMipmap', 'blitFramebuffer']) W[k] = function () {}; }); await p.goto(`${url}/?bench&play&q=${q}&t=${S.from}`); await p.evaluate(async t => { __probe.give(t); const r = await lbBattle, slots = []; for (const b of r.bodies) slots[b.slot] = b; r.bodies = slots; /* as store.ts keeps them: whoever is gone is told of twice */ while (!window.lb) await new Promise(r => setTimeout(r)); lb.live.studio = true; }, fs.readFileSync(`${CACHE}/${S.play}.json`, 'utf8')); // as for a film: nothing is given up because the loading was slow
  await p.waitForFunction(() => __probe.gl);
  await p.addStyleTag({ content: 'nextjs-portal{display:none!important} main{position:fixed!important;inset:0!important} main *:has(canvas),main canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}' });
  await p.evaluate(v => { __probe.view = v; let t = lb.player.cursor; Object.defineProperty(lb.player, 'cursor', { get: () => t, set: () => {}, configurable: true }); __probe.seek = v => { t = v; }; }, S.cam ?? [3, 3, 6, 0, 1, 0]);
  const quiet = async () => { const T = Date.now(); while (Date.now() - T < 60000 && (busy > 0 || Date.now() - last < 400)) await p.waitForTimeout(60); }; 
  /** One picture at a tick, the script's milliseconds. The pixels are read so that the drawing never piles up into the next one. */
  await p.evaluate(() => { __probe.one = t => { const P = __probe, gl = P.gl.getContext(), px = new Uint8Array(4); P.zero(); if (t !== undefined) P.seek(t); const a = P.now(); P.tick(); const b = P.now(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return b - a; }; });
  return { S, p, ctx, net, quiet, errors, warm: async () => { for (let i = 0; i < 8; i++) { await p.evaluate(t => __probe.one(t), S.from + i * S.step); if (i < 4) await quiet(); } } };
}
