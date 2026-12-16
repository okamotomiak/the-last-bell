'use client';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as Orbit } from 'three-stdlib';
import {
  SPEC,
  aabbHalf,
  canFasten,
  contacts,
  label,
  obb,
  pairKey,
  placementError,
  restY,
  type Piece,
  type Scenario,
  type V3,
} from '../sim/model.ts';
import { HZ, type BodyMeta, type SimEvent } from '../sim/sim.ts';
import {
  advance,
  addPieces,
  cycleFastening,
  ghosts,
  movePiece,
  player,
  removePiece,
  snapped,
  useGame,
  type Ghost,
} from './store.ts';
import { alive, capLeader, frameAt, headTick, noteAt, pose, rootId, type Recording } from './recording.ts';
import { play } from './sound.ts';

const C = {
  wood: '#a9763f',
  woodB: '#8d5f33',
  frame: '#6d4a2c',
  stone: '#b9b8ae',
  boulder: '#6f6d6a',
  bronze: '#c08a3c',
  hot: new THREE.Color('#e2452c'),
  sel: new THREE.Color('#ffd166'),
  cut: '#e8c48f',
  rope: '#e6d3a3',
  iron: '#39424a',
  ok: '#7fb7a0',
  bad: '#e2452c',
};
const MAX = 2400,
  BIG = new THREE.Sphere(new THREE.Vector3(), 1e4);
const hash = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return ((h >>> 0) % 1000) / 1000;
};

interface Item {
  meta: BodyMeta;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  load: number;
}
const zup = new THREE.Quaternion(0, 0, Math.SQRT1_2, Math.SQRT1_2);
function staticItems(pieces: Piece[], s: Scenario): Item[] {
  const mk = (id: string, kind: BodyMeta['kind'], dims: V3, p: V3, yaw = 0, lay = false, frame = false): Item => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (yaw * Math.PI) / 180);
    if (lay) q.multiply(zup);
    return {
      meta: { slot: -1, id, parent: null, kind, dims, born: 0, died: Infinity, frame, cut: [false, false] },
      p: new THREE.Vector3(...p),
      q,
      load: 0,
    };
  };
  const b = s.bell;
  return [
    ...pieces.map((p) =>
      p.kind === 'stone'
        ? mk(p.id, 'stone', SPEC.stone.size, [p.x, p.y, p.z], p.yaw)
        : p.kind === 'post'
          ? mk(p.id, 'log', [0.2, 2.4, 0.2], [p.x, p.y, p.z], p.yaw)
          : mk(p.id, 'log', [0.15, 2.5, 0.15], [p.x, p.y, p.z], p.yaw, true),
    ),
    mk('frame-post-1', 'log', [0.2, 2.4, 0.2], [b[0] - 0.95, b[1] + 1.2, b[2]], 0, false, true),
    mk('frame-post-2', 'log', [0.2, 2.4, 0.2], [b[0] + 0.95, b[1] + 1.2, b[2]], 0, false, true),
    mk('frame-beam-1', 'log', [0.15, 2.4, 0.15], [b[0], b[1] + 2.55, b[2]], 0, true, true),
    mk('bell', 'bell', [0.36, 0.7, 0.36], [b[0], b[1] + 1.85, b[2]]),
  ];
}

