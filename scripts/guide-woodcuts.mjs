// Makes the woodcuts for guide pages and panels that had only a photograph or a painted icon: cut from the sheets in public/woodcuts, or drawn here in the same ink.
// node scripts/guide-woodcuts.mjs [ids…] writes public/ui/guide/*.webp and needs playwright, which is not a dependency of the game (CUTS in src/game/portraits.ts names them).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');

const SIZE = 176, PAPER = '#ffeac6', INK = '#17140f', OCHRE = '#f2a92c', BROWN = '#b8662b', DARK = '#6d3b1e', STONE = '#b3a496', PALE = '#fbe9cb', IRON = '#6b6763', TEAL = '#1f7f7c', RED = '#cc4027', ROPE = '#f3bd55';
/** From the sheets: which one, how many cells across and down, and which cell. */
const CUT = {
  villager: ['icons', 9, 10, 3, 4], catapult: ['icons', 9, 10, 1, 3], trebuchet: ['icons', 9, 10, 2, 3], ram: ['icons', 9, 10, 3, 3], tower: ['icons', 9, 10, 4, 3], bolt: ['icons', 9, 10, 1, 1], ladder: ['icons', 9, 10, 6, 2],
  promotions: ['icons', 9, 10, 8, 9], wounds: ['moodlets', 5, 4, 3, 3], morale: ['moodlets', 5, 4, 1, 1], tiring: ['moodlets', 5, 4, 3, 2],
};
const hatch = (d, w = 2.6) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}"/>`;
const rope = d => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="19"/><path d="${d}" fill="none" stroke="${ROPE}" stroke-width="10"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="10" stroke-dasharray="2.4 8" stroke-linecap="butt"/>`;
const rivet = (x, y, r = 4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${PALE}" stroke-width="2.6"/>`;
const flame = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="${RED}" d="M-30 0Q-42-24-24-44-22-32-14-30-20-58 6-76 2-56 14-46 20-52 18-62 40-38 30 0Z"/><path fill="${OCHRE}" stroke-width="3" d="M-16 0Q-22-14-10-26-6-16 0-18-2-30 8-40 8-28 14-22 24-10 14 0Z"/></g>`;
const horse = (coat, mane, strap, extra) => `<path fill="${coat}" d="M24 176Q30 120 54 88L62 52 60 20 78 38 92 18 96 44Q112 54 120 76L148 116Q156 130 146 142 134 152 118 142L98 124Q94 142 108 176Z"/>
  <path fill="${mane}" d="M78 40Q52 34 40 58L48 58Q26 72 22 98L32 96Q10 120 6 176H36Q34 128 58 98L54 90 66 74 60 66 74 56 70 48Z"/>
  ${hatch('M34 108q-10 22-14 50M44 88q-8 14-12 28M52 66q-8 6-12 16M26 130q-6 14-7 34')}
  ${hatch('M66 112q-10 26-8 54M78 118q-6 24 0 50M92 134q-4 18 2 36M72 100q-4 6-6 14M66 34l2 14M88 30l-4 12M112 104l12 12M106 110l12 11')}
  <path d="M88 66q12-6 18 6-10 6-18 2Z" fill="${INK}" stroke-width="2.5"/><path d="M84 60l20 0" stroke-width="4"/><path d="M138 122q8 2 6 10" fill="none" stroke-width="4.5"/><path d="M122 138q8-1 13-7" fill="none" stroke-width="3.4"/>${extra ?? ''}
  <g fill="none"><path d="M76 48Q74 84 92 118M104 92 92 118M104 92 124 82M92 118 116 138M72 62Q90 50 102 54" stroke-width="13"/><path d="M76 48Q74 84 92 118M104 92 92 118M104 92 124 82M92 118 116 138M72 62Q90 50 102 54" stroke="${strap}" stroke-width="6.5"/></g>
  <circle cx="92" cy="117" r="7" fill="${OCHRE}" stroke-width="4"/><circle cx="75" cy="61" r="6" fill="${OCHRE}" stroke-width="4"/>`;
const bricks = (x, y, rows, cols, w, h) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols + (r % 2) }, (_, c) => { const a = Math.max(x, x + (c - (r % 2) / 2) * w), b = Math.min(x + cols * w, x + (c + 1 - (r % 2) / 2) * w); return `<path fill="${(r + c) % 3 ? STONE : '#c9bbab'}" stroke-width="3.6" d="M${a} ${y + r * h}H${b}V${y + r * h + h}H${a}Z"/>${b - a > w * .7 ? hatch(`M${a + 7} ${y + r * h + h - 5}l7-7M${a + 14} ${y + r * h + h - 5}l6-6`, 2) : ''}`; }).join('')).join('');
const shield = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="${fill}" d="M-28-30Q0-42 28-30 32 12 0 40-32 12-28-30Z"/><path fill="${PALE}" stroke-width="3" d="M-5-34H5V-10H25V0H5V31L0 36-5 31V0H-25V-10H-5Z"/></g>`, spear = (x, y) => `<path fill="${OCHRE}" stroke-width="4" d="M${x - 3.5} ${y}h7V${y + 100}h-7Z"/><path fill="${PALE}" stroke-width="4.5" d="M${x} ${y - 28}l10 18-10 14-10-14Z"/>`;
const wheel = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${BROWN}"/><path d="M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}" stroke-width="3.6"/><circle cx="${x}" cy="${y}" r="${r * .3}" fill="${OCHRE}" stroke-width="3.6"/>`;
const tree = `<path fill="${BROWN}" d="M74 92Q78 134 48 164L78 156 88 168 100 156 130 164Q100 134 104 92Z"/>${hatch('M84 112q0 24-10 38M94 112q2 24 10 38M88 126v28', 3)}<path fill="${TEAL}" d="M88 8Q108-4 120 14 142 12 144 32 166 38 158 58 172 76 154 90 146 110 124 102 108 116 90 104 70 118 54 102 30 110 22 90 4 78 16 58 8 38 30 32 34 10 56 14 70-4 88 8Z"/>${hatch('M34 50q10-14 22-8M66 34q10-12 24-4M104 38q12-10 22 0M44 80q12-10 24-2M86 68q12-10 24-2M120 72q10-8 20 0M66 58q6-6 12-4M100 92q8-6 16-2M30 70q4-6 10-6', 4)}`;
const DRAWN = {
  tree, 'tree-mark': tree,
  'swing-stone': `${rope('M88 2V44')}${rope('M88 40 34 84')}${rope('M88 40 142 84')}<path fill="${STONE}" d="M18 88 46 72 142 70 160 90 156 148 132 164 34 162 16 142Z"/>${hatch('M18 88 48 96 156 92M48 96 46 160', 4)}${hatch('M66 112l18-12M74 118l14-9M112 142l22-14M118 150l16-10M26 116l12 6M28 126l10 5M62 146l12-8')}${rope('M66 74 62 162')}${rope('M112 72 116 162')}`,
  'swing-deck': `${rope('M34 2V96')}${rope('M142 2V96')}<path fill="${OCHRE}" d="M30 92H146L166 128H10Z"/><path fill="${BROWN}" d="M10 128H166V146H10Z"/>${hatch('M59 92 49 128M88 92V128M117 92 127 128', 4)}${hatch('M40 104l-6 14M72 100l-3 16M102 102l2 16M134 102l7 16M22 136h22M60 138h26M104 136h20M138 138h14')}${rivet(24, 121)}${rivet(152, 121)}`,
  warhorse: horse(STONE, IRON, TEAL),
  bayHorse: horse(BROWN, '#2c211a', OCHRE, `<path d="M100 60Q118 76 128 100" fill="none" stroke="${PALE}" stroke-width="5"/>`),
  smokePot: `<path fill="#d9d2c6" d="M92 46Q78 36 90 26 88 8 108 12 120 0 132 12 150 8 150 26 162 36 148 46 140 58 124 50 108 60 92 46Z"/>${hatch('M100 40q10 4 16-6M132 46q10-2 12-12M112 18q8-6 14 0')}
    <path fill="${BROWN}" d="M70 62h38v18H70Z"/><path fill="${RED}" d="M70 78H108Q150 92 150 124 148 164 90 166 30 164 28 124 28 92 70 78Z"/><path fill="${OCHRE}" d="M29 116Q90 136 149 116L149 130Q90 150 29 130Z"/>${hatch('M44 128l10 6M66 134l10 4M92 136l10 1M118 133l10-3M42 100q8-10 20-14M38 108q3-4 6-8M128 146q8-4 12-12M116 154q6-1 11-4M104 158q6 0 9-2M58 152q8 5 16 6M78 66v10M90 66v11M100 66v9')}`,
  brazier: `${flame(88, 72, 1.0)}<path fill="none" d="M44 104 28 162M132 104 148 162M88 122V166" stroke-width="17"/><path fill="none" stroke="${IRON}" d="M44 104 28 162M132 104 148 162M88 122V166" stroke-width="7"/>
    <path fill="${IRON}" d="M26 78H150Q144 126 88 130 32 126 26 78Z"/><path fill="#8b8680" d="M18 66H158V84H18Z"/>${[34, 61, 88, 115, 142].map(x => rivet(x, 75)).join('')}${hatch('M50 96l-3 14M62 96v18M76 98v20M100 98v20M114 96v18M126 96l3 12', 3)}${hatch('M22 160h14M140 160h14M80 166h16', 7)}`,
  powderKeg: `<path d="M92 44Q90 22 112 24 128 26 130 14" fill="none" stroke-width="8"/><path d="M92 44Q90 22 112 24 128 26 130 14" fill="none" stroke="${ROPE}" stroke-width="3"/><path fill="${OCHRE}" stroke="${RED}" stroke-width="4" d="M134-2l4 10 11-3-6 9 9 7-11 1-1 11-8-8-10 5 4-10-8-8 11-1Z" transform="translate(-4 4)"/>
    <path fill="${OCHRE}" d="M40 52Q22 104 40 158 88 172 136 158 154 104 136 52Z"/><ellipse cx="88" cy="52" rx="48" ry="14" fill="${BROWN}"/>${hatch('M58 66q-8 40 0 96M78 68q-4 44 0 98M98 68q4 44 0 98M118 66q8 40 0 96', 4)}
    <path fill="${IRON}" d="M34 74Q88 92 142 74L145 90Q88 108 31 90ZM31 124Q88 142 145 124L142 140Q88 158 34 140Z"/><path fill="${RED}" d="M88 92l22 20-22 20-22-20Z"/>${rivet(46, 86)}${rivet(130, 86)}${rivet(46, 137)}${rivet(130, 137)}${hatch('M46 100v16M50 104v12M126 102v14M130 100v12M68 146v10M108 148v8M72 50h14M94 54h14')}`,
  crenels: `${[[14, 54], [64, 54], [114, 54]].map(([x, y]) => `<path fill="${OCHRE}" d="M${x} ${y}H${x + 50}V134H${x}Z"/><path fill="#8b8680" d="M${x} ${y + 12}H${x + 50}V${y + 24}H${x}ZM${x} 112H${x + 50}V124H${x}Z"/>${[y + 18, 118].flatMap(v => [x + 12, x + 38].map(u => rivet(u, v, 3))).join('')}${hatch(`M${x + 17} ${y + 30}v24M${x + 34} ${y + 36}v18M${x + 25} ${y + 32}v10`, 3)}`).join('')}
    <path fill="${BROWN}" d="M14 54 26 40H176L164 54Z"/><path fill="${BROWN}" d="M164 54 176 40V122L164 134Z"/><path fill="${OCHRE}" d="M4 134H172V154H4Z"/>${hatch('M30 144h34M88 146h40M140 142h18', 3)}`,
  hinge: `<path fill="${OCHRE}" d="M66 18H164V158H66Z"/>${hatch('M98 18V158M132 18V158', 4)}${hatch('M80 26v22M86 30v12M112 78v26M118 84v14M146 80v24M152 30v16M80 78v20M112 128v22M148 134v16M84 134v16')}<path fill="${STONE}" d="M10 8H50V168H10Z"/>${hatch('M10 58H50M10 114H50', 4)}${hatch('M18 46l10-10M26 48l8-8M18 102l10-10M20 158l10-10M28 160l8-8')}
    ${[44, 122].map(y => `<path fill="${IRON}" d="M62 ${y - 12}H132L152 ${y} 132 ${y + 12}H62Z"/><path fill="${IRON}" d="M14 ${y - 12}H50V${y + 12}H14Z"/><path fill="#8b8680" d="M46 ${y - 19}H68V${y + 19}H46Z"/>${hatch(`M46 ${y - 6}H68M46 ${y + 6}H68`, 4)}${rivet(28, y)}${rivet(86, y)}${rivet(112, y)}`).join('')}`,
  ring: `${rope('M88 96 40 166')}${rope('M88 96 136 166')}${rope('M88 6V92')}<g transform="translate(88 92)">${rope('M-20-16Q24-22 20 0 16 16-16 10')}${rope('M20 14Q-26 26-22 2-18-8 14-6')}</g><path fill="${RED}" d="M74 26h28v18H74Z"/>${hatch('M78 32h20M78 38h20')}`,
  bastion: `${bricks(48, 52, 5, 4, 20, 19)}<path fill="none" d="M48 52H128V147H48Z"/><path fill="${STONE}" d="M40 26H56V36H66V26H82V36H94V26H110V36H120V26H136V56H40Z"/>${hatch('M46 50l8-8M54 50l6-6M112 50l8-8M120 50l6-6M84 50l6-6')}<path fill="${INK}" d="M74 82q0-14 14-14t14 14v22H74Z"/><path fill="${OCHRE}" d="M100 98 158 72 164 82 106 110Z"/>${hatch('M114 96l4 8M128 90l4 8M142 84l4 8', 3.4)}
    <path fill="${BROWN}" d="M28 140H148V156H28Z"/><path d="M88 28V6" stroke-width="5"/><path fill="${RED}" stroke-width="4.5" d="M90 4 116 11 90 19Z"/>${wheel(48, 154, 15)}${wheel(128, 154, 15)}`,
  mortar: `${bricks(16, 112, 3, 4, 36, 19)}<path fill="none" d="M16 112H160V169H16Z"/><path fill="${PALE}" d="M12 113Q14 96 34 100 44 88 62 98 78 90 88 100 104 94 112 104 124 104 124 114Z"/>${hatch('M30 106h12M56 104h14M84 107h12')}
    <path fill="#c9c5bd" d="M50 88 74 30 122 74Z"/>${hatch('M62 78l14-32M72 78l12-26M84 78l8-16')}<path d="M100 50 118 30" stroke-width="13"/><path stroke="${IRON}" d="M100 50 118 30" stroke-width="5"/><path fill="${OCHRE}" d="M112 26 140 2Q152-2 156 8 160 16 152 22L126 42Z" transform="translate(-2 6)"/>${hatch('M124 32l16-14M130 36l16-14')}`,
  formations: `${spear(40, 42)}${spear(136, 42)}${spear(88, 34)}${shield(40, 96, .92, TEAL)}${shield(136, 96, .92, TEAL)}${shield(88, 124, 1.12, TEAL)}${hatch('M64 104l8 14M68 100l7 12M104 146l6-8M98 152l8-10M24 104l5 8M150 104l-5 8')}`,
};
/** Stands on the plan of the yard, with nothing behind it. */
const CLEAR = 'tree-mark';
/** On the build bar as well, so they are kept with its pictures. */
const BAR = new Set(['crenels']);
/** The raiders' own cart: the one from the build bar in their red, by the colour of its wood alone. */
const RED_CART = 'raidVolley';

