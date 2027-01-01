// A small family of instanced workshop models. The moving leaf is stamped
// at its recorded body pose. Fixed guides are stamped at the authored pose.
import * as T from 'three';
import { Kit, COL as C, cordGeo } from './shapes.ts';
import { Batch, pen } from './batch.ts';
import { joint, span } from './engines.ts';
import { fxCloth } from './material.ts';
import { HZ, type BodyMeta } from '../../sim/tune.ts';
import type { Recording } from '../recording.ts';
import type { V3 } from '../../sim/model.ts';
import {bayAt,firstRun,railPoint,railDeck,railSizes} from '../../sim/rail.ts';
import { boltAngle, cordId, cordEnd, cordStart, journey, flatbed } from '../../sim/fittings.ts';
import type { PaintState } from './painter.ts';
import type { Index } from '../recording.ts';

const PI = Math.PI,
  H = PI / 2,
  sides = [-1, 1];
const timber = { s: 'wood', c: C.sawnB } as const,
  iron = { s: 'iron', c: C.iron } as const,
  brass = { s: 'bronze', c: C.bronze } as const;
function batch(draw: (k: Kit) => void, cloth = false) {
  const k = new Kit();
  draw(k);
  return new Batch(k.done(), { cap: 8, ...(cloth && { mat: fxCloth }) });
}
export const hardware = () => ({
  smokePot: batch(k => {
    const clay = { s: 'hide', c: '#ba5b36' } as const;
    k.pole(.23,.145,.28,16,{...clay,at:[0,-.14,0]});
    k.pole(.115,.23,.17,16,{...clay,at:[0,.085,0]});
    k.pole(.108,.108,.09,16,{...clay,at:[0,.205,0]});
    k.pole(.132,.132,.035,16,{...brass,at:[0,.23,0]});
    k.pole(.085,.095,.04,12,{...timber,at:[0,.26,0]});
    for(const y of [-.06,-.025]) k.pole(.234+y*.3,.229+y*.3,.016,16,{...iron,at:[0,y,0]});
  }),
  brazier: batch(k => {
    for(let i=0;i<4;i++) {
      const a = i*H;
      k.pole(.026,.041,.63,8,{...iron,at:[.217*Math.cos(a),-.115,.217*Math.sin(a)]});
    }
    k.pole(.33,.19,.24,16,{...iron,at:[0,.265,0]});
    k.pole(.34,.34,.044,16,{...brass,at:[0,.37,0]});
    k.pole(.30,.30,.024,16,{...iron,at:[0,.392,0]});
    for(let i=0;i<9;i++) k.box(.112,.045,.082,{...timber,c:C.bark,at:[.205*Math.cos(i*.7),.403,.205*Math.sin(i*.7)],r:[0,-i*.7,0]});
  }),
  panel: batch((k) => {
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) / 8;
      k.box(0.124, 0.996, 0.76, { ...timber, c: [C.sawnB, C.bark, C.sawn, C.sawnB][i % 4], at: [x, 0, 0] }, 0.009);
      for (const y of [-0.35, 0.35])
        for (const sign of sides) k.box(0.02, 0.02, 0.08, { ...brass, at: [x, y, 0.487 * sign] }, 0.004);
    }
    for (const y of [-0.35, 0.35]) k.box(1, 0.076, 0.95, { ...iron, at: [0, y, 0] }, 0.008);
    for (const sign of sides)
      k.timber([-0.43 * sign, -0.314, 0.405 * sign], [0.43 * sign, 0.314, 0.405 * sign], 0.069, { c: C.dark });
    k.box(0.075, 0.95, 0.89, iron, 0.005);
  }),
  plateArmor: batch((k) => {
    for (const j of sides)
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) / 6;
        k.box(0.166, 0.87, 0.09, { s: 'iron', c: i % 2 ? '#6b7374' : '#565e63', at: [x, 0, j * 0.505] }, 0.01);
        for (const y of [-0.38, 0.38]) k.box(0.025, 0.03, 0.05, { ...brass, at: [x, y, j * 0.56] }, 0.006);
      }
  }),
  forge: batch((k) => k.box(1, 1, 1, { s: 'iron', tint: true }, 0.047)),
  line: new Batch(cordGeo(), { cap: 100, cast: false }),
  // The open and shield chassis share a plank bed and wheel hubs.
  cartBase: batch((k) => k.box(1, 1, 1, timber)),
  cartFrame: batch((k) => k.box(1, 1, 1, timber)),
  cartBed: batch((k) => k.box(1, 1, 1, timber)),
  cartWheel: batch((k) => k.box(1, 1, 1, iron)),
  cartCaster: batch((k) => k.box(1, 1, 1, iron)),
  wheel: batch((k) => {
    k.wheel(0.265, 0.116);
    k.pole(0.086, 0.086, 0.194, 12, { ...brass, r: [0, 0, H] });
  }),
  plate: batch((k) => {
    for (let i = 0; i < 5; i++)
      k.box(0.986, 0.83, 0.195, { ...timber, c: i % 2 ? C.sawnB : C.sawn, at: [0, 0.085, (i - 2) * 0.2], ax: 0 }, 0.014);
    for (const a of sides) {
      k.box(0.057, 1, 1, { ...iron, at: [a * 0.388, 0, 0] }, 0.013);
      for (const b of sides) k.box(0.041, 0.23, 0.049, { ...brass, at: [a * 0.388, 0.5, b * 0.402] }, 0.012);
      k.box(0.022, 0.14, 0.45, { ...brass, at: [a * 0.151, 0.45, 0] }, 0.006);
      k.box(0.31, 0.14, 0.03, { ...brass, at: [0, 0.45, a * 0.212] }, 0.006);
    }
  }),
  lever: batch((k) => {
    k.box(0.46, 0.11, 0.36, { ...timber, at: [0, 0.055, 0] }, 0.016);
    for (const a of sides) k.box(0.33, 0.17, 0.058, { ...iron, at: [0, 0.14, a * 0.1] }, 0.02);
    k.pole(0.054, 0.062, 0.32, 10, { ...brass, r: [H, 0, 0], at: [0, 0.18, 0] });
  }),
  handle: batch((k) => {
    k.pole(0.026, 0.044, 0.48, 10, { ...iron, at: [0, 0.227, 0] });
    k.pole(0.054, 0.059, 0.18, 10, { s: 'hide', c: C.ember, at: [0, 0.45, 0] });
    for (const h of [0.362, 0.54]) k.pole(0.059, 0.06, 0.023, 10, { ...brass, at: [0, h, 0] });
  }),
  bellTower: batch((k) => {
    k.box(0.64, 0.094, 0.43, { ...timber, at: [0, 0.047, 0] });
    for (const a of sides) {
      k.box(0.075, 1.4, 0.095, { ...timber, at: [a * 0.269, 0.736, 0] });
      k.timber([a * 0.269, 0.46, 0], [a * 0.269, 0.1, 0.18], 0.05, { c: C.dark });
      for (const y of [0.13, 1.24, 1.352]) k.box(0.094, 0.047, 0.115, { ...iron, at: [a * 0.269, y, 0] }, 0.008);
    }
    k.box(0.67, 0.094, 0.16, { ...timber, at: [0, 1.433, 0], ax: 0 });
    k.pole(0.025, 0.025, 0.29, 10, { ...brass, at: [0, 1.303, 0] });
  }),
  flag: batch((k) => {
    k.pole(0.022, 0.022, 0.8, 10, { ...brass, at: [0, 0, 0] });
    k.ball(0.05, { ...brass, at: [0, 0.41, 0] });
    k.cloth(0.72, 0.435, { at: [0, 0.14, 0], s: 'wool', c: C.ember }, 'tail', 0.7);
    k.cloth(0.69, 0.062, { at: [0, 0.14, 0.008], s: 'wool', c: C.cutWood }, 'tail', 0.7);
  }, true),
  // The iron ring that ropes are tied to when they meet in the air.
  ring: batch((k) => {
    for (const r of [[0, 0, 0], [0, H, 0], [H, 0, 0]] as V3[]) k.geo(new T.TorusGeometry(0.085, 0.024, 6, 14), { ...iron, r });
  }),
  stave: batch((k) => k.box(0.94, 0.065, 0.27, { ...timber }, 0.008)),
  cask: batch((k) => {
    for (let i = 0; i < 16; i++) {
      const a = (i * PI) / 8;
      for (const sign of sides)
        k.box(
          0.15,
          0.499,
          0.055,
          {
            s: 'wood',
            c: [C.sawnB, C.bark, C.sawn][i % 3],
            at: [Math.sin(a) * 0.352, 0.245 * sign, Math.cos(a) * 0.352],
            r: [-0.089 * sign, a, 0],
          },
          0.008,
        );
    }
    k.pole(0.373, 0.33, 0.49, 16, { ...timber, at: [0, -0.246, 0] });
    k.pole(0.33, 0.373, 0.49, 16, { ...timber, at: [0, 0.246, 0] });
    for (const y of [-0.41, -0.16, 0.16, 0.41]) {
      const r = 0.407 - Math.abs(y) * 0.095;
      k.pole(r, r, 0.067, 16, { ...iron, at: [0, y, 0] });
      for (let i = 0; i < 8; i++) k.ball(0.014, { ...brass, at: [r * Math.sin((i * PI) / 4), y, r * Math.cos((i * PI) / 4)] }, 0);
    }
    k.pole(0.309, 0.31, 0.018, 16, { ...timber, c: C.dark, at: [0, 0.49, 0] });
    k.pole(0.065, 0.078, 0.09, 10, { ...brass, at: [0, -0.23, 0.395], r: [H, 0, 0] });
  }),
  caskLid: batch((k) => {
    k.pole(.323, .323, .046, 20, timber);
    for (const z of sides) k.box(.51, .018, .048, { ...iron, at: [0, .026, z * .14] });
    k.pole(.046, .046, .027, 10, { ...brass, at: [.16, .03, 0] });
  }),
  liquid: batch((k) => {
    k.pole(0.311, 0.311, 0.014, 16, { tint: true, s: 'bronze' });
  }),
  bowFrame: batch((k) => {
    for (const x of sides)
      for (const z of sides) {
        k.timber([x * 0.358, 0.033, z * 0.302], [x * 0.118, 0.797, z * 0.08], 0.115);
        k.box(0.17, 0.102, 0.16, { ...iron, at: [x * 0.35, 0.06, z * 0.3] }, 0.018);
      }
    k.box(0.52, 0.14, 0.34, { ...timber, at: [0, 0.807, 0] });
  }),
  bowHead: batch((k) => {
    k.box(0.13, 0.115, 0.95, { ...timber, at: [0, -0.03, 0], ax: 2 });
    k.box(0.044, 0.047, 0.93, { ...iron, at: [0, 0.01, 0.01] });
    k.box(0.17, 0.131, 0.16, { ...brass, at: [0, -0.01, -0.294] });
    for (const sign of sides) {
      k.timber([0, 0, 0.33], [0.355 * sign, 0, 0.279], 0.072, { c: C.dark });
      k.timber([0.35 * sign, 0, 0.278], [0.56 * sign, 0, 0.149], 0.06, { c: C.dark });
      k.box(0.061, 0.089, 0.085, { ...brass, at: [0.56 * sign, 0, 0.149] }, 0.01);
      k.box(0.064, 0.096, 0.19, { s: 'hide', c: C.emberD, at: [sign * 0.2, -0.07, 0.045] }, 0.01);
    }
  }),
  quarrel: batch((k) => {
    k.pole(0.017, 0.017, 0.79, 8, { c: C.cutWood, s: 'wood', at: [0, 0.04, 0.083], r: [H, 0, 0] });
    k.pole(0, 0.052, 0.133, 4, { s: 'iron', c: C.ironL, at: [0, 0.04, 0.46], r: [H, 0, 0] });
    k.box(0.017, 0.087, 0.12, { s: 'wool', c: C.ember, at: [0, 0.04, -0.235] }, 0.004);
  }),
});
type Art = ReturnType<typeof hardware> & { winch: Batch; slab: Batch; bell: Batch; clapper: Batch; link: Batch };
const A = new T.Matrix4(),
  D = new T.Matrix4(),
  Hinge = new T.Matrix4(),
  M = new T.Matrix4(),
  scale = new T.Vector3(),
  O = new T.Vector3(),
  V = new T.Vector3(),
  W = new T.Vector3(),
  T0 = new T.Vector3(),
  q = new T.Quaternion(),
  one = new T.Vector3(1, 1, 1);
