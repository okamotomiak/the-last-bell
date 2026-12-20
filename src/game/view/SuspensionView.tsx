'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { ZUP } from '../../sim/math.ts';
import { sizeOf, type Box, type Fastening, type Piece } from '../../sim/model.ts';
import { linesFor, positionOf, rotationOf, slope } from '../../sim/suspension.ts';
import { HZ } from '../../sim/tune.ts';
import { alive, frameAt, indexOf, pose, POSE, touched, type Recording } from '../recording.ts';
import { open4work, player, useGame } from '../store.ts';
import { useHangGhost } from '../ui/Ropes.tsx';
import { usePick } from '../ui/bits.tsx';
import { live } from './live.ts';
import { TONE } from './marks.ts';
import { deadfallSides, deckDetails, decorateDeck, fallPath, previewCords, previewDeck, sideRig } from './deadfall.ts';
import { boulderGeo } from './shapes.ts';
import {
  anchorTree,
  binding,
  disposeSuspensionArt,
  hangingLog,
  latchFor,
  makeLine,
  placeLine,
  retainingWinch,
} from './suspensionArt.ts';

// In build mode only. Show the centre of the load's unimpeded first swing.
// A blocked load can of course stop early or twist on its remaining stay.
function arc(load: Piece, stays: ReturnType<typeof linesFor>) {
  const centre = new T.Vector3(...stays[0].pivot).lerp(new T.Vector3(...stays[1].pivot), 0.5);
  const yaw = slope(stays[0].anchor, stays[1].anchor);
  const axis = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const arm = new T.Vector3(...positionOf(load)).sub(centre);
  const angle = Math.atan2(-arm.x * Math.sin(yaw) - arm.z * Math.cos(yaw), -arm.y);
  const path = Array.from({ length: 41 }, (_, i) =>
    arm
      .clone()
      .applyAxisAngle(axis, (-2 * angle * i) / 40)
      .add(centre),
  );
  return guideLine(path);
}
function guideLine(path: T.Vector3[]) {
  return new T.Line(
    new T.BufferGeometry().setFromPoints(path),
    new T.LineDashedMaterial({
      color: 0xffcd72,
      dashSize: 0.105,
      gapSize: 0.1,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  ).computeLineDistances();
}

function highlight(node: T.Object3D, state: 'selected' | 'hidden' | 'normal') {
  if (node.userData.state === state) return;
  node.userData.state = state;
  node.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const mat = o.material;
    mat.emissive.setHex(state === 'selected' ? 0x593610 : 0);
    if (mat.alphaHash !== (state === 'hidden')) {
      mat.alphaHash = state === 'hidden';
      mat.opacity = mat.alphaHash ? 0.16 : 1;
      mat.needsUpdate = true;
    }
  });
}

function retainer(site: ReturnType<typeof latchFor>, load: T.Group, p: Piece, rear?: T.Group) {
  const { mount, pawl, spool, exit } = retainingWinch(rear ? undefined : site.pivot[1] - site.floor);
  const [, y, z] = sizeOf(p),
    beam = p.kind === 'beam';
  const line = makeLine(0.044),
    wrap = binding(y / 2, beam ? undefined : z / 2);
  if (beam) wrap.quaternion.fromArray(ZUP).invert();
  wrap.position.copy(site.hand);
  load.add(wrap);
  const start = new T.Vector3(),
    end = new T.Vector3(),
    tail = new T.Vector3();
  function draw(elapsed: number) {
    mount.visible = wrap.visible = line.visible = load.visible && (!rear || rear.visible);
    if (!mount.visible) return;
    const state = rear?.userData.state === 'selected' ? 'selected' : load.userData.state;
    highlight(mount, state);
    highlight(line, state);
    mount.position.copy(site.origin);
    mount.quaternion.copy(site.turn);
    if (rear) {
      mount.position.applyQuaternion(rear.quaternion).add(rear.position);
      mount.quaternion.premultiply(rear.quaternion);
    }
    start.copy(exit).applyQuaternion(mount.quaternion).add(mount.position);
    end.copy(site.hand).applyQuaternion(load.quaternion).add(load.position);
    // Entirely a function of time since release. Seeking backwards closes
    // the pawl and restores the taut line on the exact frame it was latched.
    const t = Math.min(1.5, Math.max(0, elapsed));
    const flip = T.MathUtils.smoothstep(t, 0, 0.12);
    const wind = T.MathUtils.smoothstep(t, 0.026, 0.36);
    pawl.rotation.x = flip * (1.72 + 0.28 * Math.sin(40 * (t - 0.1)) * Math.exp(-8 * t));
    spool.rotation.x = (wind * site.length) / 0.117;
    if (t > 0) {
      const kick = Math.exp(-4 * t) * Math.sin(20 * t);
      tail
        .set(0.24 * kick, -0.46 + 0.52 * kick, 0.55 - 0.31 * kick)
        .applyQuaternion(mount.quaternion)
        .add(mount.position);
      end.lerp(tail, wind);
    }
    placeLine(line, start, end, 0.13 * Math.sin(wind * Math.PI) + 0.018 * wind);
  }
  return { mount, line, draw };
}

