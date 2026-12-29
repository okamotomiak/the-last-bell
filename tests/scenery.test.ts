import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** Width and height of a lossy webp. */
const size = (name: string) => {
  const b = readFileSync(new URL('../public/' + name, import.meta.url)), at = b.indexOf('VP8 ');
  assert.ok(at > 0, name);
  return [b.readUInt16LE(at + 14) & 0x3fff, b.readUInt16LE(at + 16) & 0x3fff];
};

test('the pictures of the ground hold as many squares as field.ts loads, or all of it falls back to plain colours', () => {
  const field = readFileSync(new URL('../src/game/view/field.ts', import.meta.url), 'utf8');
  const loads = [...field.matchAll(/sheet\(\[([^\]]+)\], (\d+), 1024/g)];
  assert.equal(loads.length, 2);
  for (const [, files, layers] of loads) {
    let squares = 0;
    for (const [, file] of files.matchAll(/'\/([^']+)'/g)) {
      const [w, h] = size(file);
      assert.equal(w, 1024, file);
      squares += h / 1024;
    }
    assert.equal(squares, Number(layers));
  }
});
