'use client';
import { useMemo, useState } from 'react';
import { cost, SPEC, type Blueprint } from '../../sim/model.ts';
import { mechanismLock } from '../../sim/unlocks.ts';
import { constructionIssue, priceOf, priceText } from '../../sim/village.ts';
import { useGame } from '../store.ts';
import { pickTool } from '../actions.ts';
import { YardCopy, extractTrap, loadTrapPlans, saveTrapPlan, type TrapPlan } from '../trapPlans.ts';
import { openDesigner } from '../designMode.ts';
import { canOpen } from '../designer.ts';
import { openPlans } from './PlanShelf.tsx';
import { BuildIcon, CategorySymbol, Icon } from './icons.tsx';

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
        Save trap plan
      </button>
    );
  const save = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    try {
      const exists = (await loadTrapPlans()).some((p) => p.name.toLowerCase() === name.trim().toLowerCase());
      if (exists && !confirm) return setConfirm(true);
      if (!(await saveTrapPlan({ ...shape, name: name.trim() }))) return say('Could not save the trap.');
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
      <label htmlFor="trap-title">Trap plan · {shape.pieces.length} pieces</label>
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
      <small>{confirm ? 'A plan with this name already exists.' : 'Saves the pieces, ties and release.'}</small>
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
  <BuildIcon n="designer" size={34} /><span>Trap designer</span></button>;

export function PlansButton() {
  const active = useGame(g => g.tool === 'gate' || g.tool === 'logroll');
  const open = useGame(g => g.dialog === 'plans');
  return (
    <button type="button" className="medal plans-medal" aria-current={active} aria-label="Plans"
      aria-haspopup="dialog" aria-expanded={open} title="Plans · Gates, traps and saved designs" onClick={openPlans}>
      <CategorySymbol name="Plans" />
    </button>
  );
}

export function TrapPicker() {
  const plan = useGame(g => g.wall.plan);
  const supplies = useGame(g => g.ledger);
  const wave = useGame(g => g.sid === 'survival' ? g.sv?.wave : undefined);
  if (!plan || plan instanceof YardCopy) return null;
  const issue = mechanismLock(plan.pieces, wave) ?? (supplies && constructionIssue(plan, supplies));
  return (
    <div className="choose panel trap-picker">
      <b>{plan.name}</b>
      <div className="tools">
        <small className={issue ? 'bad' : undefined}>
          {issue || (supplies ? priceText(priceOf(plan)) : cost(plan) + ' credits')}
        </small>
        {canOpen(plan) && <button className="btn" onClick={() => openDesigner({plan})}>Edit design</button>}
        <button className="btn" onClick={openPlans}>Change plan</button>
      </div>
    </div>
  );
}
