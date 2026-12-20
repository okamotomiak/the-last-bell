'use client';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { contacts, controlAt, pairKey, pieceQ, sizeOf, wirePoints, type Piece, type V3 } from '../../sim/model.ts';
import { ZUP, qmul } from '../../sim/math.ts';
import { frameAt, headTick, indexOf, pose, POSE, since, rigAt, ropeReleased, ropeVersions } from '../recording.ts';
import { player, useGame } from '../store.ts';
import { usePick } from '../ui/bits.tsx';
import { useStress } from '../ui/Ropes.tsx';
import { latchFor } from './suspensionArt.ts';
import { deadfallSides } from './deadfall.ts';
import { bronze, cableRoute, drawCable, drawCut, lash } from './cableArt.ts';
import { HZ } from '../../sim/tune.ts';

const Y = new Vector3(0, 1, 0),
  q = new Quaternion(),
  from = new Vector3(),
  to = new Vector3(),
  scale = new Vector3(),
  mat = new Matrix4(),
  color = new Color();
const unroll = new Quaternion(...ZUP).invert(),
  identity = new Quaternion();
const ca = new Vector3(),
  cb = new Vector3(),
  qa = new Quaternion(),
  qb = new Quaternion();
const X = new Vector3(1, 0, 0),
  xf = new Float32Array(POSE);
const brass = '#ffbe53',
  hemp = '#deb56b',
  wood = '#6b4026',
  iron = '#343538';
const tint = (load: number) => (load >= 0.6 ? '#fa4426' : load >= 0.3 ? '#ffbb1b' : '#4ada82');
const orientation = (p: Piece) => (p.kind === 'beam' || p.kind === 'brace' ? qmul(pieceQ(p), ZUP) : pieceQ(p));
const at = (p: Piece): V3 => [p.x, p.y, p.z];
const up = (a: V3, offset: number): V3 => [a[0], a[1] + offset, a[2]];
// Anything thinner than a hand's width is rope, except the bronze spokes of a pulley.
const corded = (mesh: InstancedMesh, w: number, c: string) =>
  (mesh.geometry.getAttribute('twist') as InstancedBufferAttribute | undefined)?.setX(mesh.count, w < 0.07 && c !== bronze ? 1 : 0);
function add(mesh: InstancedMesh, p: V3, size: V3, c: string, turn?: Quaternion) {
  if (mesh.count >= mesh.instanceMatrix.count) return;
  mat.compose(from.fromArray(p), turn ?? q.identity(), scale.fromArray(size));
  mesh.setMatrixAt(mesh.count, mat);
  corded(mesh, size[0], c);
  mesh.setColorAt(mesh.count++, color.set(c));
}
function span(mesh: InstancedMesh, a: V3, b: V3, w: number, c: string) {
  to.fromArray(b).sub(from.fromArray(a));
  const h = to.length();
  if (h < 0.001) return;
  q.setFromUnitVectors(Y, to.normalize());
  add(mesh, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [w, h, w], c, q);
}
function segment(mesh: InstancedMesh, start: Vector3, end: Vector3, w: number, c: string) {
  if (mesh.count >= mesh.instanceMatrix.count) return;
  const length = to.subVectors(end, start).length();
  if (length < 0.001) return;
  mat.compose(from.lerpVectors(start, end, 0.5), q.setFromUnitVectors(Y, to.normalize()), scale.set(w, length, w));
  mesh.setMatrixAt(mesh.count, mat);
  corded(mesh, w, c);
  mesh.setColorAt(mesh.count++, color.set(c));
}
// Rope gets three strands twisted around it, one turn every four widths.
// Worked out from the piece's own shape, so it needs no texture.
function strands(s: WebGLProgramParametersWithUniforms) {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float twist;\nvarying vec4 vRope;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRope = vec4(position.xz, position.y * length(instanceMatrix[1].xyz) / (4.0 * length(instanceMatrix[0].xyz)), twist);');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vRope;')
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nif (vRope.w > 0.5) { float s = fract(3.0 * (vRope.z + atan(vRope.x, vRope.y) / 6.2832)); diffuseColor.rgb *= mix(0.55, 1.08, smoothstep(0.0, 0.35, s) * smoothstep(1.0, 0.65, s)); }',
    );
}
const section = (p: Piece) => ['beam', 'post', 'plank', 'brace', 'stone', 'block', 'merlon', 'wedge'].includes(p.kind);