const uri = f => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
// Existing guide portraits may be custom illustrations. Only replace an existing file by explicit request.
const only = process.argv.slice(2);
const todo = [...Object.keys(CUT), ...Object.keys(DRAWN), RED_CART].filter(id =>
  only.length ? only.includes(id) : !existsSync(`public/ui/${BAR.has(id) ? 'build' : 'guide'}/${id}.webp`));
if (!todo.length) process.exit(0);
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), page = await browser.newPage();
for (const id of todo) {
  const c = CUT[id], svg = DRAWN[id] && `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE * 4}" height="${SIZE * 4}" viewBox="0 0 176 176">${id === CLEAR ? '' : `<rect width="176" height="176" fill="${PAPER}"/>`}<g stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" ${id.endsWith('orse') ? '' : 'transform="translate(10 10) scale(.886)"'}>${DRAWN[id]}</g></svg>`;
  const src = svg ? `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` : uri(c ? `public/woodcuts/${c[0]}.webp` : 'public/ui/build/volley.webp');
  const out = await page.evaluate(async ([src, c, red, SIZE, PAPER, clear]) => {
    const img = new Image(); img.src = src; await img.decode(); const can = document.createElement('canvas'); can.width = can.height = SIZE; const g = can.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = PAPER; if (!clear) g.fillRect(0, 0, SIZE, SIZE);
    if (c) { const w = img.width / c[1], h = img.height / c[2], m = 16; g.drawImage(img, c[3] * w, c[4] * h, w, h, m, m, SIZE - 2 * m, SIZE - 2 * m); } else g.drawImage(img, 0, 0, SIZE, SIZE);
    if (red) { const d = g.getImageData(0, 0, SIZE, SIZE), p = d.data; for (let i = 0; i < p.length; i += 4) { const [r, gr, b] = [p[i], p[i + 1], p[i + 2]], sat = (r - b) / Math.max(r, 1), k = Math.min(1, Math.max(0, (sat - .32) / .2)); if (r > gr) { p[i] = r * (1 - .14 * k); p[i + 1] = gr * (1 - .56 * k); p[i + 2] = b + (r * .16 - b) * k * .5; } } g.putImageData(d, 0, 0); }
    return can.toDataURL('image/webp', .92);
  }, [src, c, id === RED_CART, SIZE, PAPER, id === CLEAR]);
  writeFileSync(`public/ui/${BAR.has(id) ? 'build' : 'guide'}/${id}.webp`, Buffer.from(out.split(',')[1], 'base64')); console.log(id);
}
await browser.close();
