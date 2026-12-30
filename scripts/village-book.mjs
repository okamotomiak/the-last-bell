// Run against the exported game as for ui-controls.mjs. Use a fresh browser
// context and a real siege worker so the book must work while time is stopped.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://localhost:3000/');
url.searchParams.set('debug', '');
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' }),
  // Use the accessible title menu and skip rendering the yard in software.
  args: ['--disable-webgl', '--mute-audio'],
});

try {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 768 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.lb?.useGame.getState().loaded && document.querySelector('.tower'));
  await page.addStyleTag({ content: '.yardview > div:first-child { display:none !important; }' });
  await page.evaluate(() => lb.useGame.getState().pref({ quality: 'low', sound: false, calm: true }));
  await page.locator('[data-room=long]').press('Enter');
  await page.getByRole('button', { name: /^Normal/ }).click();

  const book = page.getByRole('dialog', { name: 'Village', exact: true });
  const open = page.getByRole('button', { name: /^Village ·/ });
  const button = name => book.getByRole('button', { name, exact: true });
  const set = async (name, value) => {
    const group = book.getByRole('group', { name, exact: true });
    await group.getByRole('button', { name: value, exact: true }).click();
    await group.locator('[aria-pressed=true]').filter({ hasText: value }).waitFor();
  };
  await open.click();
  await book.waitFor();
  assert.equal(await page.evaluate(() => lb.useGame.getState().playing), false);
  assert.equal(await book.locator('.vb-job [aria-pressed=true]').filter({ hasText: 'Auto' }).count(), 8);
  await set('Farming', 'Never');
  await set('Woodcutting', 'Prefer');
  await button('Orders').click();
  await set('Village alarm', 'Shelter');
  await page.waitForFunction(() => lb.useGame.getState().ledger.roster.every(r => r.job === 'hide'));
  await set('Village alarm', 'Auto');
  await set('Maintenance', 'Manual');
  await set('Refugees', 'Ask');
  await button('Work area').click();
  const plan = button('Mark the work area');
  for (const key of ['Enter', 'Shift+ArrowRight', 'Shift+ArrowDown', 'Enter']) await plan.press(key);
  await page.waitForFunction(() => {
    const r = lb.useGame.getState().ledger.area;
    return r && r.x1 - r.x0 === 5 && r.z1 - r.z0 === 5;
  });
  await button('Use whole yard').click();
  await page.waitForFunction(() => !lb.useGame.getState().ledger.area);
  await page.keyboard.press('Escape');
  await book.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => lb.useGame.getState().playing), true);

  await page.evaluate(() => lb.useGame.getState().set({ playing: false }));
  await page.setViewportSize({ width: 390, height: 844 });
  await open.tap();
  await book.waitFor();
  assert.equal(await book.locator('.vb-job [aria-pressed=true]').filter({ hasText: /Prefer|Never/ }).count(), 2);
  await button('Reset to Auto').tap();
  await page.waitForFunction(() => document.querySelector('.vb-reset')?.disabled);
  await button('Close village').tap();
  await book.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => lb.useGame.getState().playing), false);
  assert.deepEqual(errors, []);
  console.log('Village priorities, orders, work area and pause state passed.');
} finally {
  await browser.close();
}
