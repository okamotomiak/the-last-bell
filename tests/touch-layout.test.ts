// The phone layout: it stays off the desktop, its buttons are large enough, and its corners fit side by side. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { useGame } from '../src/game/store.ts';
import { flip, useHud } from '../src/game/ui/hud.ts';

const css = readFileSync(new URL('../src/app/touch.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
type Rule = { path: string[]; body: string };
/** Every declaration with the selectors it is nested in. */
function rules(text: string) {
  const out: Rule[] = [], path: string[] = []; let word = '';
  for (const c of text) {
    if (c === '{') { path.push(word.trim()); word = ''; } else if (c === ';' || c === '}') { if (word.trim()) out.push({ path: [...path], body: word.trim() }); word = ''; if (c === '}') { assert.ok(path.length, 'a brace too many'); path.pop(); } } else word += c;
  }
  assert.equal(path.length, 0, 'a brace is missing'); return out;
}
const all = rules(css), px = (r: Rule, name: string) => { const m = r.body.match(new RegExp(`^${name}:\\s*(\\d+)px`)); return m && Number(m[1]); };
const phone = all.filter(r => r.path[0] === ".shell[data-phone='true']");

test('every rule hangs on a phone, a finger, or something only fingers bring up', () => {
  const free = /^(\.stage canvas|\.grips( i| \.far)?|\.swing( \.btn)?)$/;
  for (const r of all) assert.ok(/data-phone='true'/.test(r.path[0]) || r.path[0] === '@media (pointer: coarse)' || free.test(r.path[0]), r.path.join(' > '));
});
test('no button on a phone is made smaller than 44 pixels', () => {
  const buttons = /\.(btn|tile|cmd|troop|medal|shelf|place|go|start|tab-of|stock-choice)\b[^ ]*( button)?$/; let seen = 0;
  for (const r of all) for (const s of r.path.at(-1)!.split(',')) if (buttons.test(s.trim())) for (const k of ['width', 'height', 'min-width', 'min-height']) {
    const v = px(r, k); if (!v) continue; seen++; assert.ok(v >= 44, `${r.path.join(' > ')}: ${r.body}`);
  }
  assert.ok(seen > 20, `${seen}`);
});
test('cards, clock and orders stand side by side on the narrowest phone', () => {
  const find = (sel: string, name: string) => phone.find(r => r.path.length === 2 && r.path[1] === sel && r.body.startsWith(name + ':'))!.body, n = (s: string, re: RegExp) => Number(s.match(re)![1]);
  const cards = { left: n(find('.troop-cards', 'left'), /\+ (\d+)px/), right: n(find('.troop-cards', 'right'), /\+ (\d+)px/) }, orders = 2 * n(find('.cmds, .told', 'grid-template-columns'), /(\d+)px/) + 6 + 12, card = px(phone.find(r => r.path.at(-1) === '.troop' && r.body.startsWith('width'))!, 'width')!;
  assert.ok(orders <= cards.right, `${orders} of ${cards.right}`); assert.ok(3 * 48 + 2 * 6 <= cards.left); assert.ok(640 - 16 - cards.left - cards.right >= 4 * (card + 5), 'four cards without scrolling at 640');
});
test('one thing is folded out at a time, and it folds away when something is taken in hand', () => {
  const g = useGame.getState(), open = () => Object.entries(useHud.getState()).filter(([, on]) => on).map(([k]) => k);
  g.set({ tool: 'select', sel: null }); flip('drawer'); assert.deepEqual(open(), ['drawer']); flip('options'); assert.deepEqual(open(), ['options']); flip('options'); assert.deepEqual(open(), []);
  flip('drawer'); g.set({ tool: 'post' }); assert.deepEqual(open(), []); g.set({ tool: 'select', sel: 'a' });
  flip('forms'); g.set({ sel: 'b' }); assert.deepEqual(open(), ['forms'], 'another soldier keeps the formations'); g.set({ sel: null }); assert.deepEqual(open(), []);
});
