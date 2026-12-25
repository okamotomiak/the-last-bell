// Takes the pictures on the Survival map picker: every ground in the game itself, seen from straight above, with the bell at the top.
// Run it again after changing a shape in src/sim/survivalMaps.ts.
// Start the game first, then: node scripts/map-pictures.mjs http://localhost:3000 [map ...]
// Needs playwright (not a dependency of the game) and ffmpeg. CHROME_PATH picks another browser.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { GROUNDS } from '../src/sim/survivalMaps.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const [url = 'http://localhost:3000', ...only] = process.argv.slice(2), dir = mkdtempSync(tmpdir() + '/maps-'), out = 'public/ui/maps'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
// few frames, so that a computer without a graphics card keeps up
await page.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 250); window.cancelAnimationFrame = clearTimeout; });
page.setDefaultTimeout(120000); await page.goto(url + '/?debug', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.lb?.useGame.getState().loaded);
for (const id of only.length ? only : GROUNDS.map(g => g.id)) {
  await page.evaluate(id => window.lb.useGame.getState().begin('normal', 'classic', false, id), id);
  await page.waitForFunction(id => { const g = window.lb.useGame.getState(); return g.screen === 'play' && (g.sv?.map ?? 'yard') === id && !g.entering && window.lb.live?.orbit; }, id); await page.waitForTimeout(9000);
  await page.evaluate(() => { // no building lines, and far enough up that walls and rocks hardly lean
    const { live } = window.lb, o = live.orbit; live.clean = true; Object.defineProperty(o, 'maxDistance', { get: () => 200, set() {}, configurable: true }); o.target.set(0, 0, 7); o.object.position.set(0, 56, 7.01);
  });
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} .yardview canvas{visibility:visible!important}' }); await page.waitForTimeout(3000);
  const box = await page.locator('.yardview canvas').boundingBox(), width = box.height * 5 / 6, png = `${dir}/${id}.png`;
  await page.screenshot({ path: png, clip: { x: box.x + (box.width - width) / 2, y: box.y, width, height: box.height } });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'scale=300:360:flags=lanczos', '-quality', '82', `${out}/${id}.webp`]); console.log(id);
}
await browser.close();
