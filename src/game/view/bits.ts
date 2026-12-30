// The bits of a broken gate or drawbridge, cut out of the very model that stood there, so what lies on the ground is what was hit.
import * as THREE from 'three';
import { Batch } from './batch.ts';
import { BITS, bitMiddle, type Bit, type BitKind } from '../../sim/wreckage.ts';

type Row = number[];
const PER = new Set(['iCol', 'iA', 'iB', 'iBow']);
/** A model's corners, every number of each in one row. Bits of the same model are cut one after another, so the last one is kept. */
let read: { of: THREE.BufferGeometry; count: number; rows: Row[] } | undefined;
function rowsOf(source: THREE.BufferGeometry, attrs: (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[]): Row[] {
  const { count } = attrs[0]; if (read?.of === source && read.count === count) return read.rows; const rows: Row[] = Array.from({ length: count }, () => []);
  for (const a of attrs) for (let j = 0; j < a.itemSize; j++) for (let i = 0; i < count; i++) rows[i].push(a.getComponent(i, j));
  read = { of: source, count, rows }; return rows;
}
/** Cuts one bit out of a whole model. The result lies the way its body does: length along x, middle at the origin. Cut faces are closed, and paler where the wood tore. */
export function cutBit(source: THREE.BufferGeometry, bit: Bit): THREE.BufferGeometry {
  const names = Object.keys(source.attributes).filter(k => !PER.has(k)), attrs = names.map(k => source.getAttribute(k)), offs: number[] = []; let width = 0; for (const a of attrs) { offs.push(width); width += a.itemSize; }
  const o = (k: string) => offs[names.indexOf(k)] ?? -1, oP = o('position'), oN = o('normal'), oC = o('aCol'), corners = rowsOf(source, attrs), { index } = source;
  const long = bit.upright ? 1 : 0, across = bit.upright ? 0 : 2, planes = [[across, bit.lo[across], 1], [across, bit.hi[across], -1], [long, bit.lo[long], 1], [long, bit.hi[long], -1]] as const;
  let tris: Row[][] = []; const n = index?.count ?? attrs[0].count; for (let i = 0; i < n; i += 3) tris.push(index ? [corners[index.getX(i)], corners[index.getX(i + 1)], corners[index.getX(i + 2)]] : [corners[i], corners[i + 1], corners[i + 2]]);
  for (const [axis, at, side] of planes) {
    const next: Row[][] = [], edge: [Row, Row][] = [], far = (v: Row) => (v[oP + axis] - at) * side;
    for (const t of tris) {
      const inside = +(far(t[0]) >= 0) + +(far(t[1]) >= 0) + +(far(t[2]) >= 0); if (!inside) continue; if (inside === 3) { next.push(t); continue; } // most of them are not cut at all
      const poly: Row[] = [], seam: Row[] = [];
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], da = far(a), db = far(b); if (da >= 0) poly.push(a); if (da >= 0 !== db >= 0) { const u = da / (da - db), c = a.map((x, j) => x + (b[j] - x) * u); poly.push(c); seam.push(c); } }
      for (let k = 2; k < poly.length; k++) next.push([poly[0], poly[k - 1], poly[k]]);
      if (seam.length === 2) edge.push([seam[0], seam[1]]);
    }
    // Close the cut with a fan round its middle. A model ends on its own at a face that is not torn, and then nothing is cut there.
    if (edge.length > 2) {
      const mid = [0, 1, 2].map(j => edge.reduce((s, [a, b]) => s + a[oP + j] + b[oP + j], 0) / edge.length / 2), torn = axis === long, shade = torn ? 1.7 : 0.62;
      for (const [a, b] of edge) {
        const face = (v: Row, p: Row) => { const c = [...v]; for (let j = 0; j < 3; j++) { c[oP + j] = p[j]; if (oN >= 0) c[oN + j] = j === axis ? -side : 0; if (oC >= 0) c[oC + j] *= shade; } return c; };
        const A = a.slice(oP, oP + 3), B = b.slice(oP, oP + 3), u = [0, 1, 2].map(j => A[j] - mid[j]), w = [0, 1, 2].map(j => B[j] - mid[j]), j1 = (axis + 1) % 3, j2 = (axis + 2) % 3, out = (u[j1] * w[j2] - u[j2] * w[j1]) * -side > 0;
        next.push(out ? [face(a, mid), face(a, A), face(b, B)] : [face(a, mid), face(b, B), face(a, A)]);
      }
    }
    tris = next;
  }
  const geo = new THREE.BufferGeometry(), rows = tris.flat();
  names.forEach((k, i) => { const { itemSize } = attrs[i], from = offs[i], to = new Float32Array(rows.length * itemSize); let at = 0; for (const v of rows) for (let j = 0; j < itemSize; j++) to[at++] = v[from + j]; geo.setAttribute(k, new THREE.BufferAttribute(to, itemSize)); });
  const c = bitMiddle(bit); geo.translate(-c[0], -c[1], -c[2]); if (bit.upright) geo.rotateZ(-Math.PI / 2);
  geo.addGroup(0, rows.length, 0); return geo;
}

/** One batch for each bit, cut when it is first drawn and again when a better model of the whole has come. */
export class Bits {
  private readonly from: Record<BitKind, Batch>;
  readonly of: Record<BitKind, { batch: Batch; cut?: THREE.BufferGeometry }[]>;
  constructor(from: Record<BitKind, Batch>) {
    this.from = from; const make = (k: BitKind) => BITS[k].map(() => ({ batch: new Batch(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), { cap: 4 }) }));
    this.of = { gate: make('gate'), bridge: make('bridge') };
  }
  get all() { return [...this.of.gate, ...this.of.bridge].map(b => b.batch); }
  put(kind: BitKind, i: number, m: THREE.Matrix4) {
    const it = this.of[kind][i], { geometry, material } = this.from[kind].mesh;
    if (it.cut !== geometry) { it.cut = geometry; it.batch.install({ geometry: cutBit(geometry, BITS[kind][i]), materials: (Array.isArray(material) ? [...material] : [material]) as never }, true); }
    it.batch.put(m);
  }
}
