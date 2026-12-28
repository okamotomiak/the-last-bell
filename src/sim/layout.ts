// Small helpers for writing blueprints and yards by hand. Used by the challenges and the tests.
import { archPieces, autoFasten, fastenKinds, nextId, restY, surfaceAt, type Blueprint, type Box, type FastenKind, type V3, type Kind, type Piece, type Scenario, type Unit, type FieldKind } from './model.ts';

/** Survival and player-built sieges leave the same open approach in front of the build line. */
export function raiderCamp(front: number, halfWidth: number) {
  const back = front + 23;
  return {
    entry: { x0: -halfWidth, x1: halfWidth, z0: back - 3.5, z1: back },
    haulFrom: back - 7, // Engines lead the march.
    trebuchet: back + 8, // Trebuchets fire from behind the camp.
  };
}

/** kind, x, z, yaw, roll, cut size, and for a roof its size and covering. Height comes from what is underneath, so list lower pieces first. 'arch' places all seven stones with its feet at that height. */
export type Put = [Kind | 'arch', number, number, number?, number?, V3?, Pick<Piece, 'span' | 'slate' | 'pegged'>?];
export type PutUnit = [FieldKind, number, number, number?];

/** fasten: 'rope' or 'iron' for wood (stone then gets mortar only when mortar is true), or null for nothing tied. */
export function layout(id: string, version: number, seed: number, puts: Put[], terrain: Box[], fasten: FastenKind | null = 'rope', units: PutUnit[] = [], mortar = fasten === 'mortar'): Blueprint {
  const pieces: Piece[] = [];
  for (const [kind, x, z, yaw = 0, roll, cut, roof] of puts) {
    if (kind === 'arch') { const a = (yaw * Math.PI) / 180, y = Math.max(...[-1.5, 1.5].map(r => surfaceAt(x + r * Math.cos(a), z - r * Math.sin(a), pieces, terrain))); // stands on its feet, as in the editor
      pieces.push(...archPieces(x, y, z, yaw, +nextId('wedge', pieces).split('-')[1])); continue; }
    const p: Piece = { id: nextId(kind, pieces), kind, x, y: 0, z, yaw, ...(roll ? { roll } : {}), ...(cut && { cut }), ...roof };
    p.y = restY(p, pieces, terrain); pieces.push(p);
  }
  const ids = pieces.map(p => p.id), kindOf = (i: string) => pieces.find(p => p.id === i)?.kind;
  const ties = [...(fasten && fasten !== 'mortar' ? autoFasten(ids, pieces, [], terrain, fasten) : []), ...(mortar ? autoFasten(ids, pieces, [], terrain, 'mortar') : [])]
    .filter((f, i, all) => fastenKinds(kindOf(f.a), f.b === 'ground' ? undefined : kindOf(f.b)).includes(f.kind) && all.findIndex(g => g.a === f.a && g.b === f.b) === i);
  const people: Unit[] = [];
  for (const [kind, x, z, yaw = 0] of units) people.push({ id: nextId(kind, people), kind, x, y: surfaceAt(x, z, pieces, terrain), z, yaw });
  return { version: 2, scenario: id, scenarioVersion: version, seed, pieces, fastenings: ties.map((f, i) => ({ ...f, id: `f-${i + 1}` })), units: people, rubble: [] };
}
export const plan = (s: Pick<Scenario, 'id' | 'version' | 'seed' | 'terrain'>, puts: Put[], fasten: FastenKind | null = 'rope', units: PutUnit[] = [], mortar?: boolean) =>
  layout(s.id, s.version, s.seed, puts, s.terrain, fasten, units, mortar);
export const range = (n: number, f: (i: number) => Put) => Array.from({ length: n }, (_, i) => f(i));
export const row = (kind: Put[0], n: number, x0: number, dx: number, z: number, yaw = 0): Put[] => range(n, i => [kind, x0 + dx * i, z, yaw]);
/** Rock shoulders leave one mouth of the given half width in front of the bell. */
export const shoulders = (half: number, front: number, back: number, hy = 2.2, edge = 10): Box[] =>
  [-1, 1].map(s => ({ c: [s * (half + (edge - half) / 2), hy, (front + back) / 2], h: [(edge - half) / 2, hy, (front - back) / 2] }));
