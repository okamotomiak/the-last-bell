import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { places, routes, ford } from './land.js';
import { ACT, actOf, orderOf, sites, slotOf, story } from '../../sim/campaign.ts';
import { dress, prepare, world, update, feast, playerModels } from './world.js';
import { capable, detailLibrary } from './detail.js';
import { atmosphere } from '../view/atmosphere.js';
import { lens } from './lens.js';
import { wardrobe, fieldWeather } from './weather.js';
import { living } from './living/index.js';
import { director } from './director.js';
import { filmShot } from './reel.ts';
import type { Frame } from './playback.ts';
import type { V3 } from '../../sim/model.ts';
import { frontier, valleyMist } from './frontier.ts';
import { placeRibbon, type Bounds } from './ribbon.ts';
import { presetOf, useGame } from '../store.ts';

const cameras: Record<string, [V3, V3, number?]> = {
  road: [[-24, 37, 48], [-18, 2.1, 6], 42],
  kingdom: [[0, 72, 43], [0, 2, -2], 49],
  city: [
    [10, 19, 46],
    [0, 4.2, 4],
  ],
  valley: [
    [-51, 17, 33],
    [-19, 2, 9],
  ],
  gate: [
    [-11, 8.2, 32],
    [-5, 5, 20],
  ],
  mill: [
    [-32, 7.2, 19.8],
    [-21.6, 2.2, 14],
  ],
  fields: [
    [-39, 9, 16],
    [-31, 2, 8],
  ],
  ford: [
    [-38, 8, ford(-35) + 10],
    [-35, 0.8, ford(-35)],
  ],
  cart: [
    [-35, 3, 11],
    [-31, 1.98, 8],
  ],
  abbey: [
    [-35, 5.97, 27],
    [-39, 3.57, 19],
  ],
  bell: [[0.78, 5.11, 20.109], [-0.07, 4.42, 18.13], 69],
  north: [
    [-4, 20.9, 13],
    [2.6, 8.58, -28],
  ],
  arrival: [[-13, 10.8, 36], [-1, 4.4, 16], 34],
};
const regions = [
  ['The Bellmarch', -31, 22],
  ['Kingsbell', 2, 2.6],
  ['The Greywater', -11, -4],
  ['The Thornwild', -6, -23],
  ['The Ashen Reach', 31, 9],
] as const;
const rooms = ['feast', 'wine', 'brothers', 'throne'];
// The bend of the road that each defense stands at, in story order.
const roadIndex = [0, 5, 8, 9, 10, 12, 15, 17, 18, 25, 29, 32, 35, 40, 42];
for (const [i, name] of [
  'wolf',
  'stair',
  'moor',
  'bridge',
  'ash',
  'camp',
  'gates',
  'tower',
  'hut',
  'forge',
  'keep',
  'eyrie',
  'harl',
].entries()) {
  const [x, z] = places[i + 5];
  cameras[name] = [[x + 7, 11 + (z < -20 ? 8 : 0), z + 13], [x, z < -20 ? 6 : 2, z], 43];
}

const LATER = ['edrun-keep', 'edrun-eyrie', 'edrun-harl'].map((id) => sites.indexOf(id) + 1);

