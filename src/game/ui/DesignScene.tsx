'use client';
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import * as T from 'three';
import { trail, type Site, type Yard } from '../designYard.ts';
import type { Blueprint, Piece, Scenario, V3 } from '../../sim/model.ts';
import { pieceQ, wirePoints } from '../../sim/model.ts';
import { HZ } from '../../sim/tune.ts';
import { bench } from '../designer.ts';
import { anchorShift, alive, frameAt, indexOf, POSE, pose, ropeRelease, ropeVersions, type Recording } from '../recording.ts';
import type { ResetBill } from '../../sim/trapRestoration.ts';
import { Painter, pieceThing, stillThings, makeTies } from '../view/painter.ts';
import { cableRoute, drawCable } from '../view/cableArt.ts';
import { chainOf, linkShape } from '../view/chainArt.ts';
import { drawLine, strands } from '../view/ropeBreak.ts';
import { anchorTree, disposeSuspensionArt } from '../view/suspensionArt.ts';
import { letGo, onLoan } from '../view/letGo.ts';
import { Particles } from '../view/particles.ts';
import { calm } from '../view/live.ts';
import { useGame } from '../store.ts';
import type { Stress } from '../../sim/stress.ts';
import { loadLayer } from '../view/heat.ts';
import { heatColor, type StressMode } from '../stressRead.ts';
import type { Space } from './designerSpace.ts';

export function linesAt(bp: Blueprint, rec: Recording | null, tick: number, sc: Scenario = bench, yard?: Yard) {
  // With the yard shown its own ground carries the stakes, ledges and all.
  const land = yard ?? { sc, centre: { x: 0, z: 0 }, floor: 0 }, { centre: c, floor } = land;
  const pieces = new Map(bp.pieces.map((p) => [p.id, p]));
  const routes = rec
    ? ropeVersions(rec.blueprint, rec.cableEdits).filter((q) => q.from <= tick && q.until > tick)
    : bp.fastenings.map((f) => ({ f, from: -Infinity }));
  const frame = rec ? frameAt(rec, tick) : 0,
    idx = rec ? indexOf(rec) : undefined;
  const xf = new Float32Array(POSE),
    rot = new T.Quaternion(),
    pt = new T.Vector3();
  return routes.flatMap(({ f, from }) => {
    const first = pieces.get(f.a);
    if (!first || !f.cable) return [];
    const release = ropeRelease(idx?.ties.get(f.id), from, tick);
    const route = cableRoute(f, first, pieces);
    if (!route) return [];
    const ends = route.path;
    if (rec && !release)
      for (const end of ends) {
        const local = end.local.toArray(), host = idx!.holder(end.piece.id, tick, local);
        if (!host || !alive(rec.bodies[host.slot], tick) || !pose(rec, host.slot, tick, frame, xf)) return [];
        local[host.ax] -= host.mid;
        const offset=anchorShift(rec,host.slot,tick,frame,local);
        end.pos.fromArray(local);
        if(offset)end.pos.add(pt.fromArray(offset));
        end.pos.applyQuaternion(rot.fromArray(xf, 3)).add(pt.fromArray(xf));
      }
    const points = ends.map((a) => a.pos.toArray() as V3);
    const wire = f.rig?.wire
      ? wirePoints({ ...first, x: first.x + c.x, z: first.z + c.z }, land.sc as Scenario, f.rig).map(([x, y, z]): V3 => [x - c.x, y - floor, z - c.z]) as [V3, V3]
      : undefined;
    const segments: [V3, V3][] = [];
    if (!release) drawCable(
      route,
      (a, b, width) => {
        if (width === 0.054) segments.push([a.toArray(), b.toArray()]);
      },
      '',
    );
    return [{ f, points, trail: wire && !release ? trail(land, points[0], wire[0]) : [], wire: release ? undefined : wire, route, segments, release }];
  });
}
export type Routes = ReturnType<typeof linesAt>;
export interface Film {
  rec: Recording;
  /** set when it runs inside the yard. Everything in rec is then in the yard's own coordinates. */
  site?: Site;
  tick: number;
  end: number;
  /** a line was cut or a mechanism worked by hand */
  helped?: boolean;
  /** what it would cost by now to set the trap up again */
  reset?: ResetBill;
  tension: Record<string, number>;
}
type Props = {
  background?: Scenario;
  space: Space;
  bp: Blueprint;
  ghosts?: Piece[];
  invalid?: boolean;
  selected?: string;
  routes: Routes;
  film?: Film;
  moving?: boolean;
  heat?: StressMode;
  trial?: Stress;
  snapshot?: HTMLCanvasElement;
};