function createView(pieces: Piece[], fastenings: Fastening[], terrain: Box[]) {
  const root = new T.Group();
  const mounts = new Map<Piece, T.Group>();
  const boughs = new Map<Piece, number[]>();
  const guides = new Map<string, ReturnType<typeof arc>>();
  const latches = new Map<string, { draw: (elapsed: number) => void }>();
  const stays: {
    anchor: T.Group;
    load: T.Group;
    start: T.Vector3;
    end: T.Vector3;
    length: number;
    line: T.Object3D;
    wrap: T.Object3D;
  }[] = [];
  function mount(p: Piece) {
    let node = mounts.get(p);
    if (!node) {
      node = new T.Group();
      node.position.fromArray(positionOf(p));
      node.quaternion.fromArray(rotationOf(p));
      root.add(node);
      mounts.set(p, node);
    }
    return node;
  }
  for (const p of pieces) {
    if (!p.sling) continue;
    const load = mount(p),
      [x, y, z] = sizeOf(p);
    const cord = fastenings.find((f) => f.a === p.id && f.b === 'ground' && f.kind === 'rope');
    if (p.sling.deadfall) {
      const lip = decorateDeck(load, p.sling.deadfall === 'chute');
      const sides = deadfallSides(p, pieces).map((side) => sideRig(root, mount(side.anchor), load, side, !!cord));
      const guide = guideLine(fallPath(p, terrain));
      guides.set(p.id, guide);
      root.add(guide);
      // An unlatched chute still has both hinges.
      latches.set(cord?.id ?? p.id, {
        draw: (t) => {
          lip.rotation.x = Math.PI * 0.68 * (cord ? T.MathUtils.smoothstep(t, 0, 0.105) : 1);
          for (const draw of sides) draw(t);
        },
      });
      continue;
    }
    if (p.kind === 'beam') {
      const log = hangingLog(x, y / 2);
      // Physics cylinders run along Y. Their detailed replacement runs along X.
      log.quaternion.fromArray(ZUP).invert();
      load.add(log);
    }
    const ends = linesFor(p, pieces);
    if (ends.length !== 2) continue;
    const guide = arc(p, ends);
    guides.set(p.id, guide);
    root.add(guide);
    if (cord) {
      const site = latchFor(p, pieces, terrain);
      if (!p.sling.rear || site.anchor) {
        const latch = retainer(site, load, p, site.anchor && mount(site.anchor));
        root.add(latch.mount, latch.line);
        latches.set(cord.id, latch);
      }
    }
    for (const [i, { anchor, local, hand, length }] of ends.entries()) {
      const start = new T.Vector3(...local),
        end = new T.Vector3(...hand);
      const line = makeLine(),
        post = mount(anchor);
      const reach = Math.hypot(start.x, start.z);
      const wrap = binding(anchor.tree ? 0.163 - (0.045 * reach) / 1.62 : sizeOf(anchor)[0] / 2);
      if (anchor.tree) {
        const direction = slope(anchor, ends[1 - i].anchor) - (anchor.yaw * Math.PI) / 180;
        const angles = boughs.get(anchor) ?? [];
        if (!angles.some((a) => Math.cos(a - direction) > 0.9999)) angles.push(direction);
        boughs.set(anchor, angles);
        wrap.rotation.y = direction;
      } else wrap.rotation.z = Math.PI / 2;
      wrap.position.copy(start);
      post.add(wrap);
      if (p.kind !== 'beam') {
        const lashing = binding(y / 2, z / 2);
        lashing.position.copy(end);
        load.add(lashing);
      }
      root.add(line);
      stays.push({ anchor: post, load, start, end, length, line, wrap });
    }
  }
  let variant = 0;
  for (const p of pieces)
    if (p.tree) {
      const [first = 0, ...rest] = boughs.get(p) ?? [];
      const tree = anchorTree(
        variant++,
        rest.map((yaw) => yaw - first),
      );
      tree.rotation.y = first;
      mount(p).add(tree);
    }
  const xf = new Float32Array(POSE),
    a = new T.Vector3(),
    b = new T.Vector3();
  let replaying = false;
  function draw(rec: Recording | null, selected: string | null, only: Set<string> | null) {
    const t = player.cursor,
      r = rec?.frames.length ? rec : null;
    const fi = r ? frameAt(r, t) : 0,
      index = r ? indexOf(r) : null;
    for (const [p, node] of mounts) {
      if (r) {
        const slot = index!.slot.get(p.id);
        node.visible = slot !== undefined && alive(r.bodies[slot], t) && pose(r, slot, t, fi, xf);
        if (!node.visible) continue;
        node.position.fromArray(xf);
        node.quaternion.fromArray(xf, 3);
      } else {
        node.visible = p.id !== live.hide;
        if (replaying) {
          node.position.fromArray(positionOf(p));
          node.quaternion.fromArray(rotationOf(p));
        }
      }
      highlight(node, selected === p.id ? 'selected' : only && !only.has(p.id) ? 'hidden' : 'normal');
    }
    replaying = !!r;
    for (const [tie, latch] of latches) {
      const when = index?.ties.get(tie)?.find((e) => e.type === 'release')?.tick;
      latch.draw(when === undefined ? 0 : (t - when) / HZ);
    }
    for (const { anchor, load, start, end, length, line, wrap } of stays) {
      // The latch opens independently. Only loss of a body ends this stay.
      line.visible = wrap.visible = anchor.visible && load.visible;
      if (!line.visible) continue;
      highlight(line, anchor.userData.state === 'selected' ? 'selected' : load.userData.state);
      a.copy(start).applyQuaternion(anchor.quaternion).add(anchor.position);
      b.copy(end).applyQuaternion(load.quaternion).add(load.position);
      placeLine(line, a, b, Math.max(0, length - a.distanceTo(b)));
    }
    for (const [id, guide] of guides) guide.visible = !rec && selected === id;
  }
  function dispose() {
    disposeSuspensionArt(root);
    for (const guide of guides.values()) {
      guide.geometry.dispose();
      guide.material.dispose();
    }
  }
  return { root, draw, dispose };
}

