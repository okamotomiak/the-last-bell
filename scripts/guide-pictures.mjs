// Capture reference thumbnails from the guide’s "Up close" view, separately from its illustrated icons.
// Start the game first, then: node scripts/guide-pictures.mjs http://localhost:3000 [page ...]
// Needs playwright (not a dependency of the game) and ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
const SHOTS = ['iron', 'mortar', 'farm', 'lumber', 'quarry', 'house', 'pile', 'barracks', 'store', 'study', 'healer', 'crossbow', 'knight', 'villager', 'warhorse', 'bayHorse', 'griffin', 'catapult', 'trebuchet', 'bolt', 'raidVolley', 'ram', 'tower', 'bastion', 'ladder', 'wounds', 'morale', 'tiring', 'formations', 'promotions', 'hinge', 'ring', 'tackle', 'spikes', 'vanguard', 'demolitionist'];
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const [url = 'http://localhost:3000', ...only] = process.argv.slice(2), dir = mkdtempSync(tmpdir() + '/guide-'), out = 'public/ui/guide'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1200, height: 560 } });
// few frames, so that a computer without a graphics card keeps up
await page.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 250); window.cancelAnimationFrame = clearTimeout; });
await page.goto(url); page.setDefaultTimeout(60000);
const press = (pick, arg) => page.waitForFunction(`(${pick})(${JSON.stringify(arg)})`, null, { polling: 300 });
await press(`() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Field guide')); b?.click(); return !!b; }`); await page.waitForSelector('.g-wide');
for (const id of only.length ? only : SHOTS) {
  await page.evaluate(() => document.querySelector('.g-first button')?.click()); // the front page, where every page has a card
  await press(`id => { const b = document.querySelector('[data-page="' + id + '"]'); b?.click(); return !!b; }`, id);
  await page.waitForFunction(() => document.querySelector('.g-view') && !document.querySelector('.g-cover'), null, { polling: 200 }); await page.waitForTimeout(3000);
  const box = await page.locator('.g-view').boundingBox(), size = Math.min(box.width, box.height - 70), png = `${dir}/${id}.png`;
  await page.addStyleTag({ content: '.g-tools{visibility:hidden}' }); await page.screenshot({ path: png, clip: { x: box.x + (box.width - size) / 2, y: box.y + (box.height - size) / 2, width: size, height: size } });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'scale=112:112:flags=lanczos', '-quality', '82', `${out}/${id}.webp`]); console.log(id);
}
await browser.close();
