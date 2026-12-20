import test from 'node:test';
import assert from 'node:assert/strict';
import { pathOf, report } from '../src/game/layout.ts';

const el = (tagName: string, cls: string[] = [], id = '') => ({ tagName, id, classList: cls, parentElement: null as any, children: [] as any[] });
const kid = (p: any, c: any) => { c.parentElement = p; p.children.push(c); return c; };

test('a layout path finds the same piece again, siblings told apart', () => {
  const body = el('BODY'), top = kid(body, el('DIV', ['top'])), a = kid(top, el('BUTTON', ['btn', 'ico'])), b = kid(top, el('BUTTON', ['btn', 'ico']));
  assert.equal(pathOf(a), 'div.top > button.btn.ico:nth-of-type(1)');
  assert.equal(pathOf(b), 'div.top > button.btn.ico:nth-of-type(2)');
  const root = kid(body, el('DIV', [], 'hud')), x = kid(root, el('SPAN', ['tag', '_x1:hover']));
  assert.equal(pathOf(x), '#hud > span.tag', 'ids anchor the path and odd class names are dropped');
});

test('the copied report keeps only pieces that changed', () => {
  const r = JSON.parse(report('play/build', [{ path: 'a', dx: 4, dy: 0, label: '' }, { path: 'b', dx: 0, dy: 0, label: '' }, { path: 'c', dx: 0, dy: 0, note: 'bigger', label: '' }]));
  assert.deepEqual(r.changes.map((c: any) => c.path), ['a', 'c']);
  assert.equal(r.screen, 'play/build');
});
