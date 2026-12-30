import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { animate } from '../src/game/view/actors.ts';
import { modelMaterial } from '../src/game/view/material.ts';
import { vary, type Role } from '../src/game/view/variety.ts';
import { samples } from '../src/game/view/warm.ts';

const poses = { value: new T.DataTexture(new Float32Array(16), 4, 1, T.RGBAFormat, T.FloatType) };
/** A role's material as the yard makes it (ActorBatch.dress), or on a row that is counted instead. */
const dressed = (role: Role, row: boolean) => { const m = modelMaterial(new T.MeshStandardMaterial({ name: role })); animate(m, poses, false, row); vary(m, role, false); return m; };
const vertex = (m: T.Material) => { const s = { vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader, uniforms: {}, defines: {} }; m.onBeforeCompile(s as unknown as Parameters<T.Material['onBeforeCompile']>[0], {} as T.WebGLRenderer); return s.vertexShader; };

test('whoever is made ahead finds the row of a pose the way people in the yard do', () => {
  const ahead = samples(new T.Texture(), poses).map(o => o.material as T.MeshStandardMaterial), roles = ['footman', 'orc', 'guard', 'warg'] as const;
  for (const role of roles) {
    const m = ahead.find(m => m.name === role)!, real = dressed(role, true); assert.ok(m, role);
    assert.ok(m.customProgramCacheKey().startsWith(real.customProgramCacheKey()), role);
    const row = /int lbRow\(\) \{[^}]*\}/; assert.equal(row.exec(vertex(m))?.[0], row.exec(vertex(real))?.[0], role);
  }
});
test('two ways to find a row never share a program', () => {
  for (const role of ['footman', 'orc', 'guard', 'warg'] as const) assert.notEqual(dressed(role, true).customProgramCacheKey(), dressed(role, false).customProgramCacheKey());
});
