// The golem as it is staged for filming: nobody runs the simulator here, so the made-up paths have to meet by themselves.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { golemScene } from '../src/game/view/golemScene.ts';
import { Show } from '../src/game/view/show.ts';
import { frameAt, pose, POSE } from '../src/game/recording.ts';

const staged = (only: string) => { const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), only).make(), a = new Float32Array(POSE); return { r, at: (slot: number, tick: number) => { pose(r, slot, tick, frameAt(r, tick), a); return { p: new T.Vector3(a[0], a[1], a[2]), q: new T.Quaternion(a[3], a[4], a[5], a[6]), aux: a[8] }; } }; };

test('the swinging log drives on through the leg it breaks, its ropes hang in a bow while they are slack, and the man beside it starts back', () => {
  const { r, at } = staged('trap'), hit = r.events.find(e => e.type === 'part')!.tick, log = r.bodies.find(b => b!.kind === 'log' && b!.dims[0] === .24)!, ropes = r.bodies.filter(b => b!.kind === 'log' && b!.dims[0] < .05), man = r.bodies.find(b => b!.type === 'guard')!;
  const end = (tick: number) => { const { p, q } = at(log.slot, tick); return p.sub(new T.Vector3(0, log.dims[1] / 2, 0).applyQuaternion(q)); }, from = end(hit), way = from.clone().sub(end(hit - 6)).setY(0).normalize(); let on = 0; for (let t = hit; t < hit + 20; t++) on = Math.max(on, end(t).sub(from).dot(way));
  assert.ok(on > .22, `it stops ${on.toFixed(2)} m past the knee`);
  const lengths = ropes.slice(0, ropes.length / 2); let bend = 0; for (let t = hit; t < hit + 40; t += 3) { const turns = lengths.map(b => new T.Vector3(0, 1, 0).applyQuaternion(at(b!.slot, t).q)); bend = Math.max(bend, turns[0].angleTo(turns.at(-1)!)); for (let i = 1; i < turns.length; i++) assert.ok(turns[i].angleTo(turns[i - 1]) < .45, 'a kink'); }
  assert.ok(lengths.length > 3 && bend > .7, `a slack rope bends ${bend.toFixed(2)} rad`);
  const back = at(man.slot, hit + 30).p.z - at(man.slot, hit).p.z; assert.ok(back > .4, `he starts back ${back.toFixed(2)} m`);
});
