// Readability sweep: walks every screen of a running game, measures each piece of text against the pixels
// actually behind it (painted parchment, slate and bronze included), and lists unframed buttons.
// node scripts/readability-sweep.mjs [url] [outDir]   needs PLAYWRIGHT_PATH (a playwright install) and Chrome.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const sharp = require('sharp');
const URL0 = process.argv[2] ?? 'http://localhost:4380/', OUT = process.argv[3] ?? 'sweep';
mkdirSync(OUT, { recursive: true });

const lum = ([r, g, b]) => { const f = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Runs in the page: every visible text run and every control with no painted frame. */
function collect() {
  const rgba = s => (s.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number).concat([1]).slice(0, 4);
  const path = e => { const p = []; for (; e && e !== document.body && p.length < 4; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + [...e.classList].filter(c => /^[a-z][\w-]*$/i.test(c)).slice(0, 2).map(c => '.' + c).join('')); return p.join(' > '); };
  const fade = e => { let o = 1; for (; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const seen = el => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null;
    const cs = getComputedStyle(el); if (cs.visibility !== 'visible' || fade(el) < 0.15) return null;
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), top = document.elementFromPoint(x, y);
    return top && (top === el || el.contains(top) || top.contains(el)) ? r : null; };
  const text = [], bare = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.layout-bar, nextjs-portal, script, style, svg, canvas, :disabled') || el.closest('details:not([open])') && !el.closest('summary')) continue;
    const field = el.matches('textarea, input:not([type=range],[type=checkbox],[type=radio],[type=color])');
    const own = field ? (el.value || el.placeholder) : [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
    if (own) { let r; if (field) r = seen(el); else { const rg = document.createRange(); rg.selectNodeContents(el); r = seen(el) && rg.getBoundingClientRect(); }
      if (r && r.width > 1) { const cs = getComputedStyle(el), c = rgba(cs.color);
        text.push({ path: path(el), text: own.slice(0, 50), x: r.left, y: r.top, w: r.width, h: r.height, color: c.slice(0, 3), alpha: c[3] * fade(el), size: parseFloat(cs.fontSize), bold: +cs.fontWeight >= 600, shadow: cs.textShadow, field: field && !el.value }); } }
    if (el.matches('button, summary, [role=button], a.btn') && seen(el)) { const cs = getComputedStyle(el);
      if (cs.borderImageSource === 'none' && cs.backgroundImage === 'none' && rgba(cs.backgroundColor)[3] < 0.1 && !el.closest('.title-links, .quiet, .about, .g-list, dialog .item, summary, .road-pins, .events, .recent, .rig-open') && (el.innerText || '').trim().length > 1)
        bare.push({ path: path(el), text: el.innerText.trim().replace(/\s+/g, ' ').slice(0, 40) }); }
  }
  return { text, bare };
}

const g = page => `window.lb.useGame.getState()`;
const SHOTS = [
  ['title', async p => {}],
  ['challenges', async p => p.evaluate(`${g()}.set({ screen: 'challenges' })`)],
  ['survival', async p => p.evaluate(`${g()}.set({ screen: 'survival' })`)],
  ['long', async p => p.evaluate(`${g()}.set({ screen: 'long' })`)],
  ['campaign', async p => p.evaluate(`${g()}.set({ screen: 'campaign' })`)],
  ['settings', async p => { await p.evaluate(`${g()}.set({ screen: 'title' })`); await p.getByRole('button', { name: 'Settings' }).click(); }],
  ['howto', async p => { await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'How to play' }).click(); }],
  ['fieldguide', async p => { await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Field guide' }).click(); }],
  ['build', async p => { await p.keyboard.press('Escape'); await p.evaluate(`(async () => { await ${g()}.open('timber'); ${g()}.set({ screen: 'play' }); })()`); }],
  ['inspect', async p => p.evaluate(`(() => { const s = ${g()}; s.set({ sel: s.bp.pieces[0]?.id ?? null }); })()`)],
  ['fasten', async p => p.evaluate(`${g()}.set({ sel: null, tool: 'fasten' })`)],
  ['ending', async p => { await p.evaluate(`(() => { const s = ${g()}; s.set({ sel: null }); s.start(); s.set({ speed: 4 }); })()`);
    await p.waitForFunction(`!!document.querySelector('.ending')`, null, { timeout: 90000 }).catch(() => {}); }],
  ['review', async p => p.evaluate(`${g()}.review()`)],
  ...['Events', 'Raider plans', 'Runs'].map(t => [`review-${t.toLowerCase().replaceAll(' ', '-')}`, async p => p.getByRole('button', { name: t, exact: true }).first().click().catch(() => {})]),
  ['survival-ending', async p => { await p.evaluate(`(() => { const s = ${g()}; s.build(); s.begin('easy'); })()`);
    await p.waitForFunction(`(() => { const s = ${g()}; return s.sid === 'survival' && s.screen === 'play' && s.phase === 'build'; })()`, null, { timeout: 30000 });
    await p.evaluate(`(() => { const s = ${g()}; s.set({ tool: 'select', sel: null }); s.start(); s.set({ speed: 4 }); })()`);
    await p.waitForFunction(`!!document.querySelector('.ending')`, null, { timeout: 120000 }); }],
  ['long-play', async p => { await p.evaluate(`${g()}.beginLong('easy')`);
    await p.waitForFunction(`(() => { const s = ${g()}; return s.sid === 'long' && s.screen === 'play' && !!s.ledger; })()`, null, { timeout: 30000 });
    await p.evaluate(`${g()}.set({ playing: false })`); await p.waitForTimeout(800); }],
  ['long-ideas', async p => p.evaluate(`${g()}.set({ ideas: true })`)],
  ['long-inspect', async p => p.evaluate(`(() => { const s = ${g()}; s.set({ ideas: false, sel: Object.keys(s.ledger.sites)[0] ?? null }); })()`)],
  ['long-fasten', async p => p.evaluate(`${g()}.set({ sel: null, tool: 'fasten' })`)],
  ['designer', async p => { await p.evaluate(`${g()}.set({ tool: 'select' })`); await p.waitForTimeout(300); await p.evaluate(`document.querySelector('.designer-tile').click()`); }],
];

const browser = await chromium.launch({ channel: 'chrome' });
const report = [];
for (const [w, h] of (process.env.SIZES ?? '1280x800,812x375').split(',').map(s => s.split('x').map(Number))) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(URL0 + '?debug', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important} *{transition:none!important;animation-duration:0s!important}' });
  await page.waitForTimeout(4000);
  for (const [name, go] of SHOTS) {
    try { await go(page); } catch (e) { report.push({ screen: `${name}@${w}`, error: String(e.message).split('\n')[0] }); continue; }
    await page.mouse.move(w - 2, h - 2); await page.waitForTimeout(1200);
    const png = await page.screenshot(), { text, bare } = await page.evaluate(collect);
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    await sharp(png).jpeg({ quality: 70 }).toFile(`${OUT}/${name}@${w}.jpg`);
    const px = (x, y) => { const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
    const bad = [];
    for (const t of text) {
      const xs = [], step = Math.max(1, Math.floor(Math.sqrt((t.w * t.h) / 400)));
      for (let y = Math.max(0, Math.floor(t.y)); y < Math.min(info.height, t.y + t.h); y += step) for (let x = Math.max(0, Math.floor(t.x)); x < Math.min(info.width, t.x + t.w); x += step) xs.push(px(x, y));
      if (!xs.length) continue;
      xs.sort((a, b) => lum(a) - lum(b)); const bg = xs[xs.length >> 1];
      const fg = t.color.map((c, i) => c * t.alpha + bg[i] * (1 - t.alpha));
      let r = ratio(fg, bg);
      const halo = t.shadow !== 'none' && /\d+px \d+px [2-9]\d*px|,/.test(t.shadow) ? (t.shadow.match(/rgba?\([^)]+\)/) ?? [])[0] : null;
      if (halo) r = Math.max(r, ratio(fg, halo.match(/[\d.]+/g).slice(0, 3).map(Number)));
      const big = t.size >= 24 || (t.size >= 18.6 && t.bold), need = t.field ? 3 : big ? 3 : 4.5;
      if (r < need) bad.push({ ratio: +r.toFixed(2), need, path: t.path, text: t.text, color: t.color, bg });
    }
    report.push({ screen: `${name}@${w}`, bad: bad.sort((a, b) => a.ratio - b.ratio), bare });
  }
  await page.close();
}
void browser.close().catch(() => {}); // Chrome can hang on closing, and process.exit below ends it anyway
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
let n = 0;
for (const s of report) { if (s.error) { console.log(`${s.screen}: could not reach (${s.error})`); continue; }
  for (const b of s.bad) { n++; console.log(`${s.screen}  ${b.ratio}:1 (need ${b.need})  ${b.path}  "${b.text}"`); }
  for (const b of s.bare) { n++; console.log(`${s.screen}  NO FRAME  ${b.path}  "${b.text}"`); } }
console.log(`${n} problems`); process.exit(n ? 1 : 0);