function route(scene: T.Scene, sample: (x: number, z: number) => number, wins: number) {
  if (!wins) return;
  const points = routes[0].slice(0, roadIndex[Math.min(wins, roadIndex.length - 1)] + 1);
  const road = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)));
  const beads = road.getSpacedPoints(Math.ceil(road.getLength() / 1.05));
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(0.123, 7, 5),
    new T.MeshBasicMaterial({ color: 0xffdc90 }),
    beads.length,
  );
  beads.forEach(({ x, z }, i) => {
    const surface = Math.abs(z - 15) < 1.1 && Math.abs(x + 22) < 3.1 ? 2.39 : sample(x, z);
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, Math.max(0, surface) + 0.115, z));
  });
  mesh.renderOrder = 10;
  mesh.material.depthWrite = false;
  scene.add(mesh);
  return mesh;
}
type Props = {
  destination: number;
  onReady: (on: boolean) => void;
  frame: React.RefObject<Frame>;
  shot: string;
  reset: number;
  wins: number;
  advance: boolean;
};
export default function MapView({ destination, shot, reset, wins, advance, frame: clock, onReady }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null),
    cameraCommand = useRef<((shot: string) => void) | null>(null),
    desired = useRef(shot);
  const [state, setState] = useState('Making the road through Edrun…');
  const preset = useGame(presetOf), quality = preset === 'ultra' ? 'high' : preset;
  const moving = useRef(false);
  const chapter = useRef(destination);
  const changeCast = useRef<((stop: number) => void) | null>(null);
  useEffect(() => {
    chapter.current = destination;
    changeCast.current?.(destination);
  }, [destination]);
  useEffect(() => {
    moving.current = advance;
  }, [advance]);
  useEffect(() => {
    desired.current = shot;
    cameraCommand.current?.(shot);
  }, [shot, reset]);
  useEffect(() => {
    let closed = false,
      frame = 0,
      clean: (() => void) | undefined;
    const host = box.current!;
    const labels = host.parentElement!.querySelectorAll<HTMLElement>('[data-stop]');
    const dense = capable(quality, navigator);
    const library = detailLibrary(dense);
    const costumes = wardrobe(dense);
    changeCast.current = (stop) => {
      void dress(stop);
      void costumes.preload(stop);
      void library.preload(stop);
    };
    changeCast.current(chapter.current);
    async function start() {
      await Promise.all([prepare(), dress(chapter.current)]);
      if (closed) return;
      const r = new T.WebGLRenderer({ canvas: canvas.current!, antialias: true, powerPreference: 'high-performance' });
      const map = world(quality === 'low', wins, quality),
        hall = feast(quality !== 'low');
      const weather = fieldWeather(map, costumes.assets);
      Object.assign(map, { weather, bloodEnabled: () => useGame.getState().gore, refreshBlood: () => { dirty = true; } });
      const air = atmosphere(r, quality, 'all', () => { dirty = true; });
      const glass = lens(r, quality === 'low');
      const film = director(playerModels(), map, hall, library.ready);
      const life = living(r, map, quality, () => { dirty = true; });
      const trail = route(map.scene, map.hm.h, wins);
      const veil = frontier(map.hm.h, wins);
      if (quality !== 'low') valleyMist(map.hm.h, veil);
      map.scene.add(veil);
      const compact = matchMedia('(max-width: 1020px), (max-height: 565px)');
      const rose = host.querySelector<HTMLElement>('.wind-rose')!;
      const names = host.querySelectorAll<HTMLElement>('.province');
      const anchors = regions.map(([, x, z]) => new T.Vector3(x, Math.max(1, map.hm.h(x, z)), z));
      r.shadowMap.enabled = true;
      r.shadowMap.type = T.PCFShadowMap;
      r.toneMapping = T.ACESFilmicToneMapping;
      const camera = new T.PerspectiveCamera(41, 1, 0.07, 340);
      const el = r.domElement;

      const ctl = new OrbitControls(camera, el);
      ctl.minDistance = 2;
      ctl.maxDistance = 120;
      ctl.maxPolarAngle = 1.36;
      ctl.rotateSpeed = 0.5;
      ctl.screenSpacePanning = false;
      let w = 1,
        h = 1,
        last = 0,
        time = 0,
        indoor = false,
        dirty = true,
        name = '';
      const pts = places.map(([x, z]) => {
        return new T.Vector3(x, map.hm.h(x, z) + 1, z);
      });
      // A crossing from the previous chapter. The bell travels the bends
      // in the same spline as the painted road, stopping on the next site.
      const leg =
        wins > 0 && wins < story.length
          ? new T.CatmullRomCurve3(
              // The later stops stand beside the road, so the march turns off to reach its pin.
              [
                ...routes[0].slice(roadIndex[wins - 1], roadIndex[wins] + 1),
                ...(LATER.includes(slotOf(wins + 1)) ? [places[slotOf(wins + 1) - 1]] : []),
              ].map(([x, z]) => new T.Vector3(x, 0, z)),
            )
          : null;
      const act = Math.min(3, Math.floor(wins / ACT) + 1);
      const v = new T.Vector3();
      let departure = 0;
      const still = matchMedia('(prefers-reduced-motion: reduce)');
      const calmMode = () => useGame.getState().calm || still.matches;
      const low = new T.Vector3(-49, 0, -41),
        high = new T.Vector3(49, 15, 33);
      let flight: {
        start: number;
        eye: T.Vector3;
        end: T.Vector3;
        target: T.Vector3;
        focus: T.Vector3;
        from: number;
        to: number;
      } | null = null;
      const reveal = () => {
        flight = null;
      };
      ctl.addEventListener('start', reveal);
      function place() {
        if (!['road', 'kingdom'].includes(name)) return;
        rose.style.setProperty('--bearing', ctl.getAzimuthalAngle() + 'rad');
        const occupied: Bounds[] = [];
        const small = compact.matches;
        const travel =
          departure && moving.current && !calmMode()
            ? Math.min(1, Math.max(0, (performance.now() - departure) / 1530))
            : 1;
        if (travel >= 1) departure = 0;
        const visible: { label: HTMLElement; pin: Bounds }[] = [];
        labels.forEach((label, i) => {
          const marching = leg && i + 1 === slotOf(wins + 1) && travel < 1;
          if (leg && marching) {
            leg.getPointAt(travel * travel * (3 - 2 * travel), v);
            v.y = Math.max(0, map.hm.h(v.x, v.z)) + 1.05;
          } else v.copy(pts[i]);
          v.project(camera);
          const x = ((v.x + 1) * w) / 2,
            y = ((1 - v.y) * h) / 2;
          label.hidden =
            (name === 'road' &&
              actOf(i + 1) !== act &&
              // The end of the act before is where this one sets out.
              orderOf(i + 1) !== (act - 1) * ACT) ||
            v.z > 1 ||
            x < 14 ||
            x > w - 14 ||
            y < 32 ||
            y > h - 9;
          label.style.left = x + 'px';
          label.style.top = y + 'px';
          label.classList.toggle('marching', !!marching);
          if (!label.hidden) {
            const pin = { x, y: y - (small ? 20 : 24), width: small ? 19 : 24, height: small ? 22 : 27 };
            occupied.push(pin);
            if (label.dataset.pursuit === 'true')
              occupied.push({ x: x + pin.width + 6, y: pin.y + 8, width: 11, height: 13 });
            visible.push({ label, pin });
          }
        });
        const selected = (label: HTMLElement) => label.getAttribute('aria-pressed') === 'true';
        visible.sort((a, b) => Number(selected(b.label)) - Number(selected(a.label)));
        for (const { label, pin } of visible) {
          const caption = placeRibbon(pin, small ? 86 : 102, w, h, occupied);
          label.toggleAttribute('data-crowded', !caption);
          if (caption) {
            label.style.setProperty('--dx', caption.x - pin.x + 'px');
            label.style.setProperty('--dy', caption.y - pin.y + 'px');
            if (selected(label) || (label.dataset.locked === 'false' && label.dataset.held === 'false'))
              occupied.push(caption);
          }
        }
        names.forEach((label, i) => {
          v.copy(anchors[i]).project(camera);
          const x = ((v.x + 1) * w) / 2,
            y = ((1 - v.y) * h) / 2;
          const radius = label.textContent!.length * (h < 420 || w <= 800 ? 4.8 : 7) + (w <= 800 ? 0 : 24);
          label.hidden =
            v.z > 1 ||
            x < radius ||
            x > w - radius ||
            y < 25 ||
            y > h - 60 ||
            camera.position.y < 22 ||
            occupied.some((pt) => Math.abs(x - pt.x) < radius + pt.width && Math.abs(y - pt.y) < pt.height + 15);
          if (!label.hidden) {
            label.style.left = x + 'px';
            label.style.top = y + 'px';
            occupied.push({ x, y, width: radius, height: 17 });
          }
        });
      }
      function view(key: string, immediate = false) {
        if (key === 'road' && name !== 'road' && moving.current && leg && !calmMode())
          departure = performance.now() + 600;
        if (key !== 'road') departure = 0;
        const journey =
          !clock.current.cue &&
          !immediate &&
          name !== '' &&
          name !== key &&
          !indoor &&
          !rooms.includes(key) &&
          !calmMode();
        const eye0 = camera.position.clone(),
          focus0 = ctl.target.clone(),
          from = camera.fov;
        flight = null;
        name = key;
        const roadCam: [V3, V3, number?] =
          act === 1 ? cameras.road : act === 2 ? [[-6, 51, 6], [-6, 4, -22], 47] : [[20, 40, 53], [20, 2, 9], 46];
        const [eye, focus, fov = 41] = key === 'road' ? roadCam : (cameras[key] ?? cameras.road);
        camera.near = 0.07;
        indoor = rooms.includes(key);
        const atlas = key === 'kingdom' || key === 'road';
        if (trail) trail.visible = atlas;
        veil.visible = atlas;
        const aspect = w / h;
        ctl.enabled = !indoor && !clock.current.cue;
        ctl.enablePan = !indoor;
        ctl.maxDistance = atlas ? 235 : 103;
        camera.position.set(...eye);
        ctl.target.set(...focus);
        const scalar = atlas ? Math.min(2.3, Math.max(1, (key === 'road' ? 1.53 : 1.47) / aspect)) : 1;
        camera.position.sub(ctl.target).multiplyScalar(scalar).add(ctl.target);
        camera.fov =
          (2 *
            Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, (atlas ? 1.45 : 1.08) / (aspect * scalar))) *
            180) /
          Math.PI;
        camera.fov = Math.min(86, camera.fov);
        camera.updateProjectionMatrix();
        // The close still lifes use a shorter lens than the outdoor orbit.
        ctl.minDistance = indoor ? 0.25 : 2;
        ctl.maxPolarAngle = indoor ? Math.PI : 1.36;
        ctl.update();
        dirty = true;
        if (journey) {
          flight = {
            start: performance.now(),
            eye: eye0,
            end: camera.position.clone(),
            target: focus0,
            focus: ctl.target.clone(),
            from,
            to: camera.fov,
          };
          camera.position.copy(eye0);
          ctl.target.copy(focus0);
        }
      }
      const resize = () => {
        w = Math.max(1, host.clientWidth);
        h = Math.max(1, host.clientHeight);
        r.setPixelRatio(Math.min(devicePixelRatio, quality === 'low' ? 1 : 1.65));
        const traveling = flight;
        r.setSize(w, h, false);
        camera.aspect = w / h;
        view(desired.current, true);
        if (traveling) flight = traveling;
      };
      const ob = new ResizeObserver(resize);
      ob.observe(host);
      resize();
      ctl.addEventListener('change', () => {
        dirty = true;
      });
      // Selection can change without a render when reduced motion is on.
      const selection = new MutationObserver(() => {
        dirty = true;
      });
      labels.forEach((label) => selection.observe(label, { attributes: true, attributeFilter: ['aria-pressed'] }));
      cameraCommand.current = view;
      const liveCloth = new URLSearchParams(window.location.search).get("liveCloth") === "1";
      let previous: Frame | undefined, observed: Frame | undefined;
      const render = (now: number) => {
        if (closed) return;
        const calm = calmMode();
        if (flight) {
          const f = flight,
            k = calm ? 1 : Math.min(1, Math.max(0, (now - f.start) / 980)),
            a = k * k * (3 - 2 * k);
          camera.position.lerpVectors(f.eye, f.end, a);
          camera.position.y += Math.sin(Math.PI * a) * Math.min(7, f.eye.distanceTo(f.end) * 0.19);
          ctl.target.lerpVectors(f.target, f.focus, a);
          camera.fov = f.from + (f.to - f.from) * a;
          camera.updateProjectionMatrix();
          dirty = true;
          if (k === 1) flight = null;
        }
        const f = clock.current;
        const cut = f.cue;
        // Give the preloaded clip one animation tick to take over before
        // compiling and drawing a live set behind its first frame.
        const enteringFilm = observed !== f && filmShot(cut) && !liveCloth;
        observed = f;
        if (
          !enteringFilm &&
          !f.screening &&
          !document.hidden &&
          (dirty || f !== previous || (!calm && !f.paused && now - last >= (cut ? 27 : 45)))
        ) {
          if (previous !== f && cut && !calm && ['1b0-0', '1b2-0', '1b5-0', '1b7-0', '3e1-0'].includes(cut.id)) {
            el.animate([{ opacity: 0 }, { opacity: 1 }], {
              duration: cut.id === '1b0-0' ? 710 : 370,
              easing: 'ease-out',
            });
          }
          previous = f;
          if (cut && !calm && !f.paused) air.observe((now - last) / 1000, true);
          if (!calm && !f.paused) time += Math.min(0.12, (now - last) / 1000);
          last = now;
          const take = cut ? film.film(camera, f, calm, time) : null;
          if (take) {
            if (take.scene === hall.scene) hall.animate(time);
            else update(map, time, camera);
          } else if (cut) {
            const [at, focus, fov = 41] = cameras[cut.id === '1b5-0' ? 'arrival' : cut.shot] ?? cameras.city;
            const u = calm ? 0.5 : T.MathUtils.smoothstep(f.progress, 0, cut.id === '1b0-0' ? 0.51 : 1);
            camera.position.set(...at);
            camera.position.x += (u - 0.5) * (cut.id === '1b0-0' ? 6 : 1.2);
            v.set(...focus);
            camera.position.lerp(v, u * (cut.id === '1b0-0' ? 0.36 : 0.135));
            camera.lookAt(v);
            camera.fov = fov * (camera.aspect < 1 ? 1.28 : 1);
            camera.near = 0.07;
            camera.updateProjectionMatrix();
            update(map, time, camera);
          } else {
            film.clear();
            const p = camera.position;
            v.copy(ctl.target).clamp(low, high).sub(ctl.target);
            ctl.target.add(v);
            p.add(v);
            p.y = Math.max(p.y, map.hm.h(p.x, p.z) + 0.78, 0.8);
            ctl.update();
            veil.material.uniforms.seconds.value = time;
            // Let the overhead detail recede with the camera on a dive.
            update(map, time, camera, veil.visible || !!flight);
            veil.material.uniforms.opacity.value = map.atlas.value;
          }
          r.toneMappingExposure = cut?.id === '1b0-0' && !glass ? 0.57 : take?.scene === hall.scene ? 1.03 : 1.18;
          const active = take?.scene ?? map.scene;
          const outside = active === map.scene ? map : take?.sky;
          life.draw(f, take, active, camera, time, calm, (storm: boolean, insert?: number) => air.draw(active, camera, storm ? null : outside, time, {
            cut: !!cut, shot: cut?.id === '5b0-1' ? 'forest' : cut?.shot ?? 'map', calm, glass: cut ? glass : null,
            focus: insert ?? take?.distance ?? camera.position.distanceTo(v),
            dusk: cut?.id === '1b0-0' ? (take ? 0.65 : 0.94) : 0,
          }));
          place();
          dirty = false;
        }
        frame = requestAnimationFrame(render);
      };
      clean = () => {
        selection.disconnect();
        ob.disconnect();
        ctl.dispose();
        trail?.geometry.dispose();
        trail?.material.dispose();
        air.dispose();
        glass?.dispose();
        life.dispose();
        film.dispose();
        weather.dispose();
        map.dispose();
        hall.dispose();
        r.dispose();
        r.forceContextLoss();
      };
      render(performance.now());
      host.dataset.ready = 'true';
      setState('');
      onReady(true);
    }
    void start().catch((e) => {
      if (!closed) {
        onReady(true);
        console.warn('Campaign landscape unavailable', e);
        setState('The landscape could not load. Choose a stop from the list to keep playing.');
      }
    });
    return () => {
      onReady(false);
      closed = true;
      cancelAnimationFrame(frame);
      cameraCommand.current = null;
      changeCast.current = null;
      clean?.();
      costumes.dispose();
      library.dispose();
    };
  }, [quality, wins, clock, onReady]);
  return (
    <div className="edrun-map" ref={box} aria-label="3D landscape of Edrun">
      <canvas ref={canvas} />
      <div className="province-names" aria-hidden>
        {regions.map(([name]) => (
          <span key={name} className="province">
            {name}
          </span>
        ))}
        <div className="wind-rose">
          <i>N</i>
        </div>
      </div>
      {state && <p role="status">{state}</p>}
    </div>
  );
}