function sceneFor(canvas: HTMLCanvasElement, capacity: number, background?: Scenario, site?: Site, invalidate?: () => void) {
  const r = onLoan(new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }));
  r.setPixelRatio(background ? 1 : Math.min(devicePixelRatio, 1.6));
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.14;
  r.shadowMap.enabled = !background;
  r.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    painter = new Painter(),
    fx = new Particles();
  const haze = (fx.mesh.material as T.ShaderMaterial).uniforms;
  haze.fogNear.value = 1e4;
  haze.fogFar.value = 1e5;
  painter.people.gore = false;
  const light = new T.DirectionalLight('#ffe8be', 2.45);
  const [ax, ay, az] = site?.at ?? [0, 0, 0];
  light.position.set(ax - 6, ay + 12, az + 6);
  light.target.position.set(ax, ay, az);
  light.target.updateMatrixWorld();
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.4, far: 50 });
  light.shadow.normalBias = 0.024;
  light.shadow.bias = -0.00035;
  const floor = new T.Mesh(new T.PlaneGeometry(20, 14), new T.ShadowMaterial({ opacity: 0.42 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ax, -0.01, az);
  // The shadow it catches lies over the water, which must still show.
  if (site) { floor.scale.setScalar(2); floor.material.depthWrite = false; }
  floor.receiveShadow = true;
  const cord = new T.InstancedMesh(new T.CylinderGeometry(0.5, 0.5, 1, 9), new T.MeshStandardMaterial({ roughness: 0.76 }), capacity);
  const twist = new T.InstancedBufferAttribute(new Float32Array(cord.instanceMatrix.count), 1);
  cord.geometry.setAttribute('twist',twist);
  cord.material.onBeforeCompile = strands;
  const chains = new T.InstancedMesh(linkShape, new T.MeshStandardMaterial({roughness:.42,metalness:.35}), capacity);
  chains.frustumCulled = false;
  scene.add(chains);
  cord.frustumCulled = false;
  scene.add(floor, cord, new T.HemisphereLight('#f2f6ff', '#b99d81', 1.65), light, painter.group, fx.mesh, fx.arrows.mesh);
  // In the planning layer show the exact solid bounds of raised ground.
  // During a test in the yard it is see-through, so a cliff in front never hides the trap.
  const ground = background ?? site?.sc;
  const land = ground && new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(site ? { transparent: true, opacity: 0.62, depthWrite: false } : {}),
    ground.terrain.length + (ground.moats?.length ?? 0));
  if (land && ground) {
    land.count = 0;
    const box = (at:V3, size:V3, tint:string) => {
      land.setMatrixAt(land.count,new T.Matrix4().makeScale(...size).setPosition(...at));
      land.setColorAt(land.count++,new T.Color(tint));
    };
    for (const t of ground.terrain) box(t.c,[t.h[0]*2,t.h[1]*2,t.h[2]*2],t.as?'#aaa593':'#858862');
    for (const m of ground.moats ?? []) box([(m.x0+m.x1)/2,-.06,(m.z0+m.z1)/2],[m.x1-m.x0,.1,m.z1-m.z0],'#3186ab');
    scene.add(land);
    if (background) floor.visible=false;
  }
  let active = true,
    redraw = () => {};
  painter.workshop(() => active, () => (invalidate ?? redraw)());
  const Y = new T.Vector3(0, 1, 0),
    delta = new T.Vector3(),
    mid = new T.Vector3(),
    scale = new T.Vector3(),
    q = new T.Quaternion();
  const matrix = new T.Matrix4(),
    color = new T.Color();
  const draw = (a: T.Vector3, b: T.Vector3, d: number, c: string) => {
    const length = delta.subVectors(b, a).length();
    if (length < 0.0001 || cord.count >= cord.instanceMatrix.count) return;
    matrix.compose(mid.lerpVectors(a, b, 0.5), q.setFromUnitVectors(Y, delta.normalize()), scale.set(d, length, d));
    twist.setX(cord.count, +(d === 0.054 && c !== '#afbcca'));
    cord.setMatrixAt(cord.count, matrix);
    cord.setColorAt(cord.count++, color.set(c));
  };
  const span = (a: V3, b: V3, d: number, c: string) => draw(new T.Vector3(...a), new T.Vector3(...b), d, c);
  // Tree anchors use the dedicated yard art pass, outside the regular
  // piece painter. Keep each mesh alive while editing, testing and seeking.
  const trees = new Map<string, T.Group>();
  const treePose = new Float32Array(POSE);
  function drawTrees(bp: Blueprint, rec: Recording | null, tick: number, hide?: string) {
    const present = new Set<string>();
    let variant = 0;
    for (const p of bp.pieces) {
      if (!p.tree) continue;
      present.add(p.id);
      let tree = trees.get(p.id);
      if (!tree) {
        tree = anchorTree(variant, [], () => {
          if (active) redraw();
        });
        trees.set(p.id, tree);
        scene.add(tree);
      }
      variant++;
      if (rec) {
        const slot = indexOf(rec).slot.get(p.id);
        tree.visible = slot !== undefined && alive(rec.bodies[slot], tick) && pose(rec, slot, tick, frameAt(rec, tick), treePose);
        if (tree.visible) {
          tree.position.fromArray(treePose);
          tree.quaternion.fromArray(treePose, 3);
        }
      } else {
        tree.visible = p.id !== hide;
        tree.position.set(p.x, p.y, p.z);
        tree.quaternion.fromArray(pieceQ(p));
      }
    }
    for (const [id, tree] of trees)
      if (!present.has(id)) {
        scene.remove(tree);
        disposeSuspensionArt(tree);
        trees.delete(id);
      }
  }
  let colorLayer: ReturnType<typeof loadLayer> | undefined, source: Blueprint | undefined;
  let width = 0,
    height = 0;
  return {
    draw({ space, bp, ghosts = [], invalid, selected, film, routes, moving, heat, trial, snapshot }: Props, ties: ReturnType<typeof makeTies>) {
      redraw = () => {
        const { camera, w, h } = space;
        if (width !== w || height !== h) {
          r.setSize(w, h, false);
          width = w;
          height = h;
        }
        const tick = film?.tick ?? 0;
        const rec = film?.rec?.frames.length ? film.rec : null;
        drawTrees(bp, rec, tick, moving ? ghosts[0]?.id : undefined);
        const still = rec ? [] : background ? stillThings(bp, background) : bp.pieces.filter((p) => !moving || p.id !== ghosts[0]?.id).map((p) => pieceThing(p));
        // Joins sit on their parts, so the painter needs each part's pose.
        painter.reduced = fx.reduced = useGame.getState().reducedFX || calm();
        painter.setStill(still);
        painter.paint({
          time: tick / HZ,
          dt: 1 / 60,
          tick,
          rec,
          still,
          ghosts: ghosts.map(p => pieceThing(p, invalid ? 2 : 1)),
          blueprint: bp,
          ties,
          sel: null,
          target: null,
          overlay: false,
          only: null,
          wind: rec?.scenario.weather ? Math.atan2(-rec.scenario.weather.wind[1], rec.scenario.weather.wind[0]) : 0,
          hide: null,
          lens: null,
        });
        fx.begin(); fx.eye.copy(camera.position);
        if (rec) fx.play(rec, tick, 0, painter.mounts.cables.contacts);
        const wind = rec?.scenario.weather?.wind;
        fx.fires(painter.flames, painter.nFlames, tick / HZ, (wind?.[0] ?? 0) / 9, (wind?.[1] ?? 0) / 9);
        fx.end();
        if (heat && source !== bp) {
          if (colorLayer) {
            scene.remove(colorLayer.group);
            colorLayer.dispose();
          }
          colorLayer = loadLayer(bp, bench);
          scene.add(colorLayer.group);
          source = bp;
        }
        if (colorLayer) colorLayer.group.visible = !!heat;
        const loads = heat ? colorLayer?.draw(rec, tick, heat, trial) : undefined;
        chains.count = cord.count = 0;
        for (const { route, wire, trail, f, points, release } of routes) {
          drawLine(
            route, rec, tick, release,
            f.cable?.material === 'chain' ? chainOf(chains,draw) : draw,
            loads && !release
              ? heatColor(loads.tie(f.id))
              : !release && selected === f.id
                ? '#ffd777'
                : f.cable?.material === 'chain'
                  ? '#afbcca'
                  : '#dfb377',
          );
          if (!wire) continue;
          const [a, b] = wire;
          [points[0], ...trail].forEach((p, i, all) => i && span(all[i - 1], p, 0.034, '#e59752'));
          span(a, b, 0.045, '#fd7145');
          for (const [x, y, z] of wire) span([x, y - 0.24, z], [x, y + 0.17, z], 0.084, '#ce8b52');
        }
        if (chains.count) {
          chains.instanceMatrix.needsUpdate = true;
          if (chains.instanceColor) chains.instanceColor.needsUpdate = true;
        }
        cord.instanceMatrix.needsUpdate = true;
        twist.needsUpdate = true;
        if (cord.instanceColor) cord.instanceColor.needsUpdate = true;
        r.render(scene, camera);
        if (snapshot) {
          const ctx = snapshot.getContext('2d')!;
          ctx.clearRect(0, 0, snapshot.width, snapshot.height);
          ctx.drawImage(canvas, 0, 0, snapshot.width, snapshot.height);
        }
      };
      redraw();
    },
    dispose() {
      active = false;
      for (const tree of trees.values()) disposeSuspensionArt(tree);
      trees.clear();
      colorLayer?.dispose();
      painter.dispose();
      fx.dispose();
      if (land) { land.dispose(); land.geometry.dispose(); land.material.dispose(); }
      floor.geometry.dispose();
      floor.material.dispose();
      light.shadow.dispose();
      chains.dispose();
      chains.material.dispose();
      cord.dispose();
      cord.geometry.dispose();
      cord.material.dispose();
      letGo(r);
    },
  };
}