// The painter already previews the trunks and load. Fill the gap between
// them using the same pivots as the simulation, in one extra draw call.
function preview(mesh: T.InstancedMesh, ghosts: typeof live.ghosts, terrain: Box[]) {
  mesh.count = 0;
  for (const deck of mesh.children) deck.visible = false;
  const load = ghosts.find((g) => g.piece?.sling);
  if (!load?.piece) return;
  const pieces = ghosts.flatMap((g) => (g.piece ? [g.piece] : []));
  const transform = new T.Object3D(),
    direction = new T.Vector3();
  const span = (from: number[], to: number[], radius: number) => {
    transform.position.fromArray(from);
    direction.fromArray(to).sub(transform.position);
    transform.position.addScaledVector(direction, 0.5);
    transform.scale.set(radius, direction.length(), radius);
    transform.quaternion.setFromUnitVectors(transform.up, direction.normalize());
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count++, transform.matrix);
  };
  (mesh.material as T.MeshBasicMaterial).color.copy(load.error ? TONE.ember : TONE.verd);
  if (load.piece.sling?.deadfall) {
    previewDeck(mesh, load.piece);
    for (const [a, b] of previewCords(load.piece, pieces)) span(a.toArray(), b.toArray(), 0.036);
    mesh.instanceMatrix.needsUpdate = true;
    return;
  }
  for (const { anchor, pivot, end } of linesFor(load.piece, pieces)) {
    if (anchor.tree) span([anchor.x, pivot[1], anchor.z], pivot, 0.13);
    span(pivot, end, 0.036);
  }
  const { anchor, pivot, end, floor } = latchFor(load.piece, pieces, terrain);
  if (!anchor) span([pivot[0], floor, pivot[2]], [pivot[0], pivot[1] + 0.23, pivot[2]], 0.151);
  span(pivot, end, 0.046);
  mesh.instanceMatrix.needsUpdate = true;
}

