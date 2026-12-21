'use client';
import { useMemo, useState } from 'react';
import { cost, SPEC, type Blueprint } from '../../sim/model.ts';
import { constructionIssue, priceOf, priceText } from '../../sim/village.ts';
import { useGame } from '../store.ts';
import { pickTool } from '../actions.ts';
import { extractTrap, loadTrapPlans, saveTrapPlan, type TrapPlan } from '../trapPlans.ts';
import { openDesigner } from '../designMode.ts';
import { canOpen } from '../designer.ts';
import { Icon } from './icons.tsx';

export function SaveTrap({ bp, id, onSaved }: { bp: Blueprint; id: string; onSaved?: (name:string)=>void }) {
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const shape = useMemo(() => extractTrap(bp, id, 'Trap'), [bp, id]);
  const say = useGame((g) => g.say);
  if (!shape) return null;
  if (name === null)
    return (
      <button type="button" className="btn" onClick={() => setName('')}>
        <Icon n="copy" size={19} />
        Save trap blueprint
      </button>
    );
  const save = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      const exists = (await loadTrapPlans()).some((p) => p.name.toLowerCase() === name.trim().toLowerCase());
      if (exists && !confirm) return setConfirm(true);
      if (!(await saveTrapPlan({ ...shape, name: name.trim() }))) return say('Could not save the trap in this browser.');
      setName(null);
      setConfirm(false);
      onSaved?.(name.trim());
      say('Saved ' + name.trim() + ' · Select Plans to place it again');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="rig-controls trap-save"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label htmlFor="trap-title">Trap blueprint · {shape.pieces.length} pieces</label>
      <input
        id="trap-title"
        aria-label="Trap name"
        autoFocus
        maxLength={40}
        required
        placeholder="Name your trap"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setConfirm(false);
        }}
        disabled={busy}
      />
      <small>{confirm ? 'A plan with this name already exists.' : 'Saves the pieces, ties and release in this browser.'}</small>
      <div className="tools">
        <button className="go" disabled={busy || !name.trim()}>
          {confirm ? 'Replace plan' : 'Save'}
        </button>
        <button
          className="btn"
          type="button"
          disabled={busy}
          onClick={() => {
            setName(null);
            setConfirm(false);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export async function armPlan(plan: TrapPlan) {
  const g = useGame.getState();
  if (g.screen === 'title') await g.open('sandbox');
  // The original brush handles snapping, wall hooks, costs and repeating
  // placement. Keep the full blueprint for an assembly or a raised part.
  const p = plan.pieces[0];
  const single = plan.pieces.length === 1 && !plan.fastenings.length && !p.mounted &&
    !p.x && !p.z && !p.roll && p.y === SPEC[p.kind].size[1] / 2;
  const native = single && (p.kind === 'gate' || p.kind === 'logroll') ? p.kind : undefined;
  pickTool(native ?? 'logroll');
  const game = useGame.getState();
  game.set({
    wall: { ...game.wall, plan: native ? undefined : plan, swing: undefined, deadfall: undefined },
    yaw: native ? p.yaw : 0, tag: null, toast: null,
  });
}

/** The trap designer's own place at the head of the build bar: bronze, so it reads as a destination, not a piece. */
export const DesignerTile = () => <button type="button" className="tile designer-tile" aria-label="Trap designer" title="Design and test a trap" onClick={()=>openDesigner()}>
  <img src="/ui/icons/designer.webp" alt="" width={34} height={34} draggable={false}/><span>Trap designer</span></button>;

export function TrapTile() {
  const on = useGame(g => g.tool === 'gate' || g.tool === 'logroll');
  return (
    <button type="button" className="tile" aria-pressed={on} aria-label="Plans"
      title="Place a gate, log roll or trap. Edit a starter or open a saved blueprint."
      onClick={() => openDesigner({files:true})}>
      <img src="/ui/icons/plans.webp" alt="" width={40} height={40} draggable={false} />
      <span>Plans</span>
      <i>Gates &amp; traps</i>
    </button>
  );
}

export function TrapPicker() {
  const plan = useGame(g => g.wall.plan);
  const supplies = useGame(g => g.ledger);
  if (!plan) return null;
  const issue = supplies && constructionIssue(plan, supplies);
  return (
    <div className="choose panel trap-picker">
      <b>{plan.name}</b>
      <div className="tools">
        <small className={issue ? 'bad' : undefined}>
          {issue || (supplies ? priceText(priceOf(plan)) : cost(plan) + ' credits')}
        </small>
        {canOpen(plan) && <button className="btn" onClick={() => openDesigner({plan})}>Edit design</button>}
        <button className="btn" onClick={() => openDesigner({files:true})}>Change plan</button>
      </div>
    </div>
  );
}