// A shelf shares one offscreen context. Copy the frame before WebGL clears it.
export function planCamera(invalidate: () => void) {
  const canvas = document.createElement('canvas');
  const scene = sceneFor(canvas, 12288, undefined, undefined, invalidate);
  return {
    draw(target: HTMLCanvasElement, bp: Blueprint, space: Space, routes: Routes) {
      scene.draw({ bp, space, routes, snapshot: target }, makeTies(bp, []));
    },
    dispose: scene.dispose,
  };
}

export function DesignScene(props: Props) {
  const el = useRef<HTMLCanvasElement>(null);
  const art = useRef<ReturnType<typeof sceneFor> | null>(null);
  const ties = useMemo(() => makeTies(props.bp, (props.background ?? props.film?.site?.sc)?.terrain ?? []), [props.bp, props.background, props.film?.site]);
  // Keep the normal allocation for small builds. Grow in buckets for large
  // assemblies so the renderer doesn't silently cut off the end of a line.
  const spans = props.routes.reduce((n, r) => n + r.route.path.length - 1, 0);
  const capacity = 12288 * 2 ** Math.ceil(Math.log2(Math.max(1, spans * 80 / 12288)));
  useLayoutEffect(() => {
    const scene = sceneFor(el.current!, capacity, props.background, props.film?.site);
    art.current = scene;
    return () => {
      art.current = null;
      scene.dispose();
    };
  }, [capacity, props.background, props.film?.site]);
  useLayoutEffect(() => art.current?.draw(props, ties), [props, ties]);
  return <canvas ref={el} className={props.background ? 'yard-layer' : undefined}
    aria-label={props.background ? 'Existing yard' : '3D working model'} />;
}

// Cache the static pass across cursor moves. Independent IDs, depth and
// picking keep the draft accessible even behind an existing wall.
export const YardLayer = memo(function YardLayer({yard,space}:{yard:Yard;space:Space}) {
  const {bp,sc,centre,floor}=yard;
  const routes=useMemo(()=>linesAt(bp,null,0,sc),[bp,sc]);
  const camera=space.camera.clone();
  camera.position.add(new T.Vector3(centre.x,floor,centre.z));
  camera.updateMatrixWorld();
  const {x0,x1,z0,z1}=sc.build;
  const boundary=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]].map(([x,z])=>{
    const pt=space.screen([x-centre.x,-floor,z-centre.z]);
    return pt.x+','+pt.y;
  }).join(' ');
  return <>
    <DesignScene background={sc} bp={bp} space={{...space,camera}} routes={routes}/>
    <svg className="design-overlay" aria-hidden="true"><polygon points={boundary}
      fill="#d8c480" fillOpacity=".045" stroke="#eed293" strokeDasharray="8 5" strokeWidth="1.6"/></svg>
  </>;
});
