'use client';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { cost, type Blueprint } from '../../sim/model.ts';
import { constructionIssue, priceOf, priceText } from '../../sim/village.ts';
import { useGame } from '../store.ts';
import { pickTool } from '../actions.ts';
import { deleteTrapPlan, extractTrap, loadTrapPlans, saveTrapPlan, type TrapPlan } from '../trapPlans.ts';
import { openDesigner } from '../designMode.ts';
import { Icon } from './icons.tsx';

const usePlans = create<{ plans: TrapPlan[] }>(() => ({ plans: [] }));
async function refresh() {
  usePlans.setState({ plans: await loadTrapPlans() });
}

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
      await refresh();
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

function choose(plan?: TrapPlan) {
  const game = useGame.getState();
  game.set({ wall: { ...game.wall, plan, swing: undefined, deadfall: undefined }, yaw: 0, tag: null, toast: null });
}

export async function armPlan(plan:TrapPlan){
  await refresh();
  const g=useGame.getState();
  if(g.screen==='title')await g.open('sandbox');
  pickTool('logroll');
  choose(plan);
}

/** The trap designer's own place at the head of the build bar: bronze, so it reads as a destination, not a piece. */
export const DesignerTile = () => <button type="button" className="tile designer-tile" aria-label="Trap designer" title="Design and test a trap" onClick={()=>openDesigner()}>
  <img src="/ui/icons/designer.webp" alt="" width={34} height={34} draggable={false}/><span>Trap designer</span></button>;

export function TrapTile({designer=true}:{designer?:boolean}) {
  const plans = usePlans((s) => s.plans);
  const on = useGame((g) => g.tool === 'logroll' && !!g.wall.plan);
  useEffect(() => {
    void refresh();
  }, []);
  return <>{designer && <button type="button" className="tile" aria-label="Trap designer" onClick={()=>openDesigner()}>
    <img src="/ui/icons/designer.webp" alt="" width={40} height={40} draggable={false}/><span>Designer</span><i>Build a trap</i>
    </button>}{plans.length>0 && (
    <button
      type="button"
      className="tile"
      title="Saved trap blueprints"
      aria-pressed={on}
      aria-label="Saved trap blueprints"
      onClick={() => {
        if (on) pickTool('select');
        else {
          pickTool('logroll');
          choose(plans[0]);
        }
      }}
    >
      <img src="/ui/icons/plans.webp" alt="" width={40} height={40} draggable={false} />
      <span>Plans</span>
      <i>{plans.length} saved</i>
    </button>
  )}</>;
}

export function TrapPicker() {
  const plans = usePlans((s) => s.plans);
  const plan = useGame((g) => g.wall.plan);
  const supplies = useGame((g) => g.ledger);
  const [removing, remove] = useState(false);
  if (!plans.length) return null;
  const issue = plan && supplies && constructionIssue(plan, supplies);
  const drop = async () => {
    if (!removing) return remove(true);
    if (!plan || !(await deleteTrapPlan(plan.name))) return useGame.getState().say('Could not delete this plan.');
    choose();
    remove(false);
    await refresh();
  };
  return (
    <div className="choose panel trap-picker">
      <label>
        Saved traps
        <select
          aria-label="Saved traps"
          value={plan?.name ?? ''}
          onChange={(e) => {
            choose(plans.find((p) => p.name === e.target.value));
            remove(false);
          }}
        >
          <option value="">Standard traps</option>
          {plans.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {plan && (
        <div className="tools">
          <small className={issue && !removing ? 'bad' : undefined}>
            {removing ? 'Delete this plan?' : issue || (supplies ? priceText(priceOf(plan)) :
              plan.pieces.length + (plan.pieces.length === 1 ? ' piece' : ' pieces') + ' · ' + cost(plan) + ' credits')}
          </small>
          {plan.workshop&&!removing&&<button type="button" className="btn" onClick={()=>openDesigner({plan})}>Edit design</button>}
          <button type="button" className="btn" onClick={drop}>
            {removing ? 'Yes, delete' : 'Delete'}
          </button>
          {removing && (
            <button type="button" className="btn" onClick={() => remove(false)}>
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
}