function DeadfallGhost({
  piece,
  pieces,
  cargo,
  terrain,
  tone,
}: {
  piece: Piece;
  pieces: Piece[];
  cargo?: Piece[];
  terrain: Box[];
  tone: T.Color;
}) {
  const model = useMemo(() => {
    const details = deckDetails(piece.sling?.deadfall === 'chute');
    const cords = new T.BufferGeometry().setFromPoints(previewCords(piece, pieces).flat());
    const guide = guideLine(fallPath(piece, terrain));
    return { details, cords, guide, stone: boulderGeo() };
  }, [piece, pieces, terrain]);
  useLayoutEffect(
    () => () => {
      model.guide.material.dispose();
      model.guide.geometry.dispose();
      model.cords.dispose();
      model.stone.dispose();
      for (const g of Object.values(model.details)) g.dispose();
    },
    [model],
  );
  return (
    <group>
      <group position={positionOf(piece)} quaternion={rotationOf(piece)}>
        {Object.entries(model.details).map(([name, g]) => (
          <mesh key={name} geometry={g} raycast={() => {}}>
            <meshBasicMaterial color={tone} transparent opacity={0.65} depthWrite={false} />
          </mesh>
        ))}
        {piece.sling?.deadfall === 'chute' && (
          <mesh raycast={() => {}}>
            <boxGeometry args={sizeOf(piece)} />
            <meshBasicMaterial color={tone} transparent opacity={0.5} depthWrite={false} />
          </mesh>
        )}
      </group>
      {cargo?.map((p) => (
        <mesh key={p.id} position={positionOf(p)} geometry={model.stone} scale={sizeOf(p)[0] / 2} raycast={() => {}}>
          <meshBasicMaterial color={tone} transparent opacity={0.66} depthWrite={false} />
        </mesh>
      ))}
      <lineSegments geometry={model.cords} raycast={() => {}}>
        <lineBasicMaterial color={tone} />
      </lineSegments>
      <primitive object={model.guide} raycast={() => {}} />
    </group>
  );
}

