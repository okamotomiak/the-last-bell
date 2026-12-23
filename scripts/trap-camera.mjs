// Run against a local preview with Chrome and PLAYWRIGHT_PATH pointing to Playwright.
// node scripts/trap-camera.mjs http://127.0.0.1:49472/
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://localhost:3000/');
url.searchParams.set('debug', '1');
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  for (const mode of ['survival', 'long']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 820 }, hasTouch: mode === 'long' });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
    const read = () => page.evaluate(() => ({
      angle: lb.live.orbit.getAzimuthalAngle(),
      parts: lb.useGame.getState().bp.pieces.length,
      rotation: lb.useGame.getState().yaw,
      preview: lb.live.ghosts.map(({ piece }) => [piece.x, piece.z]),
    }));
    await page.goto(url.href);
    await page.locator('[data-room="' + mode + '"]').click();
    await button(/^Normal/).click();
    await page.locator('.yardview').first().waitFor();
    if (mode === 'survival') {
      await button('Plans').click();
      await button('Edit Swinging log').click();
    } else {
      // A fresh village can afford two posts without unlocking iron brackets.
      await button('Trap designer').click();
      await button('Top').click();
      await button('Post').click();
      const grid = page.getByRole('application', { name: 'Construction grid' });
      const {width, height} = await grid.boundingBox();
      for (const offset of [-60, 60]) {
        await grid.click({ position: { x: width / 2 + offset, y: height / 2 } });
      }
    }
    await button('Save').click();
    await page.getByLabel('Blueprint name').fill('Camera test');
    await button('Save blueprint').click();
    await button('Place in yard').click();
    await page.waitForFunction(() => window.lb?.live.orbit && lb.useGame.getState().wall.plan?.name === 'Camera test');
    await page.waitForFunction(() => lb.project && document.elementFromPoint(676, 530)?.tagName === 'CANVAS');
    const checkOrbit = async before => {
      const after = await read();
      assert.ok(Math.abs(after.angle - before.angle) > 0.2, 'drag should rotate the camera');
      assert.equal(after.parts, before.parts);
      assert.deepEqual(after.preview, before.preview);
    };
    const initial = await read();
    if (mode === 'survival') {
      await page.mouse.move(666, 530);
      await page.mouse.move(676, 530, { steps: 5 });
      await page.waitForFunction(() => lb.live.ghosts.length > 0);
      const hover = await read();
      await page.mouse.down();
      await page.mouse.move(810, 546, { steps: 12 });
      await page.mouse.up();
      await checkOrbit(hover);
      await page.keyboard.press('r');
      const turned = await read();
      assert.notEqual(turned.rotation, initial.rotation);
      await page.mouse.down();
      await page.mouse.up();
      const built = await page.evaluate(() => lb.useGame.getState().bp.pieces.map(p => [p.x, p.z]));
      assert.deepEqual(built, turned.preview, 'place exactly the preview visible after orbit');
    } else {
      const cdp = await page.context().newCDPSession(page);
      const swipe = async (x, y, dx) => {
        const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', [{ x, y }]);
        for (let i = 1; i <= 8; i++) await send('touchMove', [{ x: x + dx * i / 8, y }]);
        await send('touchEnd', []);
      };
      await page.touchscreen.tap(676, 530);
      await button('Place').waitFor();
      const tapped = await read();
      await swipe(460, 390, 120);
      await checkOrbit(tapped);
      const [x, y] = await page.evaluate(() => {
        const p = lb.live.ghosts[0].piece;
        return lb.project(p.x, p.y, p.z);
      });
      await swipe(x, y, 33);
      const adjusted = await read();
      assert.notDeepEqual(adjusted.preview, tapped.preview);
      assert.equal(adjusted.parts, initial.parts);
      await button('Place').tap();
    }
    await page.waitForFunction(n => lb.useGame.getState().bp.pieces.length > n, initial.parts, { timeout: 4000 });
    assert.equal((await read()).parts, initial.parts + (mode === 'survival' ? 4 : 2));
    assert.deepEqual(errors, []);
    console.log(mode, 'passed');
    await page.close();
  }
} finally {
  await browser.close();
}
