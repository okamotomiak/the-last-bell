// Run against the exported game with PLAYWRIGHT_PATH set as in trap-camera.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://localhost:3000/');
url.searchParams.set('debug', '');
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});

// Locator.tap() will auto-scroll an obscured button. Test the actual visible row instead.
async function exposed(target) {
  const { x, y, hits } = await target.evaluate(el => {
    const { left, top, width, height } = el.getBoundingClientRect();
    const y = top + height / 2;
    const hits = Array.from({length: 9}, (_, i) => el.contains(document.elementFromPoint(left + width * (i + 1) / 10, y)));
    return { x: left + width / 2, y, hits };
  });
  assert.ok(hits.every(Boolean), target + ' covered or clipped');
  return [x, y];
}

try {
  const p = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(60000);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(url.href, {waitUntil:'domcontentloaded'});
  await p.waitForFunction(() => window.lb && document.querySelector('.tower'));
  // The controls live outside the 3D canvas. Keep the GPU idle in software-rendered CI.
  await p.addStyleTag({content: '.yardview > div:first-child { display: none !important; }'});
  await p.evaluate(async () => {
    const game = lb.useGame.getState();
    game.pref({quality: 'low', calm: true, sound: false});
    await game.open('sandbox');
  });
  const drop = p.locator('details.menu[open] .drop');
  const end = () => drop.evaluate(el => { el.scrollTop = el.scrollHeight; });
  for (const [width, height] of [[667, 375], [844, 390], [932, 430]]) {
    console.log('Checking', width, height);
    await p.setViewportSize({width, height});
    await p.evaluate(() => lb.useGame.getState().set({panel: false, sel: null, tool: 'select'}));
    await p.locator('summary[aria-label="View"]').tap();
    await drop.evaluate(el => { el.scrollTop = 0; });
    assert.equal(await drop.evaluate(el => el.scrollWidth - el.clientWidth), 0);
    const camera = drop.locator('.swing button');
    assert.equal(await camera.count(), 6);
    for (const button of await camera.all()) await exposed(button);
    await exposed(drop.locator('label.item').filter({hasText: 'Sound'}));
    await drop.locator('.choose select').selectOption('post-1', {force: true});
    await end();
    const select = drop.getByRole('button', {name:'Select', exact:true});
    assert.ok(await select.isEnabled());
    await p.touchscreen.tap(...await exposed(select));
    await p.waitForFunction(() => lb.useGame.getState().sel === 'post-1');
    await p.locator('summary[aria-label="More"]').tap();
    await end();
    await p.touchscreen.tap(...await exposed(drop.locator('button.item').filter({hasText:'Shortcuts'})));
    await p.locator('dialog[open]:has(.keys)').waitFor();
    assert.equal(await p.evaluate(() => lb.useGame.getState().tool), 'select');
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({state: 'hidden'});
    console.log(width, height, 'camera, sound, select and shortcuts passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