const cordColor = new T.Color('#e0a447'),
  ironColor = new T.Color(C.iron),
  brassColor = new T.Color(C.bronze),
  post = new T.Color(C.dark),
  red = new T.Color(C.ember),
  water = new T.Color('#75b8c8'),
  pitch = new T.Color('#352320'),
  string = new T.Color('#eee3bc');
/** Whether a cart broke apart and only its track is left standing: its pieces are lying about and nothing new stands there. */
export const trackLeft = (r: Recording, b: BodyMeta, tick: number) => b.died <= tick && r.bodies.some(c => c?.parent === b.id && c.wreckPart === 'wheel') && !r.bodies.some(c => c && c !== b && c.id === b.id && c.born >= b.died && c.born <= tick);
export function drawGear(
  B: Art,
  b: BodyMeta,
  p: T.Vector3,
  turn: T.Quaternion,
  s: PaintState,
  idx: Index | null,
  flame: (x: number, y: number, z: number, k: number, r: number, seed: number) => void,
  trackOnly = false,
) {
  const original = b.fitting!,
    g = original.gear!,
    kind = g.kind,
    [w, h, d] = b.dims;
  const cue = idx?.mechanismAt(b, s.tick),
    state = cue?.mechanism ?? original.motion,
    used = state?.used,
    age = cue ? s.tick - cue.tick : 9999;
  const at = V.copy(p)
    .sub(O.set(original.x, original.y, original.z))
    .dot(W.fromArray(journey(original))) / W.lengthSq();
  D.compose(p, turn, one);
  if (trackOnly) D.scale(scale.setScalar(0)); // the cart hangs off D, its track off A
  A.compose(O, q.setFromAxisAngle(W.set(0, 1, 0), (original.yaw * PI) / 180), one);
  function box(
    parent: T.Matrix4,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: T.Color,
    metal = false,
  ) {
    pen.tint(color);
    (metal ? B.forge : B.slab).put(joint(M, parent, x, y, z).scale(scale.set(w, h, d)));
  }
  function line(parent: T.Matrix4, a: V3, c: V3, r = 0.02, color = cordColor) {
    pen.tint(color);
    span(B.line, V.fromArray(a).applyMatrix4(parent), W.fromArray(c).applyMatrix4(parent), r);
  }
  if (original.inactive) pen.ghost = Math.max(0.55, pen.ghost);
  if (kind === 'ring') B.ring.put(D);
  else if (kind === 'smokePot') B.smokePot.put(D);
  else if (kind === 'powderKeg') B.cask.put(D.scale(scale.set(.42,.4,.42)));
  else if (kind === 'brazier') {
    if (used) pen.scorch = 1; // the coals are out
    B.brazier.put(D);
    if (!used && !original.inactive) {
      const heat = V.set(0,.428,0).applyMatrix4(D);
      flame(heat.x,heat.y,heat.z,.78,.19,pen.seed);
    }
  }
  else if (kind === 'slide' || kind === 'cart') {
    const cart = kind === 'cart',
      gap = cart ? Math.min(0.29, h * 0.23) : 0;
    if (flatbed(g)) {
      const { points, legs, stations } = railDeck(g);
      const missing=state?.brokenRails, changes=idx?.devices.get(b.id), born=b.born;
      const here=railPoint(points,at), slope=-here.slope, factor=here.factor, spin=here.distance;
      const foot = -h / 2, sx = w/1.088, sy = h/.45, sz = d/1.17;
      const detailed = B.cartBase.genuine;
      const chassis = joint(Hinge,D,0,foot,0).scale(scale.set(sx,sy,sz));
      if (detailed) {
        B.cartBase.put(chassis);
        B.cartBed.put(chassis);
      } else {
        box(D,0,h/2-.05,0,w,.1,d,post);
        for(const side of sides) box(D,side*w*.32,foot+.34,0,.11,.14,d,post);
      }
      const width = w/2+.19;
      const radius = .16505*sy;
      for(const side of sides) {
        const x = side*.3977*sx, lean = side===1 && state?.jam==='Broken wheel' ? .55 : 0;
        const axle = joint(M,D,x,foot+radius*factor,0,spin/radius,0,lean);
        if(detailed) B.cartWheel.put(axle.scale(scale.set(sx,sy,sy)));
        else B.wheel.put(axle.scale(scale.setScalar(radius/.28)));
        // On grades the level deck rides a pivoting wheel truck. The end
        // rollers move inboard so the uphill one clears the deck.
        const z = side * (g.sections ? Math.min(d*.38,.28) : slope ? Math.min(d*.38,.2/slope) : .56865*sz), r = .1087*sy;
        const contact=railPoint(points,at+z);
        const y = foot + contact.y-here.y + r*contact.factor;
        if (slope || g.sections) box(D,0,(y+foot+.41)/2,z,.068,Math.max(.05,foot+.41-y),.065,ironColor,true);
        const swivel = joint(M,D,0,y,z,spin/r);
        if(detailed) B.cartCaster.put(swivel.scale(scale.set(sx,sy,sy)));
        else B.wheel.put(swivel.scale(scale.setScalar(r/.28)));
      }
      const stop=railPoint(points,g.stop!), sizes=railSizes(g,w,d);
      for(const lane of [-1,0,1]) {
        const x = lane*sizes.offset;
        for(let i=1;i<points.length;i++) {
          const a=points[i-1], b=points[i];
          const bay=bayAt(stations,(a.x+b.x)/2);
          if (missing?.includes(bay)) {
            // Two splintered halves drop away from the cut. Time comes
            // from the first matching event, so scrubbing never restarts it.
            const hit=changes?.find(e=>e.tick>=born && e.mechanism?.brokenRails?.includes(bay));
            const t=hit ? Math.max(0,(s.tick-hit.tick)/HZ) : 2;
            const z=(a.x+b.x)/2, y=foot+(a.y+b.y)/2;
            const fall=Math.min(1,t*t*5.4/Math.max(.1,original.y+y));
            const ground=-original.y+.061;
            const bounce=.06*Math.max(0,1-t)*Math.abs(Math.sin(t*17));
            const half=(b.x-a.x)/2;
            for(const side of sides) {
              const tilt=Math.atan2(a.y-b.y,b.x-a.x)*(1-fall)+side*.55*Math.sin(fall*PI);
              const level=Math.max(ground+half*.47*Math.abs(Math.sin(tilt)),y+(ground-y)*fall+bounce*fall);
              const fragment=joint(Hinge,A,x+side*fall*(.12+lane*.04),level,
                z+side*half*.49,tilt,(side*.32+lane*.19)*fall,side*fall*.28);
              box(fragment,0,0,0,.09,.1,half*.94,post);
              box(fragment,0,.047,0,.065,.014,half*.86,ironColor,true);
            }
            continue;
          }
          const angle=Math.atan2(a.y-b.y,b.x-a.x);
          const over = lane ? sizes.outer : sizes.centre;
          const left=i===1 ? over : 0, right=i===points.length-1 ? over : 0;
          const shift=(right-left)*.5;
          const rail=joint(Hinge,A,x,foot+(a.y+b.y)*.5-shift*Math.sin(angle),(a.x+b.x)*.5+shift*Math.cos(angle),angle);
          const length=b.distance-a.distance+left+right;
          box(rail,0,-.057,0,.098,.114,length+.012,post);
          box(rail,0,-.004,0,.071,.018,length,ironColor,true);
        }
        if(lane && !missing?.includes(bayAt(stations,g.stop!))) box(A,x,foot+stop.y+.045,g.stop!+.19,.106,.15,.095,brassColor,true);
      }
      if(g.sections) {
        let seam=firstRun(g);
        for (const section of g.sections) {
          const pt=railPoint(points,seam);
          for (const side of sides)
            box(A,side*.3977*sx,foot+pt.y-.045,seam,.124,.103,.115,brassColor,true);
          seam+=section.run;
        }
      }
      if(g.armor) for (const sign of sides) {
        box(D,0,h/2-.085,sign*(d/2-.026),w,.16,.064,ironColor,true);
        for (const x of [-.4,-.2,0,.2,.4]) box(D,x*w,h/2-.085,sign*(d/2+.008),.044,.044,.018,brassColor,true);
      }
      for(const {x:z,y} of legs) {
        box(A,0,foot+y-.135,z,2*width+.2,.145,.19,post);
        for(const side of sides) box(A,side*width,foot+y-.12,z,.266,.108,.266,ironColor,true);
      }
    } else if (cart && B.cartFrame.genuine) {
      // The two side hubs and two smaller end casters are independent
      // meshes in the cart's local coordinates. Derive spin from the
      // recorded travel so stop, reverse and seek never accumulate error.
      const sx = w / 1.088,
        sy = h / 1.3743,
        sz = (d + 0.9) / 1.355;
      const bed = 0.444 * sy,
        foot = -h / 2,
        mid = bed / 2;
      const chassis = joint(Hinge, D, 0, foot, 0).scale(scale.set(sx, sy, sz));
      B.cartFrame.put(chassis);
      B.cartBed.put(chassis);
      for (const sign of sides) {
        const lean = sign === 1 && state?.jam === 'Broken wheel' ? 0.55 : 0;
        // Move the hubs with the stretched bed, but keep both wheel
        // profiles circular when the player changes the cart dimensions.
        const axle = joint(M, D, sign * 0.3977 * sx, foot + 0.16505 * sy, -0.00075 * sz, at / (0.16505 * sy), 0, lean);
        B.cartWheel.put(axle.scale(scale.set(sx, sy, sy)));
        const swivel = joint(M, D, -0.00045 * sx, foot + 0.1087 * sy, sign * 0.56865 * sz, at / (0.1087 * sy));
        B.cartCaster.put(swivel.scale(scale.set(sx, sy, sy)));
      }
      // Reuse the cart's weathered planks between the stakes at the
      // original moving cover plane. The deck remains visible on both sides.
      const depth = d * 0.62;
      B.cartBed.put(
        joint(M, D, 0, mid + 0.01 * (h - bed), (0.425 * depth) / 0.048, -H).scale(
          scale.set(w * 0.735, depth / 0.048, (h - bed) * 0.825),
        ),
      );
      for (const sign of sides) {
        box(D, sign * 0.417 * w, foot + bed, 0, 0.1 * w, 0.14, d * 0.88, ironColor, true);
        box(D, 0, mid + sign * (h - bed) * 0.35, 0, w * 0.88, 0.059, d * 0.72, ironColor, true);
      }
      if (g.armor) B.plateArmor.put(joint(M, D, 0, mid, 0).scale(scale.set(w, h - bed, d)));
      for (const lane of [-1, 0, 1]) {
        const x = lane * 0.3977 * sx,
          end = lane === 0 ? 0.56865 * sz + 0.1087 * sy : 0.166 * sy;
        box(A, x, foot - 0.008, g.travel! / 2, 0.09, 0.018, g.travel! + 2 * end + 0.22, post);
        box(A, x, foot + 0.046, g.stop! + end + 0.05, 0.126, 0.11, 0.1, brassColor, true);
      }
    } else if (cart) {
      B.panel.put(joint(M, D, 0, gap / 2, 0).scale(scale.set(w, h - gap, d)));
      if (g.armor) B.plateArmor.put(M);
      const radius = Math.min(0.28, h * 0.21),
        y = radius - h / 2,
        base = d / 2 + radius * 0.85;
      for (const sign of sides) {
        const z = base * sign;
        box(D, 0, y, z, w + 0.17, 0.092, 0.102, ironColor, true);
        for (const side of sides) {
          const bad = sign === 1 && side === 1 && state?.jam === 'Broken wheel';
          B.wheel.put(joint(M, D, side * (w / 2 + 0.064), y, z, at / radius, side < 0 ? PI : 0, bad ? 0.43 : 0, radius / 0.28));
        }
        const x = sign * (w / 2 + 0.064);
        box(D, sign * w * 0.41, y + 0.045, 0, 0.135, 0.15, base * 2 + 0.2, post);
        box(D, sign * w * 0.41, y + 0.046, z, 0.147, 0.16, 0.105, ironColor, true);
        box(A, x, -h / 2 - 0.004, g.travel! / 2, 0.096, 0.023, g.travel! + 2 * base + 0.52, post);
        box(A, x, -h / 2 + 0.085, g.stop! + base + radius, 0.154, 0.19, 0.16, brassColor, true);
      }
    } else {
      B.panel.put(joint(M, D, 0, 0, 0).scale(scale.set(w, h, d)));
      if (g.armor) B.plateArmor.put(M);
      const up = g.rail === 'up',
        sign = g.rail === 'left' ? -1 : 1,
        L = g.travel!,
        stop = g.stop!,
        top = h / 2;
      if (up) {
        for (const a of sides) {
          for (const c of sides) box(A, a * w * 0.5, L / 2, c * (d / 2 + 0.065), 0.13, h + L + 0.08, 0.118, post);
          box(A, a * w * 0.5, top + stop, 0, 0.214, 0.108, d + 0.29, state?.jam ? red : brassColor, true);
          if (g.winch) {
            const x = a * w * 0.307;
            line(A, [x, top + at, 0], [x, top + L + 0.09, 0], 0.032, ironColor);
            for (let j = 0; j < Math.min(55, (L - at) / 0.079); j++)
              B.link.put(joint(M, A, x, top + at + j * 0.079, 0, 0, (j % 2) * H));
          }
        }
        box(A, 0, top + L, 0, w + 0.32, 0.18, d + 0.25, post);
        if (g.winch) B.winch.put(joint(M, A, 0, top + L + 0.081, 0.04, at / 0.14).scale(scale.set(w / 2.55, 1, 1)));
      } else {
        for (const y of [-top + 0.052, top + 0.048]) {
          box(A, sign * L * 0.5, y, -d * 0.5 - 0.065, L + w + 0.28, 0.123, 0.114, post);
          box(A, sign * (w * 0.5 + stop), y, 0, 0.118, 0.145, d + 0.298, state?.jam ? red : brassColor, true);
        }
        for (const x of [-sign * (w * 0.5 + 0.091), sign * (w * 0.5 + L + 0.09)])
          box(A, x, 0.021, 0, 0.15, h + 0.15, d + 0.18, post);
        if (g.winch)
          B.winch.put(joint(M, A, sign * (w * 0.5 + L + 0.094), 0, 0.03, at / 0.14, 0, H).scale(scale.set(h / 2.55, 1, 1)));
      }
      if (g.latch) box(D, w * 0.31, 0.052, d * 0.5, 0.32, 0.131, 0.103, brassColor, true);
    }
  } else if (kind === 'plate') {
    B.plate.put(joint(M, D, 0, used ? -0.036 : 0, 0).scale(scale.set(w, h, d)));
  } else if (kind === 'lever' || kind === 'contact') {
    // The button faces the passing panel. Its support sits just outside
    // the guide, so it never appears suspended in the open doorway.
    if (kind === 'contact' && original.y > h * 0.55) {
      let attached = false;
      for (const host of s.blueprint.pieces) {
        if (host.gear?.kind !== 'slide' || host.gear.rail !== 'up' || !host.cut) continue;
        const yaw = (host.yaw * PI) / 180;
        const x = (original.x - host.x) * Math.cos(yaw) - (original.z - host.z) * Math.sin(yaw);
        const z = (original.x - host.x) * Math.sin(yaw) + (original.z - host.z) * Math.cos(yaw);
        if (
          Math.abs(x) > host.cut[0] * 0.5 + 0.14 ||
          Math.abs(z) > 0.22 ||
          original.y > host.y + host.cut[1] / 2 + host.gear.travel! + 0.15
        )
          continue;
        const edge = (x > 0 ? 1 : -1) * host.cut[0] * 0.5,
          side = host.cut[2] * 0.5 + 0.063;
        V.set(edge, original.y - host.y - 0.112, side)
          .applyAxisAngle(W.set(0, 1, 0), yaw)
          .add(O.set(host.x, host.y, host.z));
        W.set(x, original.y - host.y - 0.112, side)
          .applyAxisAngle(T0.set(0, 1, 0), yaw)
          .add(O);
        pen.tint(ironColor);
        span(B.line, V, W, 0.048);
        span(B.line, W, O.set(original.x, original.y - 0.112, original.z), 0.048);
        attached = true;
        break;
      }
      if (!attached) box(D, 0, -original.y / 2, 0, 0.074, original.y, 0.087, post);
    }
    const k = kind === 'lever' ? 1 : 0.57;
    B.lever.put(joint(M, D, 0, -h * 0.5, 0, 0, 0, 0, k));
    const pose = used ? Math.min(1, age / 10) : 0;
    B.handle.put(joint(M, D, 0, 0.18 * k - h * 0.5, 0, 0, 0, (pose - 0.5) * 1.37, k));
  } else if (kind === 'trip') {
    for (const side of sides) box(D, side * (w / 2 - 0.024), 0.133, 0, 0.068, 0.34, 0.079, post);
    if (!used) line(D, [-w / 2, 0.173, 0], [w / 2, 0.173, 0], 0.022, red);
  } else if (kind === 'alarm') {
    B.bellTower.put(joint(M, D, 0, -h / 2, 0));
    const pulse = used ? Math.sin(age * 0.4) * Math.exp(-age / 39) : 0;
    B.bell.put(joint(M, D, 0, 0.27, 0, 0, 0, pulse * 0.46, 0.58));
    B.clapper.put(joint(M, D, pulse * 0.089, 0.112, 0, 0, 0, -pulse * 0.29, 0.58));
    if (used) B.flag.put(joint(M, D, 0.269, 0.306 + 0.4 * Math.min(1, age / 16), 0, 0, 0.12 * Math.sin(s.tick * 0.067)));
  } else if (kind === 'bow') {
    const k = used ? Math.max(0, 1 - age / 4) : 1;
    B.bowFrame.put(joint(M, D, 0, -h / 2, 0));
    joint(Hinge, D, 0, 0.39, 0, boltAngle(g));
    B.bowHead.put(Hinge);
    const tip = B.bowHead.genuine ? 0.231 : 0.15;
    if (!used) {
      B.quarrel.put(Hinge);
      if (g.fireBolt) {
        const pos = V.set(0, 0.04, 0.45).applyMatrix4(Hinge);
        flame(pos.x, pos.y, pos.z, 0.34, 0.09, pen.seed);
        box(Hinge, 0, 0.04, 0.433, 0.063, 0.062, 0.11, red);
      }
    }
    for (const side of sides) line(Hinge, [side * 0.54, 0, tip], [0, 0.032, tip - (tip + 0.313) * k], 0.012, string);
  } else {
    const mounted = s.blueprint.pieces.some((part) => part.gear?.cords?.some((c) => !c.line && c.to === original.id));
    if (mounted) {
      for (const sign of sides) {
        box(A, sign * 0.43, -0.46, -0.08, 0.083, 0.08, 0.97, post);
        box(A, sign * 0.43, -0.31, -0.49, 0.086, 0.37, 0.092, post);
        box(A, sign * 0.43, -0.19, -0.49, 0.11, 0.136, 0.121, ironColor, true);
      }
      box(A, 0, -0.19, -0.49, 0.96, 0.081, 0.083, ironColor, true);
      const pull = state?.tipped ? (used ? 1 : Math.min(1, age / 14)) : 0;
      joint(Hinge, A, 0, -0.19, -0.49, pull * 1.47);
      for (const sign of sides) box(Hinge, sign * 0.2, 0.24, 0, 0.059, 0.48, 0.065, post);
      box(Hinge, 0, 0.48, 0, 0.55, 0.094, 0.11, brassColor, true);
    }
    B.cask.put(D);
    pen.tint(kind === 'water' ? water : pitch);
    const loaded = B.cask.genuine;
    if (g.sealed && !used) B.caskLid.put(joint(M, D, 0, .483, 0));
    else if (!used) B.liquid.put(joint(M, D, 0, loaded ? 0.433 : 0.502, 0));
    else if (loaded) {
      pen.tint(post);
      B.liquid.put(joint(M, D, 0, 0.305, 0));
    }
    for (const a of sides) box(D, 0, 0.018, a * 0.388, 0.147, 0.191, 0.03, kind === 'water' ? water : brassColor, true);
  }
  if (g.cords?.length && !used) {
    for (const c of g.cords) {
      const end = cordEnd(c, s.blueprint.pieces, s.blueprint.fastenings);
      if (!end) continue;
      const start = cordStart(original);
      pen.tint(cordColor);
      V.fromArray(start);
      W.fromArray(end);
      if (c.via) {
        T0.fromArray(c.via).add(V);
        if (T0.y > 0.055) {
          pen.tint(post);
          span(B.line, V.set(T0.x, 0, T0.z), T0, 0.025);
          V.fromArray(start);
          pen.tint(cordColor);
        }
        if (!state?.cuts?.includes(cordId(c))) span(B.line, V, T0, 0.021);
        V.copy(T0);
      }
      if (state?.cuts?.includes(cordId(c))) {
        T0.copy(V).lerp(W, 0.29);
        T0.y = 0.025;
        span(B.line, V, T0, 0.018);
      } else span(B.line, V, W, 0.021);
    }
  }
}
