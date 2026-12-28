import * as T from 'three';
import { bays, remaining } from '../../sim/masonry.ts';
import { stones } from '../../sim/ashlar.ts';
import { ZUP, qmul, yawQ } from '../../sim/math.ts';
import { wheels, horizontalLog, pieceQ, sizeOf, shapeOfPart, type Blueprint, type Scenario, type V3, type Q4 } from '../../sim/model.ts';
import { ring } from '../../sim/fittings.ts';
import type { Stress } from '../../sim/stress.ts';
import { timberAt, frameAt, indexOf, POSE, pose, since, type Recording } from '../recording.ts';
import { readStress, spanLoad, type StressMode } from '../stressRead.ts';

// Two instanced draws across the entire yard. A local-coordinate ramp leaves
// texture and profile visible in silhouette and follows moving timber exactly.
const material = () =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
 attribute vec4 station;
 attribute vec3 bow;
 varying float vLoad, vLight;
 void main(){
   float u=clamp((station.w<.5 ? position.x : station.w<1.5 ? position.y : position.z)+.5,0.,1.);
   vLoad=mix(mix(station.x,station.y,min(1.,u*2.)),station.z,max(0.,u*2.-1.));
   vLight=.82+.18*abs(dot(normalize(mat3(instanceMatrix)*normal),normalize(vec3(.35,1.,.3))));
   vec4 pt=instanceMatrix*vec4(position,1.);
   float curve=max(0.,1.-6.25*(u-.5)*(u-.5));
   pt.xyz+=mat3(normalize(instanceMatrix[0].xyz),normalize(instanceMatrix[1].xyz),normalize(instanceMatrix[2].xyz))*bow*curve*curve;
   gl_Position=projectionMatrix*modelViewMatrix*pt;
 }`,
    fragmentShader: `
 varying float vLoad, vLight;
 void main(){
   float u=clamp(vLoad,0.,1.)*5.;
   vec3 c=mix(vec3(.008,.061,.81),vec3(.0,.60,.87),clamp(u,0.,1.));
   c=mix(c,vec3(.04,.63,.076),clamp(u-1.,0.,1.));
   c=mix(c,vec3(.92,.78,.026),clamp(u-2.,0.,1.));
   c=mix(c,vec3(.96,.16,.014),clamp(u-3.,0.,1.));
   c=mix(c,vec3(.86,.02,.011),clamp(u-4.,0.,1.));
   gl_FragColor=vec4(vLight*c,.82);
   #include <colorspace_fragment>
 }`,
  });
const v = new T.Vector3(),
  q = new T.Quaternion(),
  m = new T.Matrix4(),
  d = new T.Vector3();
const xf = new Float32Array(POSE);
const identity: Q4 = [0, 0, 0, 1];
const make = (geometry: T.BufferGeometry, n: number) => {
  const station = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  geometry.setAttribute('station', station);
  geometry.setAttribute('bow',new T.InstancedBufferAttribute(new Float32Array(n*3),3));
  const mesh = new T.InstancedMesh(geometry, material(), n);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.raycast = () => {};
  return mesh;
};
export function loadLayer(bp: Blueprint, s: Scenario) {
  const masonry = s.fixed ? bays(s).map((b) => ({ b, blocks: stones(b) })) : [];
  const capacity = masonry.reduce((n, c) => n + Math.max(c.blocks.length, c.b.boxes.length), 0);
  const extra = Math.max(16, bp.pieces.length + 8);
  const group = new T.Group();
  const boxes = make(new T.BoxGeometry(1, 1, 1, 14, 2, 2), extra + capacity);
  const logs = make(new T.CylinderGeometry(0.5, 0.5, 1, 12, 14), extra);
  group.add(boxes, logs);
  const pieces = bp.pieces
    .filter(
      (p) =>
        !p.tree && !ring(p.gear?.kind) && ['post', 'brace', 'beam', 'plank', 'stone', 'merlon', 'block', 'gate', 'bridge', 'wedge'].includes(p.kind),
    )
    .map((p) => {
      const log = shapeOfPart(p) === 'log',
        dims = sizeOf(p),
        along = horizontalLog(p);
      const size: V3 = along ? [dims[1], dims[0], dims[2]] : dims;
      const axis = log ? 1 : size.indexOf(Math.max(...size));
      const local = along ? 0 : axis;
      const points = bp.fastenings.flatMap((f) => {
        const c=f.cable;
        if (!c) return [];
        const anchors=[{id:f.a,point:c.a},...wheels(c),{id:f.b,point:c.b}];
        return anchors.filter(k=>k.id===p.id).map(k=>({id:f.id,u:0.5+((along?-1:1)*k.point[local])/dims[local]}));
      });
      return { p, log, size, axis, points, turn: along ? qmul(pieceQ(p), ZUP) : pieceQ(p) };
    });
  function add(mesh: typeof boxes, c: ArrayLike<number>, turn: ArrayLike<number>, size: V3, axis: number, levels: number[],bend?:number[]) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const i = mesh.count++;
    mesh.geometry.getAttribute('bow').setXYZ(i,bend?.[0]??0,bend?.[1]??0,bend?.[2]??0);
    mesh.setMatrixAt(i, m.compose(v.fromArray(c), q.fromArray(turn), d.fromArray(size).addScalar(0.045)));
    mesh.geometry.getAttribute('station').setXYZW(i, levels[0], levels[1], levels[2], axis);
  }
  return {
    group,
    draw(r: Recording | null, t: number, mode: StressMode, trial?: Stress | null) {
      group.visible = true;
      boxes.count = logs.count = 0;
      const idx = r ? indexOf(r) : null,
        fi = r ? frameAt(r, t) : 0;
      const loads = readStress(r, t, mode, trial);
      for (const { p, log, size, axis, points, turn } of pieces) {
        const slot = idx?.liveSlot(p.id, t);
        if (r && (slot === undefined || !pose(r, slot, t, fi, xf))) continue;
        const n = loads.body(p.id, slot ?? -1);
        let high = 0,
          at = 0.5,
          left = 0,
          right = 0;
        for (const k of points) {
          const y = loads.tie(k.id);
          if (k.u < 0.25) left = Math.max(left, y);
          if (k.u > 0.75) right = Math.max(right, y);
          if (y > high) {
            high = y;
            at = k.u;
          }
        }
        const levels =
          p.kind === 'post'
            ? [Math.max(n, high * 0.65), Math.max(n * 0.78, high * 0.48), Math.max(n * 0.24, high)]
            : Math.max(...size) / Math.max(0.01, Math.min(...size)) > 2
              ? spanLoad(n, left, right, at, high)
              : [n, n, n];
        add(log ? logs : boxes, r ? xf : [p.x, p.y, p.z], r ? xf.subarray(3, 7) : turn, size, axis, levels,r&&slot!==undefined?timberAt(r,slot,t,fi):p.warp);
      }
      // The fortress has immobile stones with recorded mortar damage until
      // each one detaches. Reconstruct the same courses that the camera sees.
      if (masonry.length) {
        const events = idx?.masonry ?? [],
          latest = new Map<number, (typeof events)[number]>();
        for (let i = 0, n = since(events, Math.floor(t) + 1); i < n; i++) {
          const e = events[i];
          latest.set(e.masonry!.index, e);
        }
        for (const { b, blocks } of masonry) {
          const e = latest.get(b.index),
            state = e?.masonry;
          const remain = state?.height ?? b.crown;
          if (blocks.length) {
            const missing = new Set(state?.loose),
              crack = new Map(state?.cracked);
            for (const o of blocks) {
              if (missing.has(o.key)) continue;
              const base = 0.11 * Math.max(0, (remain - o.c[1]) / (b.crown - b.base));
              const n = Math.max(base, crack.get(o.key) ?? 0);
              add(boxes, o.c, yawQ(o.yaw), o.dims, 1, [n, n, n]);
            }
          } else
            for (const o of remaining(b, remain)) {
              const n = state?.wear ?? 0;
              add(boxes, o.c, identity, o.h.map((x) => x * 2) as V3, 1, [Math.max(0.11, n), Math.max(0.07, n), n]);
            }
        }
      }
      for (const batch of [boxes, logs])
        if (batch.count) {
          batch.instanceMatrix.needsUpdate = true;
          batch.geometry.getAttribute('station').needsUpdate = true;
          batch.geometry.getAttribute('bow').needsUpdate = true;
        }
      return loads;
    },
    dispose() {
      for (const batch of [boxes, logs]) {
        batch.dispose();
        batch.material.dispose();
        batch.geometry.dispose();
      }
    },
  };
}
