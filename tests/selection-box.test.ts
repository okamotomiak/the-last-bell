import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Matrix4, type InstancedMesh, Vector3 } from 'three';
import { Marks, personBox, TONE } from '../src/game/view/marks.ts';

test('The box round a selected person stands upright', () => {
  const m = new Marks(), box = personBox({ x: 3, y: 1, z: -2 }); m.begin(); m.brackets(box, 0.02, 0.03, TONE.ochre); m.end();
  const bars = m.group.children[1] as InstancedMesh, M = new Matrix4(), along = new Vector3(); assert.equal(bars.count, 24);
  for (let i = 0; i < bars.count; i++) { bars.getMatrixAt(i, M); along.setFromMatrixColumn(M, 0).normalize(); assert.ok(Math.max(...along.toArray().map(Math.abs)) > 0.9999, 'every bar runs straight up or level'); }
  m.dispose();
});

test('Building never borrows the box that a replay turns with a fallen body', () => {
  const src = readFileSync(new URL('../src/game/view/stage.tsx', import.meta.url), 'utf8'), from = src.indexOf('function buildMarks('), body = src.slice(from, src.indexOf('\n}', from));
  assert.ok(from > 0 && body.includes('personBox(u)') && body.includes('personBox(v)')); assert.doesNotMatch(body, /\bput\b/);
});
