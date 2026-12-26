// Takes the pictures on the map pickers of Survival and the Long Siege: every ground in the game itself, seen from straight above, with the bell at the top.
// Run it again after changing a shape in src/sim/survivalMaps.ts or src/sim/longMaps.ts.
// Start the game first, then: node scripts/map-pictures.mjs http://localhost:3000 [map ...], where long/frost is a map of the Long Siege.
// Needs playwright (not a dependency of the game) and ffmpeg. CHROME_PATH picks another browser.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { GROUNDS } from '../src/sim/survivalMaps.ts';
import { LONG_GROUNDS } from '../src/sim/longMaps.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const [url = 'http://localhost:3000', ...only] = process.argv.slice(2), dir = mkdtempSync(tmpdir() + '/maps-'), out = 'public/ui/maps'; mkdirSync(out + '/long', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
// few frames, so that a computer without a graphics card keeps up
await page.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 250); window.cancelAnimationFrame = clearTimeout; });
page.setDefaultTimeout(120000); await page.goto(url + '/?debug', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.lb?.useGame.getState().loaded);
for (const name of only.length ? only : [...GROUNDS.map(g => g.id), ...LONG_GROUNDS.map(g => `long/${g.id}`)]) {
  const long = name.startsWith('long/'), id = name.replace('long/', '');
  await page.evaluate(([long, id]) => { const g = window.lb.useGame.getState(); if (long) g.beginLong('normal', 'classic', false, id); else g.begin('normal', 'classic', false, id); }, [long, id]);
  await page.waitForFunction(([long, id]) => { const g = window.lb.useGame.getState(); return g.screen === 'play' && (long ? g.sid === 'long' && (g.long?.village.map ?? 'pass') === id && g.rec : (g.sv?.map ?? 'yard') === id) && !g.entering && window.lb.live?.orbit; }, [long, id]); await page.waitForTimeout(9000);
  await page.evaluate(long => { // no building lines, and far enough up that walls and rocks hardly lean
    const { live } = window.lb, o = live.orbit; live.clean = true; Object.defineProperty(o, 'maxDistance', { get: () => 200, set() {}, configurable: true }); if (long) window.lb.useGame.getState().set({ playing: false }); o.target.set(0, 0, long ? 5 : 7); o.object.position.set(0, long ? 66 : 56, long ? 5.01 : 7.01);
  }, long);
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} .yardview canvas{visibility:visible!important}' }); await page.waitForTimeout(3000);
  const box = await page.locator('.yardview canvas').boundingBox(), width = box.height * 5 / 6, png = `${dir}/${id}.png`;
  await page.screenshot({ path: png, clip: { x: box.x + (box.width - width) / 2, y: box.y, width, height: box.height } });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'scale=300:360:flags=lanczos', '-quality', '82', `${out}/${name}.webp`]); console.log(name);
}
await browser.close();