/** A single batch for each material, shared by all catches. A seek rebuilds from the recorded tick. */
export function RiggingView() {
  const { rec, phase, bp: plan, rev, overlay } = usePick('rec', 'phase', 'bp', 'rev', 'overlay');
  const recording = phase === 'build' ? null : rec,
    bp = recording?.blueprint ?? plan;
  const focus = useStress((g) => g.focus),
    stress = useStress((g) => (g.source === bp ? g.result : undefined));
  const heat = useRef<InstancedMesh>(null!),
    lines = useRef<InstancedMesh>(null!),
    solids = useRef<InstancedMesh>(null!);
  const data = useMemo(() => {
    const site = recording?.scenario ?? useGame.getState().scenario(),
      pieces = new Map(bp.pieces.map((p) => [p.id, p]));
    const active = ropeVersions(bp, recording?.cableEdits).filter(
      ({ f }) => f.cable || recording || f.rig || f.id === focus || overlay || pieces.get(f.a)?.sling,
    );
    const spots = new Map(
      active.some(({ f }) => !f.cable) ? contacts(bp.pieces, site.terrain).map((c) => [pairKey(c.a, c.b), c.p]) : [],
    );
    const ropes = active.flatMap(({ f, from, until }) => {
      const p = pieces.get(f.a),
        meet = spots.get(pairKey(f.a, f.b));
      if (!p || p.fixed) return [];
      const cable = cableRoute(f, p, pieces);
      if (f.cable ? !cable : !meet) return [];
      const latch = p.sling?.deadfall
        ? deadfallSides(p, bp.pieces)[0]
        : p.sling && f.b === 'ground'
          ? latchFor(p, bp.pieces, site.terrain)
          : undefined;
      if (p.sling?.deadfall && !latch) return [];
      if (p.sling?.rear && !latch?.anchor) return [];
      const offset =
        cable?.a.local ??
        new Vector3(...meet!).sub(new Vector3(...at(p))).applyQuaternion(new Quaternion(...orientation(p)).invert());
      return [
        {
          f,
          from,
          until,
          p,
          cable,
          latch,
          offset,
          manual: controlAt(p, site),
          point: controlAt(p, site, f.rig),
        },
      ];
    });
    return { site, pieces, ropes, cables: ropes.filter((entry) => entry.cable).length, all: bp.pieces.filter(section) };
  }, [bp, recording, focus, overlay, rev]);
  useFrame(() => {
    const h = heat.current,
      rod = lines.current,
      box = solids.current;
    if (!h || !rod || !box) return;
    h.count = rod.count = box.count = 0;
    if (!overlay && !data.ropes.length) return;
    const r = recording?.frames.length ? recording : null,
      t = player.cursor,
      fi = r ? frameAt(r, t) : 0,
      idx = r ? indexOf(r) : null;
    const read = (id: string) => {
      const slot = idx?.liveSlot(id, t);
      return !!(r && slot !== undefined && pose(r, slot, t, fi, xf));
    };
    const here = (p: Piece): V3 | undefined => (!r ? at(p) : read(p.id) ? [xf[0], xf[1], xf[2]] : undefined);
    if (overlay && (r || stress))
      for (const p of data.all) {
        const pos = here(p);
        if (!pos) continue;
        const load = r ? xf[7] : (stress?.pieces.get(p.id) ?? 0);
        const [a, b, c] = sizeOf(p);
        add(
          h,
          pos,
          [a + 0.05, b + 0.05, c + 0.05],
          tint(load),
          r ? q.fromArray(xf, 3).multiply(p.kind === 'beam' || p.kind === 'brace' ? unroll : identity) : q.fromArray(pieceQ(p)),
        );
      }
    const events = idx?.ties;
    const stroke = (a: Vector3, b: Vector3, diameter: number, c: string) => segment(rod, a, b, diameter, c);
    // Paused command ticks can fall just after the last sampled physics frame.
    const routeTick = r && phase === 'run' && t >= headTick(r) ? Math.max(t, r.cableEdits?.at(-1)?.tick ?? t) : t;
    for (const { p, point: current, manual, offset, f, latch, cable, from: born, until } of data.ropes) {
      if (routeTick < born || routeTick >= until) continue;
      const log = events?.get(f.id);
      const latest = log?.[since(log, Math.floor(t) + 1) - 1];
      const operating = latest?.rope === 'walking' || latest?.rope === 'cutting' || latest?.rope === 'pulling';
      const rig = Number.isFinite(born) || Number.isFinite(until) ? f.rig : rigAt(f, log, t);
      if (!overlay && !rig && focus !== f.id && !operating && !latch && !cable) continue;
      const point = rig === f.rig ? current : controlAt(p, data.site, rig);
      const weight = data.pieces.get(rig?.weight ?? ''),
        gate = data.pieces.get(rig?.lift ?? '');
      const released =
          latch || cable || rig?.wire
            ? ropeReleased(log, born, t)
            : latest?.type === 'release',
        a = here(p);
      if (!a) continue;
      const load = r ? xf[7] : (stress?.ties.get(f.id) ?? 0);
      const fire = r ? xf[8] : 0;
      // A sling's retaining rope is on the load. Its small trigger line
      // connects to the handle, following the rear post as it moves.
      const host = latch?.anchor ?? p;
      const base = latch?.anchor ? here(latch.anchor) : a;
      if (!base) continue;
      to.copy(latch?.trigger ?? offset);
      if (!latch || latch.anchor)
        to.applyQuaternion(r ? q.fromArray(xf, 3) : q.fromArray(orientation(host))).add(from.fromArray(base));
      const start = to.toArray() as V3;
      const mode = rig?.mode ?? 'cord',
        selected = f.id === focus;
      if (cable) {
        if (released && !r) continue;
        const other = data.pieces.get(f.b);
        // Where each tied piece is and how it is turned, for the knots round it.
        const frame = (piece: Piece, turn: Quaternion) =>
          r ? turn.fromArray(xf, 3).multiply(piece.kind === 'beam' || piece.kind === 'brace' ? unroll : identity) : turn.fromArray(pieceQ(piece));
        if (r && !read(p.id)) continue;
        ca.fromArray(r ? xf : at(p));
        frame(p, qa);
        if (r) {
          cable.a.pos.fromArray(start);
          if (!read(f.b)) continue;
          cable.b.pos.copy(cable.b.local).applyQuaternion(q.fromArray(xf, 3)).add(from.fromArray(xf));
          if (cable.via) {
            if (!read(cable.via.piece.id)) continue;
            cable.via.pos.copy(cable.via.local).applyQuaternion(q.fromArray(xf, 3)).add(from.fromArray(xf));
          }
        }
        if (other) {
          cb.fromArray(r ? (read(f.b), xf) : at(other));
          frame(other, qb);
        }
        const twine = fire > 0.15 ? '#643921' : overlay ? tint(load) : selected ? brass : hemp;
        lash(cable.a, ca, qa, sizeOf(p), cable.via?.pos ?? cb, stroke, twine);
        if (other) lash(cable.b, cb, qb, sizeOf(other), cable.via?.pos ?? ca, stroke, twine);
        const cut = released ? log?.find((e) => e.type === 'release' && (e.tick > born || (e.tick === born && !e.replaced))) : undefined;
        if (cut) {
          drawCut(cable, (t - cut.tick) / HZ, stroke, fire > 0.15 ? '#643921' : hemp);
          continue;
        }
        if (released) continue;
        drawCable(cable, stroke, overlay ? tint(load) : fire > 0.15 ? '#643921' : selected ? brass : hemp);
        if (overlay || selected) add(box, cable.b.pos.toArray(), [0.19, 0.19, 0.19], overlay ? tint(load) : brass);
      } else if (f.b !== 'ground' && r && !read(f.b)) continue;
      if (weight && gate) {
        const w = here(weight),
          g = here(gate);
        if (g) {
          const top = Math.max(weight.y + 0.65, gate.y + 3.65);
          const left: V3 = [gate.x, top, gate.z],
            right: V3 = [weight.x, top, weight.z];
          const base: V3 = [gate.x, gate.y - 1.1, gate.z];
          span(rod, [base[0], base[1] + 2.15, base[2]], left, 0.125, wood);
          span(rod, left, right, 0.145, wood);
          span(
            rod,
            up(left, -0.83),
            [left[0] + 0.35 * (right[0] - left[0]), top, left[2] + 0.35 * (right[2] - left[2])],
            0.11,
            wood,
          );
          for (const v of [left, right]) {
            add(rod, v, [0.39, 0.16, 0.39], iron, q.setFromUnitVectors(Y, X));
            add(rod, v, [0.2, 0.19, 0.2], brass, q.setFromUnitVectors(Y, X));
          }
          span(rod, up(left, 0.16), up(right, 0.16), 0.041, hemp);
          span(rod, left, g, 0.041, hemp);
          if (w) span(rod, w, right, 0.041, hemp);
          else span(rod, right, up(right, -0.6), 0.041, hemp);
        }
      }
      if (released) continue;
      if (overlay || selected) add(box, start, [0.29, 0.29, 0.29], overlay ? tint(load) : brass);
      if (!selected && !rig && !operating && !latch) continue;
      const [x, y, z] = point;
      const rope = (a: V3, b: V3) => span(rod, a, b, selected ? 0.042 : 0.034, fire > 0.15 ? '#643921' : selected ? brass : hemp);
      // Slack straightens as the timbers load up. The free fibres are tied
      // to the moving joint and use recorded strain, so a rewind restores them.
      const cord = (tip: V3) => {
        const sag = 0.11 * Math.max(0, 1 - load * 1.6);
        const mid: V3 = [(tip[0] + start[0]) / 2, (tip[1] + start[1]) / 2 - sag, (tip[2] + start[2]) / 2];
        rope(start, mid);
        rope(mid, tip);
        if (load > 0.42 || fire > 0.15)
          for (const d of [-1, 1]) {
            span(rod, mid, [mid[0] + 0.095 * d, mid[1] - 0.14, mid[2] + 0.055 * d], 0.013, fire > 0.15 ? '#c54e2b' : hemp);
          }
      };
      if ((mode === 'wire' || mode === 'plate' || mode === 'weak') && (operating || selected)) {
        span(rod, up(manual, -1.05), manual, 0.085, wood);
        add(box, manual, [0.16, 0.12, 0.12], brass);
        cord(manual);
      }
      if (mode === 'weak') {
        add(rod, start, [0.34, 0.085, 0.34], '#ca531e');
        continue;
      }
      if (mode === 'wire' || mode === 'plate') {
        const yaw = p.sling && mode === 'wire' ? (p.yaw * Math.PI) / 180 : 0;
        const edge = (k: number, h = 0): V3 => [x + k * Math.cos(yaw), y + h, z - k * Math.sin(yaw)];
        const wire = mode === 'wire' && rig?.wire ? wirePoints(p, data.site, rig) : undefined;
        const end = wire?.[0] ?? edge(mode === 'wire' ? -1.22 : -0.94);
        const heel: V3 = [start[0], end[1] - (mode === 'wire' ? 0.21 : 0), start[2]];
        rope(start, heel);
        rope(heel, [end[0], heel[1], end[2]]);
        if (mode === 'wire') {
          const far = wire?.[1] ?? edge(1.22);
          for (const tip of [end, far]) {
            add(box, up(tip, -0.02), [0.1, 0.52, 0.1], wood);
            add(box, up(tip, 0.18), [0.13, 0.065, 0.13], brass);
          }
          // Make the same red tripwire seen on the grid legible at yard zoom.
          if (wire && (phase === 'build' || selected || !useGame.getState().playing))
            span(rod, end, far, 0.062, fire > 0.15 ? '#643921' : '#df5630');
          else rope(end, far);
        } else {
          add(box, point, [1.92, 0.085, 1.67], iron);
          for (let i = -2; i <= 2; i++) add(box, [x + 0.36 * i, y + 0.06, z], [0.344, 0.065, 1.5], i % 2 ? wood : '#996039');
          for (const k of [-0.61, 0.61]) add(box, [x, y + 0.105, z + k], [1.84, 0.025, 0.085], brass);
        }
      } else {
        add(box, [x, y - 0.64, z], [0.13, 0.84, 0.13], wood);
        add(box, [x, y - 0.27, z], [0.21, 0.14, 0.21], iron);
        const tip: V3 =
          mode === 'lever'
            ? [x + 0.24 - 0.48 * (latest?.rope === 'pulling' ? Math.min(1, (t - latest.tick) / 38) : 0), y + 0.08, z]
            : point;
        span(rod, up(point, -0.3), tip, 0.075, mode === 'lever' ? iron : wood);
        add(box, tip, [0.21, 0.1, 0.12], brass);
        cord(tip);
      }
    }
    for (const mesh of [h, rod, box])
      if (mesh.count) {
        mesh.instanceMatrix.needsUpdate = true;
        const twist = mesh.geometry.getAttribute('twist');
        if (twist) twist.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
  });
  const count = Math.max(1, data.ropes.length);
  const room = count * 24 + data.cables * 32;
  return (
    <>
      <instancedMesh ref={heat} args={[undefined, undefined, Math.max(1, data.all.length)]} frustumCulled={false} renderOrder={5}>
        <boxGeometry />
        <meshBasicMaterial transparent depthWrite={false} opacity={0.52} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={lines} args={[undefined, undefined, room]} frustumCulled={false}>
        <cylinderGeometry args={[0.5, 0.5, 1, 10]}>
          <instancedBufferAttribute key={room} attach="attributes-twist" args={[new Float32Array(room), 1]} />
        </cylinderGeometry>
        <meshStandardMaterial roughness={0.74} onBeforeCompile={strands} />
      </instancedMesh>
      <instancedMesh ref={solids} args={[undefined, undefined, count * 12]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.78} />
      </instancedMesh>
    </>
  );
}