// The inspector previews all three lines and the free arc as the length changes.
// This has no raycasting or physics and disappears on selection change.
function HangGhost({ pieces, terrain }: { pieces: Piece[]; terrain: Box[] }) {
  const { piece, invalid, post, cargo } = useHangGhost();
  const draft = useMemo(() => {
    if (!piece || piece.sling?.deadfall) return null;
    const ends = linesFor(piece, pieces);
    if (ends.length !== 2) return null;
    const guide = arc(piece, ends);
    const latch = latchFor(piece, post ? [...pieces, post] : pieces, terrain);
    const ropes = new T.BufferGeometry().setFromPoints(
      [...ends, latch].flatMap((l) => [new T.Vector3(...l.pivot), new T.Vector3(...l.end)]),
    );
    const foot = latch.pivot[1] - latch.floor;
    return { guide, ropes, latch, foot };
  }, [piece, pieces, terrain, post]);
  useLayoutEffect(
    () => () => {
      draft?.guide.geometry.dispose();
      draft?.guide.material.dispose();
      draft?.ropes.dispose();
    },
    [draft],
  );
  const tone = invalid ? TONE.ember : TONE.verd;
  if (piece?.sling?.deadfall) return <DeadfallGhost piece={piece} pieces={pieces} cargo={cargo} terrain={terrain} tone={tone} />;
  if (!draft || !piece) return null;
  const [x, y, z] = sizeOf(piece);
  const { latch, foot } = draft;
  const height = post ? sizeOf(post)[1] : foot + 0.23;
  const radius = post ? sizeOf(post)[0] / 2 : 0.151;
  return (
    <>
      {(!latch.anchor || post) && (
        <mesh position={post ? positionOf(post) : [latch.pivot[0], latch.floor + height / 2, latch.pivot[2]]} raycast={() => {}}>
          <cylinderGeometry args={[radius, radius, height, 14]} />
          <meshBasicMaterial color={tone} transparent opacity={0.5} depthWrite={false} />
        </mesh>
      )}
      <mesh position={latch.pivot} raycast={() => {}}>
        <cylinderGeometry args={[0.28, 0.28, 0.24, 12]} />
        <meshBasicMaterial color={tone} transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <mesh position={positionOf(piece)} quaternion={rotationOf(piece)} raycast={() => {}}>
        {piece.kind === 'beam' ? <cylinderGeometry args={[y / 2, y / 2, x, 16]} /> : <boxGeometry args={[x, y, z]} />}
        <meshBasicMaterial color={tone} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <lineSegments geometry={draft.ropes} raycast={() => {}}>
        <lineBasicMaterial color={tone} />
      </lineSegments>
      <primitive object={draft.guide} raycast={() => {}} />
    </>
  );
}

export function SuspensionView() {
  const { rec, phase, bp, rev, sel, isolate } = usePick('rec', 'phase', 'bp', 'rev', 'sel', 'isolate');
  const r = phase === 'build' ? null : rec;
  const { pieces, fastenings } = r?.blueprint ?? bp;
  const terrain = useMemo(() => (r?.scenario ?? useGame.getState().scenario()).terrain, [r, bp]);
  const only = useMemo(
    () => (isolate && sel && rec && phase === 'review' ? touched(rec, sel) : null),
    [isolate, sel, rec, phase],
  );
  const host = useRef<T.Group>(null!);
  const ghost = useRef<T.InstancedMesh>(null!);
  const drawn = useRef<typeof live.ghosts | null>(null);
  const view = useRef<ReturnType<typeof createView> | null>(null);
  useLayoutEffect(() => {
    const brush = ghost.current;
    return () => {
      for (const deck of brush.children) if (deck instanceof T.Mesh) deck.geometry.dispose();
      brush.clear();
      drawn.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    if (!pieces.some((p) => p.tree || p.sling)) return;
    const parent = host.current,
      scene = createView(pieces, fastenings, terrain);
    parent.add(scene.root);
    view.current = scene;
    return () => {
      parent.remove(scene.root);
      scene.dispose();
      view.current = null;
    };
  }, [pieces, fastenings, terrain, rev]);
  useFrame(() => {
    view.current?.draw(r, sel, only);
    if (drawn.current !== live.ghosts) {
      preview(ghost.current, live.ghosts, terrain);
      drawn.current = live.ghosts;
    }
    ghost.current.visible = ghost.current.count > 0 && open4work(useGame.getState());
  });
  return (
    <>
      {!r && <HangGhost pieces={pieces} terrain={terrain} />}
      <group ref={host} dispose={null} />
      <instancedMesh ref={ghost} args={[undefined, undefined, 6]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 7]} />
        <meshBasicMaterial transparent opacity={0.74} depthWrite={false} />
      </instancedMesh>
    </>
  );
}
