// node tools/graphics-bench/cover.mjs http://localhost:4700 out-folder [part held back, land] [for how long, 25000 ms] [place, sandbox]
// What a player on a slow line sees: one part of the kit comes late. Takes a picture when the cover goes, and another nine seconds later.
import fs from 'node:fs'; import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, part = 'land', hold = '25000', id = 'sandbox'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ ...(fs.existsSync('/opt/pw-browsers/chromium') && { executablePath: '/opt/pw-browsers/chromium' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.setDefaultTimeout(120000);
await p.route(`**/kit/${part}.glb*`, async r => { await new Promise(f => setTimeout(f, +hold)); await r.continue().catch(() => {}); });
await p.goto(url + '/?debug'); await p.waitForFunction(() => window.lb?.useGame.getState().loaded);
await p.evaluate(id => { window.log = []; const t0 = performance.now(); let was; lb.useGame.subscribe(s => { if (s.entering !== was) { was = s.entering; log.push([Math.round(performance.now() - t0), was]); } }); dispatchEvent(new PointerEvent('pointerdown')); lb.useGame.getState().open(id); }, id);
await p.waitForFunction(() => log.length > 1 && log.at(-1)[1] === null); await p.screenshot({ path: `${out}/first.png` });
console.log(JSON.stringify(await p.evaluate(() => log))); await p.waitForTimeout(9000); await p.screenshot({ path: `${out}/later.png` }); await b.close();
