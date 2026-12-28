// A drawing of a pulley system, made from the same plan as the lesson, so the two always agree.
import { sizeOf } from '../../sim/model.ts';
import { knots, knotWorld } from '../ropeEditor.ts';
import { TACKLES, tacklePlan, tackleStart, type Tackle } from '../tackles.ts';

export function TackleArt({ id, small }: { id: Tackle; small?: boolean }) {
  const { pieces, fastenings } = tacklePlan(id), given = new Set(tackleStart(id).fastenings.map((f) => f.id));
  const lines = fastenings.filter((f) => f.cable && !given.has(f.id)).map((f) => knots(f).map((k) => ({ ...k, at: knotWorld(pieces, k) })));
  const px = (x: number) => +(x * 40 + 130).toFixed(1), py = (y: number) => +(212 - y * 40).toFixed(1);
  return (
    <svg className="tackle-art" viewBox={small ? '20 0 110 214' : '-10 0 216 218'} data-small={small || undefined} role={small ? undefined : 'img'} aria-hidden={small || undefined} aria-label={small ? undefined : `${TACKLES[id].name}. ${TACKLES[id].what}`}>
      {!small && <line className="soil" x1={-10} x2={206} y1={213} y2={213} />}
      {pieces.filter((p) => !p.gear && !(small && p.kind === 'post')).map((p) => {
        const [w, h] = sizeOf(p);
        return <rect key={p.id} data-mat={p.kind === 'block' ? 'stone' : 'wood'} x={px(p.x - w / 2)} y={py(p.y + h / 2)} width={w * 40} height={h * 40} rx={3} />;
      })}
      {lines.map((path, i) => <polyline key={i} data-second={i > 0 || undefined} points={path.map(({ at }) => px(at[0]) + ',' + py(at[1])).join(' ')} />)}
      {lines.flatMap((path, i) => path.map(({ at }, j) => {
        const wheel = j > 0 && j < path.length - 1;
        return <g key={i + '-' + j}><circle className={wheel ? 'wheel' : 'knot'} cx={px(at[0])} cy={py(at[1])} r={wheel ? 7.5 : 3.5} />
          {wheel && !small && <text x={px(at[0])} y={py(at[1]) + 3.7}>{j}</text>}</g>;
      }))}
    </svg>
  );
}
