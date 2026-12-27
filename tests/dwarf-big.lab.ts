// Dwarfs on foot against somebody who is no man, staged and drawn as in the game: where his axes are in the foe, and where the foe's teeth, paws, hand or club are on him. node --experimental-strip-types --no-warnings tests/dwarf-big.lab.ts [vanguard|demolitionist] [foe,foe]
import { Vector3, type SkinnedMesh } from 'three';
import { studio } from './gore.lab.ts';
import { model } from './wings.lab.ts';
import { fighterScene } from '../src/game/view/fighterScene.ts';
import { Show } from '../src/game/view/show.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../src/game/recording.ts';

export interface Seen { /** all in his own space: he stands at 0 and faces +z */ joints: Record<string, Vector3>; /** the axe that is nearest to a bone of the foe: how far from it, and where */ axe: { gap: number; at: Vector3 }; /** what the foe strikes with, nearest to his skin, and how high up on him that is */ blow: { gap: number; at: Vector3 }; /** the foe's hips, knees and feet, or head, neck, shoulders and haunches */ foe: Vector3[]; /** where his eyes point: up from level, in radians */ looks: number; /** the same as raw places in the world */ world: Vector3[] }
const P = new Float32Array(POSE);
const heavy = (m: SkinnedMesh, i: number) => { const J = m.geometry.getAttribute('skinIndex'), W = m.geometry.getAttribute('skinWeight'); let k = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, k)) k = c; return J.getComponent(i, k); };
const skinOf = (m: SkinnedMesh, names: string[], step: number, wants: RegExp) => { m.skeleton.update(); m.updateMatrix(); const out: Vector3[] = []; for (let i = 0; i < m.geometry.getAttribute('position').count; i += step) if (wants.test(names[heavy(m, i)])) out.push(m.getVertexPosition(i, new Vector3()).applyMatrix4(m.matrix)); return out; };
/** What each of them strikes with. */
const HANDS = [6, 7, 10, 11];
export async function big(dwarf: string, what: 'open' | 'hit', foe: string) { return look(fighterScene(new Show({}), `${dwarf}-${what}-${foe}`).make(12), dwarf, foe); }
export async function look(r: Recording, dwarf: string, foe: string, him = r.bodies.find(b => b?.type === dwarf)!, other = r.bodies.find(b => (b?.animal ?? b?.type) === foe)!) {
  const s = await studio(r), mounts = s.painter['mounts'], base = await model(dwarf as never), names = base.userData.joints as string[]; mounts.install(dwarf as never, base); const wild = (s.painter as any).wildlife, beast = foe === 'dog' || foe === 'zombear' ? await model(foe as never) : undefined; if (beast) wild.packs.set(foe, { base: beast, pool: [], used: 0, parts: [], shown: 0 });
  return { r, him, other, blows: indexOf(r).exchanges.filter(e => e.result !== 'windup'), done: () => s.painter.dispose(), at(tick: number): Seen {
    const seen = s.at(tick); pose(r, him.slot, tick, frameAt(r, tick), P); const far = (m: SkinnedMesh) => Math.hypot(m.position.x - P[0], m.position.y - P[1] + him.dims[0] + him.dims[1], m.position.z - P[2]);
    const mesh = (mounts['group'].children as SkinnedMesh[]).filter(m => m.isSkinnedMesh && m.visible && m.geometry === base.geometry).sort((a, b) => far(a) - far(b))[0], axes = skinOf(mesh, names, 3, /^axe/), body = skinOf(mesh, names, 5, /^(?!axe|gear|root)/), back = mesh.matrix.clone().invert(), own = (v: Vector3) => v.clone().applyMatrix4(back);
    const world = mesh.skeleton.bones.map(b => new Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(mesh.matrix)), joints = Object.fromEntries(world.map((v, i) => [names[i], own(v)])), drawn = ((s.painter as any).drawn.get(other.id) ?? []) as Vector3[], bones = (drawn.length === 6 ? [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3]] : drawn.length ? [[0, 1], [1, 2], [2, 3]] : []).map(([i, j]) => [drawn[i], drawn[j]]);
    const axe = { gap: 9, at: new Vector3() }; for (const v of axes) for (const [p, q] of bones) { const d = q.clone().sub(p), u = Math.min(1, Math.max(0, v.clone().sub(p).dot(d) / d.lengthSq())), gap = p.clone().addScaledVector(d, u).distanceTo(v); if (gap < axe.gap) { axe.gap = gap; axe.at = own(v); } }
    let strikes: Vector3[] = []; const club = seen.get(other.id + ' club'), jaw = seen.get(other.id + ' #1');
    if (beast) { const m = (wild.group.children as SkinnedMesh[]).find(m => m.isSkinnedMesh && m.visible && m.geometry === beast.geometry); if (m) strikes = skinOf(m, beast.userData.joints as string[], 4, foe === 'dog' ? /^(jaw|head)$/ : /^(jaw|head|toes|paw)/); }
    else if (foe === 'warg') { if (jaw) strikes = [-.33, -.25].map(y => new Vector3(0, y, .36).applyMatrix4(jaw)); }
    else if (club) strikes = s.points('club', club).filter((_, i) => i % 3 === 0); else for (const b of HANDS) { const m = seen.get(`${other.id} #${b}`); if (m) for (const y of [0, -.1, -.2, -.28]) strikes.push(new Vector3(0, y, 0).applyMatrix4(m)); }
    const blow = { gap: 9, at: new Vector3() }; for (const p of strikes) for (const v of body) { const gap = p.distanceTo(v); if (gap < blow.gap) { blow.gap = gap; blow.at = own(v); } }
    const n = new Vector3(0, 0, 1).transformDirection(mesh.skeleton.bones[names.indexOf('head')].matrixWorld);
    return { joints, axe, blow, foe: drawn.map(own), looks: Math.asin(n.y), world };
  } };
}
if (process.argv[1]?.endsWith('dwarf-big.lab.ts')) {
  const [dwarf = 'vanguard', foes = 'troll,siegeGiant,golem,warg,dog,zombear'] = process.argv.slice(2), show = (v: Vector3) => v.toArray().map(x => x.toFixed(2)).join(' ');
  for (const foe of foes.split(',')) for (const what of ['open', 'hit'] as const) { if (what === 'open' ? foe === 'zombear' : foe === 'golem') continue; /* dwarfs were never seen to axe a zombie bear, and a golem strikes with acts of its own, which are not staged here */ const s = await big(dwarf, what, foe); for (const e of s.blows) { let best: Seen | undefined, off = 0; for (let t = -3; t <= 3; t++) { const x = s.at(e.tick + t), k = what === 'open' ? 'axe' : 'blow'; if (!best || x[k].gap < best[k].gap) { best = x; off = t; } } const k = what === 'open' ? best!.axe : best!.blow; console.log(foe.padEnd(10), dwarf, what, e.tick, `${off}`.padStart(2), 'off by', k.gap.toFixed(2), 'at', show(k.at), 'looks', best!.looks.toFixed(2)); } s.done(); }
  process.exit();
}