// ---- geometry ----
function logGeometry() {
  // unit radius and height, pale end grain
  const g = new THREE.CylinderGeometry(1, 1, 1, 9, 1).toNonIndexed(),
    n = g.getAttribute('normal'),
    c = new Float32Array(n.count * 3);
  g.computeVertexNormals();
  const nn = g.getAttribute('normal');
  for (let i = 0; i < nn.count; i++) {
    const end = Math.abs(nn.getY(i)) > 0.9;
    c.set(end ? [1.5, 1.45, 1.3] : [1, 1, 1], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function splinterGeometry() {
  // a crown of uneven spikes for a broken log end, pointing +y
  const pos: number[] = [],
    n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      b = ((i + 1) / n) * Math.PI * 2,
      r = 0.96,
      h = 0.5 + 1.1 * hash(`s${i}`),
      m = (a + b) / 2;
    pos.push(
      Math.cos(b) * r,
      0,
      Math.sin(b) * r,
      Math.cos(a) * r,
      0,
      Math.sin(a) * r,
      Math.cos(m) * r * 0.7,
      h,
      Math.sin(m) * r * 0.7,
      0,
      0.15,
      0,
      Math.cos(b) * r,
      0,
      Math.sin(b) * r,
      Math.cos(m) * r * 0.7,
      h,
      Math.sin(m) * r * 0.7,
      Math.cos(a) * r,
      0,
      Math.sin(a) * r,
      0,
      0.15,
      0,
      Math.cos(m) * r * 0.7,
      h,
      Math.sin(m) * r * 0.7,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function stoneGeometry() {
  // slightly chamfered block
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3),
    p = g.getAttribute('position');
  const f = (v: number) => (Math.abs(v) > 0.4 ? v : Math.sign(v) * 0.44);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)],
      edge = v.filter((x) => Math.abs(x) > 0.49).length,
      k = edge > 1 ? 0.965 : 1;
    p.setXYZ(i, f(v[0]) * k, f(v[1]) * k, f(v[2]) * k);
  }
  const h = g.toNonIndexed();
  h.computeVertexNormals();
  return h;
}
const bellGeometry = () =>
  new THREE.LatheGeometry(
    [
      [0, 0.5],
      [0.16, 0.5],
      [0.27, 0.42],
      [0.33, 0.2],
      [0.38, -0.1],
      [0.5, -0.38],
      [0.6, -0.5],
      [0.54, -0.5],
      [0.4, -0.3],
      [0.28, 0.2],
      [0, 0.36],
    ].map(([x, y]) => new THREE.Vector2(x * 0.62, y * 0.72)),
    18,
  );

const PARTS = [
  // raider body parts in capsule space: geometry, offset, colour, role
  { g: () => new THREE.CylinderGeometry(0.17, 0.27, 0.72, 7), o: [0, 0.02, 0], c: '#7c3328', k: 'body' },
  { g: () => new THREE.SphereGeometry(0.135, 8, 6), o: [0, 0.52, 0], c: '#d9a781', k: 'body' },
  { g: () => new THREE.ConeGeometry(0.165, 0.24, 7), o: [0, 0.67, 0], c: '#59636b', k: 'body' },
  { g: () => new THREE.BoxGeometry(0.11, 0.5, 0.13).translate(0, -0.22, 0), o: [-0.1, -0.33, 0], c: '#3b3230', k: 'legL' },
  { g: () => new THREE.BoxGeometry(0.11, 0.5, 0.13).translate(0, -0.22, 0), o: [0.1, -0.33, 0], c: '#3b3230', k: 'legR' },
  { g: () => new THREE.BoxGeometry(0.09, 0.46, 0.1).translate(0, -0.2, 0), o: [0.24, 0.3, 0], c: '#8f4636', k: 'armR' },
  {
    g: () => new THREE.CylinderGeometry(0.23, 0.23, 0.05, 9).rotateX(Math.PI / 2),
    o: [-0.2, 0.08, 0.2],
    c: '#a07a4a',
    k: 'body',
  },
] as const;

function tmp() {
  return {
    m: new THREE.Matrix4(),
    m2: new THREE.Matrix4(),
    p: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    q2: new THREE.Quaternion(),
    s: new THREE.Vector3(),
    v: new THREE.Vector3(),
    c: new THREE.Color(),
  };
}

function Bodies({ scenario }: { scenario: Scenario }) {
  const logs = useRef<THREE.InstancedMesh>(null!),
    ends = useRef<THREE.InstancedMesh>(null!),
    stones = useRef<THREE.InstancedMesh>(null!),
    balls = useRef<THREE.InstancedMesh>(null!),
    bell = useRef<THREE.Mesh>(null!),
    parts = useRef<(THREE.InstancedMesh | null)[]>([]),
    ring = useRef<THREE.Mesh>(null!);
  const ids = useRef<{ log: string[]; stone: string[]; boulder: string[]; raider: string[] }>({
      log: [],
      stone: [],
      boulder: [],
      raider: [],
    }),
    walk = useRef(new Map<number, { d: number; x: number; z: number; t: number }>());
  const t = useMemo(tmp, []),
    buf = useMemo(() => new Float32Array(8), []);
  const geo = useMemo(
    () => ({
      log: logGeometry(),
      end: splinterGeometry(),
      stone: stoneGeometry(),
      ball: new THREE.IcosahedronGeometry(1, 1),
      bell: bellGeometry(),
      parts: PARTS.map((p) => p.g()),
    }),
    [],
  );
  const bp = useGame((s) => s.bp);
  const still = useMemo(() => staticItems(bp.pieces, scenario), [bp.pieces, scenario]);
  useLayoutEffect(() => {
    for (const m of [logs.current, ends.current, stones.current, balls.current, ...parts.current])
      if (m) {
        m.frustumCulled = false;
        m.boundingSphere = BIG;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.setColorAt(0, t.c.set('white'));
      }
  }, [t]);

  useFrame(() => {
    const g = useGame.getState(),
      n = { log: 0, end: 0, stone: 0, boulder: 0, raider: 0 },
      rec = g.phase === 'build' ? null : g.rec,
      sel = g.sel;
    const tint = (base: string, id: string, load: number) => {
      const j = 0.9 + hash(rootId(id)) * 0.2;
      t.c.set(base).multiplyScalar(j);
      if (g.overlay && rec) t.c.lerp(C.hot, Math.min(1, load * 1.1));
      if (sel && (sel === id || (rec && rootId(id) === sel))) t.c.lerp(C.sel, 0.65);
      return t.c;
    };
    const put = (b: BodyMeta, p: THREE.Vector3, q: THREE.Quaternion, load: number) => {
      if (b.kind === 'log') {
        if (n.log >= MAX) return;
        t.m.compose(p, q, t.s.set(b.dims[0], b.dims[1], b.dims[0]));
        logs.current.setMatrixAt(n.log, t.m);
        logs.current.setColorAt(n.log, tint(b.frame ? C.frame : b.dims[0] < 0.18 ? C.woodB : C.wood, b.id, load));
        ids.current.log[n.log++] = b.id;
        for (const k of [0, 1])
          if (b.cut[k]) {
            const y = k ? 0.5 : -0.5;
            t.v
              .set(0, y * b.dims[1], 0)
              .applyQuaternion(q)
              .add(p);
            t.q2.copy(q);
            if (!k) t.q2.multiply(t.q.set(1, 0, 0, 0));
            t.m2.compose(t.v, t.q2, t.s.set(b.dims[0], b.dims[0] * 1.3, b.dims[0]));
            ends.current.setMatrixAt(n.end++, t.m2);
          }
      } else if (b.kind === 'stone') {
        if (n.stone >= MAX) return;
        t.m.compose(p, q, t.s.set(...b.dims));
        stones.current.setMatrixAt(n.stone, t.m);
        stones.current.setColorAt(n.stone, tint(C.stone, b.id, load));
        ids.current.stone[n.stone++] = b.id;
      } else if (b.kind === 'boulder') {
        if (n.boulder >= 200) return;
        t.m.compose(p, q, t.s.setScalar(b.dims[0]));
        balls.current.setMatrixAt(n.boulder, t.m);
        balls.current.setColorAt(n.boulder, tint(C.boulder, b.id, 0));
        ids.current.boulder[n.boulder++] = b.id;
      } else if (b.kind === 'bell') {
        bell.current.position.copy(p);
        bell.current.quaternion.copy(q);
      } else {
        if (n.raider >= 600) return;
        let w = walk.current.get(b.slot);
        if (!w) walk.current.set(b.slot, (w = { d: 0, x: p.x, z: p.z, t: 0 }));
        const step = Math.hypot(p.x - w.x, p.z - w.z);
        if (step < 0.5) w.d += step;
        w.x = p.x;
        w.z = p.z;
        w.t += (Math.min(1, step * 30) - w.t) * 0.2;
        const up = 1 - 2 * (q.x * q.x + q.z * q.z) > 0.8,
          sw = Math.sin(w.d * 5.2) * 0.75 * w.t * (up ? 1 : 0),
          big = b.size ? 1.14 : 1,
          i = n.raider++;
        t.m.compose(p, q, t.s.setScalar(big));
        const holding = load > 0.001;
        PARTS.forEach((part, k) => {
          const a =
            part.k === 'legL'
              ? sw
              : part.k === 'legR'
                ? -sw
                : part.k === 'armR'
                  ? holding
                    ? -2.5 + Math.sin(w!.d + performance.now() / 90) * 0.15
                    : sw
                  : 0;
          t.q2.setFromAxisAngle(t.v.set(1, 0, 0), a);
          t.m2.compose(t.v.set(part.o[0], part.o[1], part.o[2]), t.q2, t.s.setScalar(1)).premultiply(t.m);
          const im = parts.current[k]!;
          im.setMatrixAt(i, t.m2);
          t.c.set(part.c);
          if (k === 0) t.c.offsetHSL(hash(b.id) * 0.03, 0, (hash(b.id) - 0.5) * 0.08);
          if (sel === b.id) t.c.lerp(C.sel, 0.7);
          im.setColorAt(i, t.c);
        });
        ids.current.raider[i] = b.id;
      }
    };
    if (rec && rec.frames.length) {
      const c = player.cursor,
        fi = frameAt(rec, c);
      for (const b of rec.bodies)
        if (b && alive(b, c) && pose(rec, b.slot, c, fi, buf))
          put(b, t.p.set(buf[0], buf[1], buf[2]), t.q.set(buf[3], buf[4], buf[5], buf[6]).clone(), buf[7]);
      const L = capLeader(rec, c);
      ring.current.visible = !!L;
      if (L) ring.current.scale.setScalar(Math.max(0.02, L.p));
    } else {
      for (const i of still) put(i.meta, t.p.copy(i.p), i.q, 0);
      ring.current.visible = false;
    }
    const flush = (m: THREE.InstancedMesh | null, k: number) => {
      if (!m) return;
      m.count = k;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    };
    flush(logs.current, n.log);
    flush(ends.current, n.end);
    flush(stones.current, n.stone);
    flush(balls.current, n.boulder);
    parts.current.forEach((p) => flush(p, n.raider));
  });
  const pick = (k: keyof typeof ids.current) => (e: ThreeEvent<MouseEvent>) => {
    const g = useGame.getState();
    if (g.phase === 'build' || e.delta > 5) return;
    e.stopPropagation();
    if (e.instanceId !== undefined) g.set({ sel: ids.current[k][e.instanceId] ?? null });
  };
  const mat = (o: object = {}) => <meshStandardMaterial flatShading roughness={0.92} {...o} />;
  return (
    <group>
      <instancedMesh
        name="log"
        userData={{ ids: ids.current }}
        ref={logs}
        args={[geo.log, undefined, MAX]}
        castShadow
        receiveShadow
        onClick={pick('log')}
      >
        {mat({ vertexColors: true })}
      </instancedMesh>
      <instancedMesh ref={ends} args={[geo.end, undefined, MAX]}>
        {mat({ color: C.cut, side: THREE.DoubleSide })}
      </instancedMesh>
      <instancedMesh
        name="stone"
        userData={{ ids: ids.current }}
        ref={stones}
        args={[geo.stone, undefined, MAX]}
        castShadow
        receiveShadow
        onClick={pick('stone')}
      >
        {mat()}
      </instancedMesh>
      <instancedMesh ref={balls} args={[geo.ball, undefined, 200]} castShadow receiveShadow onClick={pick('boulder')}>
        {mat()}
      </instancedMesh>
      <mesh ref={bell} geometry={geo.bell} castShadow>
        <meshStandardMaterial color={C.bronze} metalness={0.75} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {PARTS.map((p, k) => (
        <instancedMesh
          key={k}
          ref={(m) => {
            parts.current[k] = m;
          }}
          args={[geo.parts[k], undefined, 600]}
          castShadow
          onClick={pick('raider')}
        >
          {mat()}
        </instancedMesh>
      ))}
      <mesh
        ref={ring}
        position={[scenario.bell[0], scenario.bell[1] + 0.03, scenario.bell[2]]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <circleGeometry args={[scenario.ring, 40]} />
        <meshBasicMaterial color={C.bad} transparent opacity={0.45} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ---- place ----
function Yard({ s }: { s: Scenario }) {
  const y = s.yard,
    peaks = useMemo(
      () =>
        Array.from({ length: 22 }, (_, i) => {
          const a = (i / 22) * Math.PI * 2 + hash(`p${i}`) * 0.2,
            r = 46 + hash(`r${i}`) * 26,
            h = 14 + hash(`h${i}`) * 26;
          return { p: [Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r] as V3, r: 11 + hash(`w${i}`) * 12, h, t: i };
        }),
      [],
    );
  const crags = useMemo(() => {
    const out: { p: V3; s: V3; r: number }[] = [];
    const add = (x: number, z: number, i: number, k = 1) => {
      const h = (2.6 + hash(`c${i}`) * 3) * k;
      out.push({ p: [x, h / 2 - 0.3, z], s: [1.9 + hash(`x${i}`) * 1.2, h, 1.9 + hash(`z${i}`) * 1.2], r: hash(`q${i}`) * 3 });
    };
    let i = 0;
    for (let z = y.z0 - 1; z < y.z1; z += 2) {
      add(y.x0 - 1.3, z, i++);
      add(y.x1 + 1.3, z, i++);
    }
    for (let x = y.x0; x <= y.x1; x += 2) add(x, y.z0 - 1.4, i++, 1.3);
    return out;
  }, [y]);
  const b = s.build,
    e = s.entry,
    phase = useGame((q) => q.phase),
    rect = (r: typeof b, h = 0.03): V3[] => [
      [r.x0, h, r.z0],
      [r.x1, h, r.z0],
      [r.x1, h, r.z1],
      [r.x0, h, r.z1],
      [r.x0, h, r.z0],
    ];
  return (
    <group>
      <mesh name="ground" rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.5]} receiveShadow>
        <planeGeometry args={[120, 120, 1, 1]} />
        <meshStandardMaterial color="#8b9079" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, (y.z0 + y.z1) / 2]} receiveShadow>
        <planeGeometry args={[y.x1 - y.x0, y.z1 - y.z0]} />
        <meshStandardMaterial color="#a39c86" roughness={1} />
      </mesh>
      <group name="terrain">
        {s.terrain.map((t, i) => (
          <mesh key={i} position={t.c} castShadow receiveShadow>
            <boxGeometry args={[t.h[0] * 2, t.h[1] * 2, t.h[2] * 2]} />
            <meshStandardMaterial color={t.h[1] > 1 ? '#7f837f' : '#a8a698'} flatShading roughness={1} />
          </mesh>
        ))}
      </group>
      {crags.map((c, i) => (
        <mesh key={i} position={c.p} rotation={[0, c.r, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[c.s[0] * 0.55, c.s[0], c.s[1], 6]} />
          <meshStandardMaterial color={i % 3 ? '#777d7c' : '#858a85'} flatShading roughness={1} />
        </mesh>
      ))}
      {peaks.map((m, i) => (
        <group key={i} position={m.p}>
          <mesh>
            <coneGeometry args={[m.r, m.h, 6]} />
            <meshStandardMaterial color={i % 2 ? '#71828b' : '#7c8c93'} flatShading roughness={1} />
          </mesh>
          <mesh position={[0, m.h * 0.34, 0]}>
            <coneGeometry args={[m.r * 0.34, m.h * 0.34, 6]} />
            <meshStandardMaterial color="#eef1ee" flatShading roughness={1} />
          </mesh>
        </group>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[s.bell[0], s.bell[1] + 0.02, s.bell[2]]}>
        <ringGeometry args={[s.ring - 0.07, s.ring, 48]} />
        <meshBasicMaterial color="#f4ead0" />
      </mesh>
      {s.objective && (
        <Line
          points={[
            [s.bell[0] - 1.35, s.bell[1] + s.markY, s.bell[2]],
            [s.bell[0] + 1.35, s.bell[1] + s.markY, s.bell[2]],
          ]}
          color="#f4ead0"
          lineWidth={1.5}
          dashed
          dashSize={0.12}
          gapSize={0.08}
        />
      )}
      {phase === 'build' && (
        <>
          <Line points={rect(b)} color="#f4ead0" lineWidth={1.5} dashed dashSize={0.25} gapSize={0.15} />
          <Line points={rect(e)} color="#c9472f" lineWidth={1.5} dashed dashSize={0.25} gapSize={0.15} />
          <Tag p={[(e.x0 + e.x1) / 2, 0.1, Math.min(e.z1, 4.6)]} tone="danger">
            Raiders come this way ↑
          </Tag>
          {s.objective && <Tag p={[s.bell[0], s.bell[1] + 3.2, s.bell[2]]}>Bell must stay above the line</Tag>}
          <Threats s={s} />
        </>
      )}
    </group>
  );
}
const Tag = ({ p, children, tone }: { p: V3; children: React.ReactNode; tone?: 'danger' }) => (
  <Html position={p} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
    <div className={`tag ${tone ?? ''}`}>{children}</div>
  </Html>
);
function Threats({ s }: { s: Scenario }) {
  return (
    <>
      {s.impacts.map((im, i) => {
        const pts: V3[] = [];
        for (let k = 8; k <= 20; k++) {
          const u = (k / 20) * im.flight;
          pts.push([
            im.from[0] + ((im.target[0] - im.from[0]) / im.flight) * u,
            im.from[1] + ((im.target[1] - im.from[1]) / im.flight + 4.905 * im.flight) * u - 4.905 * u * u,
            im.from[2] + ((im.target[2] - im.from[2]) / im.flight) * u,
          ]);
        }
        return (
          <group key={i}>
            <Line points={pts} color="#c9472f" lineWidth={1.5} transparent opacity={0.55} dashed dashSize={0.3} gapSize={0.2} />
            <mesh position={im.target} raycast={() => null}>
              <octahedronGeometry args={[0.11]} />
              <meshBasicMaterial color="#c9472f" />
            </mesh>
            <Tag p={[im.target[0], im.target[1] + 1.9 + (i % 3) * 0.45, im.target[2]]} tone="danger">
              Boulder {i + 1} · {im.t} s
            </Tag>
          </group>
        );
      })}
    </>
  );
}

// ---- building ----
function PieceMesh({ p, color, opacity = 0.6 }: { p: Piece; color: string; opacity?: number }) {
  const s = SPEC[p.kind].size,
    q: [number, number, number] = [0, (p.yaw * Math.PI) / 180, 0];
  return (
    <group position={[p.x, p.y, p.z]} rotation={q}>
      <mesh rotation={p.kind === 'beam' ? [0, 0, Math.PI / 2] : [0, 0, 0]} raycast={() => null}>
        {p.kind === 'stone' ? (
          <boxGeometry args={s} />
        ) : (
          <cylinderGeometry
            args={[p.kind === 'post' ? 0.2 : 0.15, p.kind === 'post' ? 0.2 : 0.15, p.kind === 'post' ? 2.4 : 2.5, 9]}
          />
        )}
        <meshStandardMaterial color={color} transparent opacity={opacity} depthWrite={false} />
      </mesh>
    </group>
  );
}
function Editor({ s }: { s: Scenario }) {
  const { scene, camera, gl, controls } = useThree(),
    bp = useGame((q) => q.bp),
    tool = useGame((q) => q.tool),
    sel = useGame((q) => q.sel),
    yaw = useGame((q) => q.yaw),
    lift = useGame((q) => q.lift);
  const [ghost, setGhost] = useState<Ghost[]>([]),
    [moving, setMoving] = useState<Ghost | null>(null);
  const drag = useRef<{ a: [number, number]; id?: string; moved: boolean } | null>(null),
    lastXZ = useRef<[number, number] | null>(null),
    ray = useMemo(() => new THREE.Raycaster(), []);
  const spots = useMemo(() => contacts(bp.pieces, s.terrain), [bp.pieces, s.terrain]),
    kindOf = useMemo(() => {
      const m = new Map(bp.pieces.map((p) => [p.id, p.kind]));
      return (id: string) => m.get(id);
    }, [bp.pieces]);
  const building = tool === 'post' || tool === 'beam' || tool === 'stone';
  const hit = (e: PointerEvent) => {
    const r = gl.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1),
      camera,
    );
    const pieces = ['log', 'stone'].map((n) => scene.getObjectByName(n)!).filter(Boolean),
      land = [scene.getObjectByName('ground')!, ...(scene.getObjectByName('terrain')?.children ?? [])];
    const h = ray.intersectObjects([...pieces, ...land], false)[0];
    if (!h) return null;
    const list = (h.object.userData.ids as Record<string, string[]> | undefined)?.[h.object.name],
      id = list && h.instanceId !== undefined ? list[h.instanceId] : null,
      n = h.face!.normal.clone().transformDirection(h.object.matrixWorld);
    return { id: id && bp.pieces.some((p) => p.id === id) ? id : null, x: h.point.x, z: h.point.z, n, y: h.point.y };
  };
  const refresh = (b: [number, number]) => {
    if (!building) return;
    const k = tool as Piece['kind'],
      a = drag.current?.a ?? b,
      g = ghosts(k, yaw, lift, a, b, useGame.getState().bp, s);
    setGhost(g);
    const ok = g.filter((x) => !x.error);
    useGame
      .getState()
      .set({ tag: { n: ok.length, cost: ok.length * SPEC[k].cost, error: g.find((x) => x.error)?.error ?? null } });
  };
  useEffect(() => {
    if (building && lastXZ.current) refresh(lastXZ.current);
    else if (!building) {
      setGhost([]);
      useGame.getState().set({ tag: null });
    }
  }, [tool, yaw, lift, bp]); // eslint-disable-line
  useEffect(() => {
    const el = gl.domElement,
      orbit = controls as Orbit | null;
    const place = (h: NonNullable<ReturnType<typeof hit>>, kind: Piece['kind'], y: number, skip?: string) => {
      let { x, z } = h;
      const on = h.id && kind === 'beam' && useGame.getState().bp.pieces.find((p) => p.id === h.id && p.kind === 'post');
      if (on) return [on.x, on.z] as [number, number];
      /* a beam aimed anywhere on a post goes on its top */ if (Math.abs(h.n.y) < 0.5) {
        const e = aabbHalf(obb({ id: '', kind, x: 0, y: 0, z: 0, yaw: y }));
        x += h.n.x * e[0];
        z += h.n.z * e[2];
      }
      return snapped(kind, y, x, z, useGame.getState().bp.pieces, skip);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const h = hit(e);
      if (!h) return;
      if (building) {
        const b = place(h, tool as Piece['kind'], yaw);
        drag.current = { a: b, moved: false };
        if (orbit) orbit.enabled = false;
        el.setPointerCapture(e.pointerId);
        refresh(b);
      } else if (tool === 'select') {
        useGame.getState().set({ sel: h.id });
        if (h.id) {
          drag.current = { a: [e.clientX, e.clientY], id: h.id, moved: false };
          if (orbit) orbit.enabled = false;
          el.setPointerCapture(e.pointerId);
        }
      } else if (tool === 'erase' && h.id) {
        useGame.getState().edit(removePiece(h.id));
        useGame.getState().set({ sel: null });
        play('scrape', 0.4);
      }
    };
    const move = (e: PointerEvent) => {
      if (building) {
        const h = hit(e);
        if (!h) {
          if (!drag.current) setGhost([]);
          return;
        }
        const b = place(h, tool as Piece['kind'], yaw);
        lastXZ.current = b;
        refresh(b);
        return;
      }
      const d = drag.current;
      if (!d?.id) return;
      if (!d.moved && Math.hypot(e.clientX - d.a[0], e.clientY - d.a[1]) < 6) return;
      d.moved = true;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1),
        camera,
      );
      const b = useGame.getState().bp,
        p = b.pieces.find((q) => q.id === d.id);
      if (!p) return;
      const at = ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), -(p.y - SPEC[p.kind].size[1] / 2)),
        new THREE.Vector3(),
      );
      if (!at) return;
      const [x, z] = snapped(p.kind, p.yaw, at.x, at.z, b.pieces, p.id),
        q = { ...p, x, z };
      q.y = restY(q, b.pieces, s.terrain);
      setMoving({ piece: q, error: placementError(q, b.pieces, s) });
    };
    const up = (e: PointerEvent) => {
      const d = drag.current;
      drag.current = null;
      if (orbit) orbit.enabled = true;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (!d) return;
      const g = useGame.getState();
      if (building) {
        setGhost((gs) => {
          const ok = gs.filter((x) => !x.error).map((x) => x.piece),
            stones = g.bp.pieces.filter((p) => p.kind === 'stone').length;
          queueMicrotask(() => {
            if (!ok.length) {
              if (gs[0]?.error) g.say(gs[0].error);
            } else if (tool === 'stone' && stones + ok.length > s.stoneSupply) g.say(`Only ${s.stoneSupply} stones in supply`);
            else {
              g.edit(addPieces(ok, s));
              play('knock', 0.5);
            }
          });
          return [];
        });
      } else if (d.moved)
        setMoving((m) => {
          if (m)
            queueMicrotask(() => {
              if (m.error) g.say(m.error);
              else {
                g.edit(movePiece(m.piece, s));
                play('knock', 0.4);
              }
            });
          return null;
        });
    };
    const cancel = () => {
      drag.current = null;
      if (orbit) orbit.enabled = true;
      setGhost([]);
      setMoving(null);
    };
    el.addEventListener('pointerdown', down, true);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down, true);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  });
  const fast = useMemo(() => new Map(bp.fastenings.map((f) => [pairKey(f.a, f.b), f])), [bp.fastenings]),
    selP = bp.pieces.find((p) => p.id === sel);
  return (
    <group>
      {ghost.map((g, i) => (
        <PieceMesh key={i} p={g.piece} color={g.error ? C.bad : C.ok} />
      ))}
      {moving && <PieceMesh p={moving.piece} color={moving.error ? C.bad : C.ok} />}
      {selP && !moving && (
        <Html position={[selP.x, selP.y + SPEC[selP.kind].size[1] / 2 + 0.35, selP.z]} center style={{ pointerEvents: 'none' }}>
          <div className="tag">{label(selP.id)}</div>
        </Html>
      )}
      {spots.map((c) => {
        const f = fast.get(pairKey(c.a, c.b)),
          can = canFasten(c, kindOf),
          show = tool === 'fasten' || f || (sel && (c.a === sel || c.b === sel));
        if (!show || (!can && tool !== 'fasten' && c.a !== sel && c.b !== sel)) return null;
        const r = f ? 0.24 : 0.1,
          ground = c.b === 'ground';
        return (
          <group key={pairKey(c.a, c.b)} position={[c.p[0], c.p[1] + (ground ? 0.07 : 0), c.p[2]]}>
            {f ? (
              <mesh rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
                <torusGeometry args={[r, f.kind === 'iron' ? 0.05 : 0.035, 6, 14]} />
                <meshStandardMaterial
                  color={f.kind === 'iron' ? C.iron : C.rope}
                  metalness={f.kind === 'iron' ? 0.6 : 0}
                  roughness={0.5}
                />
              </mesh>
            ) : (
              <mesh raycast={() => null}>
                <octahedronGeometry args={[r]} />
                <meshBasicMaterial color={can ? '#f4ead0' : '#8a8f8c'} wireframe={can} />
              </mesh>
            )}
            {tool === 'fasten' && can && (
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  useGame.getState().edit(cycleFastening(c.a, c.b));
                  play('knock', 0.3);
                }}
                onPointerOver={() => {
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => {
                  document.body.style.cursor = '';
                }}
              >
                <sphereGeometry args={[0.3, 8, 6]} />
                <meshBasicMaterial transparent opacity={0.12} color={C.ok} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

// ---- playback ----
const DUST = 320;
function Playback() {
  const mesh = useRef<THREE.InstancedMesh>(null!),
    bits = useRef(Array.from({ length: DUST }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0.05 }))),
    next = useRef(0),
    prev = useRef(0),
    seen = useRef(-1),
    shake = useRef(0),
    t = useMemo(tmp, []),
    { camera, controls } = useThree(),
    jump = useRef(0),
    hud = useRef(0);
  const burst = (e: SimEvent, n: number, col: string, v: number) => {
    for (let i = 0; i < n; i++) {
      const b = bits.current[next.current],
        k = next.current;
      next.current = (next.current + 1) % DUST;
      b.p.set(...e.pos);
      b.v.set((Math.random() - 0.5) * v, Math.random() * v * 0.8, (Math.random() - 0.5) * v);
      b.life = 0.5 + Math.random() * 0.7;
      b.s = 0.03 + Math.random() * 0.06;
      mesh.current.setColorAt(k, t.c.set(col));
    }
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  };
  useFrame((_, raw) => {
    const g = useGame.getState(),
      r = g.rec,
      dt = Math.min(raw, 0.1); // a hidden tab stops this loop, so time never jumps
    if (g.phase !== 'build' && r) {
      const jumped = jump.current !== player.jumped;
      jump.current = player.jumped;
      if (jumped) {
        prev.current = player.cursor;
        seen.current = r.id;
      }
      if (g.phase === 'run') advance(player.cursor + 18);
      if (g.playing) {
        const head = headTick(r),
          to = player.cursor + dt * HZ * g.speed;
        player.cursor = Math.min(to, head);
        if (r.ended && player.cursor >= head) {
          if (g.phase === 'run') g.review();
          else g.set({ playing: false });
        }
      }
      if (player.cursor > prev.current && player.cursor - prev.current < 30)
        for (const e of r.events)
          if (e.tick > prev.current && e.tick <= player.cursor) {
            const near = Math.max(0.15, 1 - camera.position.distanceTo(t.v.set(...e.pos)) / 60);
            if (e.type === 'split') {
              burst(e, 22, '#d9ab6d', 4.5);
              play('snap', near);
              shake.current = 0.22;
            } else if (e.type === 'fracture') {
              burst(e, 26, '#d5d3c8', 3.5);
              play('crack', near);
              shake.current = 0.25;
            } else if (e.type === 'release') {
              burst(e, 8, '#e6d3a3', 2.5);
              play('creak', near * 0.8);
            } else if (e.type === 'shift') {
              burst(e, 5, '#c8c3b2', 1.5);
              play('scrape', near * 0.5);
            } else if (e.type === 'fall') play('thud', near * 0.6);
            else if (e.type === 'impact') play('whoosh', 0.5);
            else if (e.type === 'win' && r.scenario.objective) play('bell', 1);
            else if (e.type === 'lose') play('horn', 0.7);
          }
      prev.current = player.cursor;
      const now = performance.now();
      if (now - hud.current > 90) {
        hud.current = now;
        window.dispatchEvent(new Event('lb-tick'));
      }
    }
    bits.current.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.v.y -= 9 * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.03) {
          b.p.y = 0.03;
          b.v.set(0, 0, 0);
        }
      }
      t.m.compose(b.p, t.q.identity(), t.s.setScalar(b.life > 0 ? b.s : 0));
      mesh.current.setMatrixAt(i, t.m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    const o = controls as Orbit | null;
    if (o && player.focus) {
      t.v.set(...player.focus);
      const d = t.v
        .clone()
        .sub(o.target)
        .multiplyScalar(Math.min(1, dt * 6));
      o.target.add(d);
      camera.position.add(d);
      if (t.v.distanceTo(o.target) < 0.05) player.focus = null;
      o.update();
    }
    if (shake.current > 0 && g.shake && g.playing) {
      shake.current -= dt;
      const k = shake.current * 0.25;
      camera.position.x += (Math.random() - 0.5) * k;
      camera.position.y += (Math.random() - 0.5) * k;
    }
  });
  return (
    <instancedMesh
      ref={(m) => {
        if (m) {
          mesh.current = m;
          m.frustumCulled = false;
        }
      }}
      args={[undefined, undefined, DUST]}
      raycast={() => null}
    >
      <boxGeometry />
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}
/** Route of the selected raider and a marker on the selected event. */
function Inspect() {
  const sel = useGame((s) => s.sel),
    rec = useGame((s) => s.rec),
    [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    window.addEventListener('lb-tick', f);
    return () => window.removeEventListener('lb-tick', f);
  }, []);
  if (!rec || !sel) return null;
  const c = player.cursor,
    f = rec.frames[frameAt(rec, c)],
    b =
      rec.bodies.find((x) => x && x.id === sel && alive(x, c)) ??
      rec.bodies.find((x) => x && rootId(x.id) === sel && alive(x, c));
  if (!f || !b || b.slot >= f.n) return null;
  const o = b.slot * 8,
    p: V3 = [f.xf[o], f.xf[o + 1], f.xf[o + 2]],
    note = b.kind === 'raider' ? noteAt(rec, b.id, c, true) : null,
    now = b.kind === 'raider' ? noteAt(rec, b.id, c) : null;
  let pts: V3[] = [];
  if (note?.route && now && ['seek', 'wait', 'retreat', 'capture'].includes(now.state)) {
    const R: V3[] = [];
    for (let i = 0; i < note.route.length; i += 3) R.push([note.route[i], note.route[i + 1], note.route[i + 2]]);
    let k = 0,
      d = 1e9;
    R.forEach((q, i) => {
      const e = Math.hypot(q[0] - p[0], q[2] - p[2]);
      if (e < d) {
        d = e;
        k = i;
      }
    });
    pts = [[p[0], Math.max(0.1, p[1] - 0.8), p[2]], ...R.slice(k)];
  }
  return (
    <>
      {pts.length > 1 && <Line points={pts} color="#ffd166" lineWidth={3} />}
      <Html position={[p[0], p[1] + (b.kind === 'raider' ? 1.15 : 0.6), p[2]]} center style={{ pointerEvents: 'none' }}>
        <div className="tag">{label(b.id)}</div>
      </Html>
    </>
  );
}
function CameraRig({ s }: { s: Scenario }) {
  const side = useGame((q) => q.side),
    { camera, controls } = useThree(),
    wide = useThree((t) => t.size.width / t.size.height);
  useEffect(() => {
    const o = controls as Orbit | null;
    if (!o) return;
    const far = wide < 1.2 ? 1.35 : 1;
    if (side) {
      o.target.set(0, 1.2, -1.5);
      camera.position.set(0.01, 2.2, 13 * far);
    } else {
      const c = s.objective ? [3.6, 9.4, 14.2] : [7.2, 9.2, 12.2];
      o.target.set(0, 0.2, s.objective ? -0.9 : 0.5);
      camera.position.set(c[0] * far, c[1] * far, c[2] * far);
    }
    o.update();
  }, [side, s.id, controls]); // eslint-disable-line
  return null;
}
export default function Scene({ scenario }: { scenario: Scenario }) {
  const phase = useGame((s) => s.phase),
    rec: Recording | null = useGame((s) => s.rec),
    tool = useGame((s) => s.tool);
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 42, near: 0.1, far: 220, position: [3.6, 9.4, 14.2] }}
      style={{ cursor: phase === 'build' && tool !== 'select' ? 'crosshair' : 'default' }}
      aria-label="Courtyard view"
    >
      <color attach="background" args={['#c3d2d6']} />
      <fog attach="fog" args={['#c3d2d6', 38, 110]} />
      <hemisphereLight args={['#dfeaf0', '#7a7562', 1.5]} />
      <directionalLight
        position={[-11, 17, 9]}
        intensity={2.6}
        color="#ffe9c9"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-far={50}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Yard s={scenario} />
      <Bodies scenario={scenario} />
      {phase === 'build' ? <Editor s={scenario} /> : rec && <Inspect />}
      <Playback />
      <OrbitControls
        makeDefault
        maxPolarAngle={Math.PI / 2 - 0.04}
        minDistance={3}
        maxDistance={34}
        enableDamping={false}
        mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
      />
      <CameraRig s={scenario} />
    </Canvas>
  );
}
