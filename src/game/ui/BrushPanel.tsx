import { useEffect } from 'react';
import { pieceLabel } from '../../sim/model.ts';
import { brushTool, closeBrush, includeSupports, paint, undoStroke, useBrush } from '../rebuildBrush.ts';
import { useGame } from '../store.ts';
import { Icon } from './icons.tsx';
import { billed, signed } from './Survival.tsx';
import './brush.css';

export function BrushPanel() {
  const b = useBrush(s => s.brush);
  const current = useGame(g => g.screen === 'play' && g.phase === 'build' && !g.locked && g.sv === b?.base);
  useEffect(() => { if (!current) closeBrush(); }, [current]);
  if (!b || !current) return null;
  const { plan, base, mode, radius } = b;
  const pieces = base.broken!.pieces, n = plan.ready.size;
  const finish = () => {
    if (useGame.getState().sv === base) useGame.getState().restore(b);
    closeBrush();
  };
  return <>
    <aside className="panel brush-panel" aria-label="Rebuild brush">
      <header><h2>Rebuild</h2><b className="num">{Math.floor(base.credits)} credits</b>
        <button className="btn" aria-label="Cancel rebuild" title="Cancel (Esc)" onClick={closeBrush}><Icon n="close" size={18}/></button>
      </header>
      <div className="scroll brush-list">
        <div className="brush-tools">{(['Add', 'Erase', 'Camera'] as const).map(m =>
          <button className="btn" key={m} aria-pressed={mode === m} onClick={() => brushTool({ mode: m })}>{m}</button>)}</div>
        <label className="brush-size">Brush size
          <input type="range" min="8" style={{ backgroundSize: (radius - 8) / 112 * 100 + '% 100%' }} max="120" value={radius} onChange={e => brushTool({ radius: +e.target.value })}/>
        </label>
        <div className="brush-tools">
          <button className="btn" onClick={() => paint(new Set(b.needs.keys()), false)}>Select all</button>
          <button className="btn" disabled={!plan.wanted.size} onClick={() => paint(plan.wanted, true)}>Clear</button>
          <button className="btn" disabled={!b.undo.length} onClick={undoStroke}>Undo</button>
        </div>
        <p className="dim">{mode === 'Camera' ? 'Drag to rotate. Choose Add or Erase to paint again.' :
          'Click one piece or drag to paint. Shift-drag to erase.'}</p>
        <div className="brush-count" aria-live="polite">{n} of {pieces.length} selected</div>
        <div className="brush-meter"><i style={{ width: 100 * n / pieces.length + '%' }} /></div>
        <label className="brush-support"><input type="checkbox" checked={b.supports} onChange={() => includeSupports(b)} />Include supports</label>
        {plan.wanted.size > b.ids.size && <p className="dim">{plan.wanted.size - b.ids.size} linked {plan.wanted.size - b.ids.size === 1 ? 'piece' : 'pieces'} included</p>}
        {plan.rejected.size > 0 && <details className="brush-warn">
          <summary>{plan.rejected.size} blocked or over budget</summary>
          {pieces.filter(p => plan.rejected.has(p.id)).map(p => <p key={p.id}>{pieceLabel(p.id, p)} · {plan.rejected.get(p.id)}</p>)}
        </details>}
        {n > 0 ? <ul aria-label="Selected rebuild cost">{plan.lines.map(l =>
          <li key={l.what + l.name}><span>{billed(l)}</span><b className="num">{signed(l.credits)}</b></li>)}</ul>
          : <p>Only green pieces will be rebuilt. Leave the rest for later.</p>}
        {!!base.blueprint.rubble.length && <p className="dim">Rebuilding clears all rubble and credits its salvage.</p>}
      </div>
      <footer>
        <div>Credits left <b className="num">{Math.floor(plan.after.credits)}</b></div>
        <button className="go" disabled={!n} onClick={finish}>{n ? <>Rebuild {n} <span className="num">{signed(plan.total)}</span></> : 'Rebuild selected'}</button>
      </footer>
    </aside>
    <div className="brush-key panel"><span>Selected</span><span>Left out</span>{!!plan.rejected.size && <span>Blocked</span>}</div>
  </>;
}
