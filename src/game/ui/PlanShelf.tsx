'use client';
import { PlanPreview } from './PlanPreview.tsx';
import { useEffect, useMemo, useState } from 'react';
import { cost } from '../../sim/model.ts';
import { priceOf, priceText } from '../../sim/village.ts';
import { openDesigner } from '../designMode.ts';
import { toYard } from '../keys.ts';
import { starterPlans } from '../starterPlans.ts';
import { useGame } from '../store.ts';
import { loadTrapPlans, planIssue, type TrapPlan } from '../trapPlans.ts';
import { BuildIcon } from './icons.tsx';
import { Dialog, useScenario } from './bits.tsx';
import { exitRopes } from './RopeWorkshop.tsx';
import { armPlan } from './TrapPlans.tsx';

/** Choosing a plan happens over the yard. The Long Siege waits meanwhile. */
export function openPlans() {
  const g = useGame.getState();
  g.set({ dialog: 'plans', ...(g.phase === 'run' ? { playing: false } : {}) });
}

/** Saved plans and ready-made traps, to take in hand and place without leaving the yard. */
export function PlanShelf({ close }: { close: () => void }) {
  const sc = useScenario();
  const supplies = useGame((g) => g.ledger);
  // The same rule as in the designer: a trap trial is first won with a design of your own.
  const sealed = useGame((g) => !!sc.must && !g.progress[sc.id]);
  const starters = useMemo(starterPlans, []);
  const [saved, setSaved] = useState<TrapPlan[]>();
  const [tab, setTab] = useState<'saved' | 'starters'>();
  useEffect(() => {
    let here = true;
    const show = (plans: TrapPlan[]) => { if (here) setSaved(plans); };
    loadTrapPlans().then(show, () => show([]));
    return () => { here = false; };
  }, []);
  // Your own plans come first, once there are any.
  const mine = saved && (tab ?? (saved.length || sealed ? 'saved' : 'starters')) === 'saved';
  const take = async (plan: TrapPlan, keyboard: boolean) => {
    exitRopes();
    close();
    await armPlan(structuredClone(plan));
    if (keyboard) toYard();
  };
  const row = (plan: TrapPlan, hint?: string, icon?: string) => {
    const issue = hint && sealed ? 'Opens after your first win here' : planIssue(plan, sc, supplies);
    return (
      <li key={plan.name}>
        {icon ? <BuildIcon n={icon} size={42} /> : <PlanPreview plan={plan} />}
        <div>
          <b>{plan.name}</b>
          {hint && <small className="dim">{hint}</small>}
          <small>{issue ?? (supplies ? priceText(priceOf(plan)) : cost(plan) + ' credits')}</small>
        </div>
        <button type="button" className="go" aria-label={'Place ' + plan.name} disabled={!!issue}
          onClick={(e) => void take(plan, !e.detail)}>Place</button>
      </li>
    );
  };
  return (
    <Dialog title="Plans" close={close} className="plan-shelf">
      {saved && <>
        <div className="plan-tabs">
          <button type="button" className="btn" aria-pressed={mine} onClick={() => setTab('saved')}>Your plans ({saved.length})</button>
          <button type="button" className="btn" aria-pressed={!mine} onClick={() => setTab('starters')}>Gates &amp; traps</button>
        </div>
        {mine && !saved.length && <>
          <p className="dim">You have no saved plans yet. Save a design in the Trap designer and it shows up here.</p>
          <button type="button" className="btn" onClick={() => openDesigner()}>Open Trap designer</button>
        </>}
        <ul>{mine ? saved.map((p) => row(p)) : starters.map((s) => row(s.plan, s.hint, s.woodcut ?? s.icon))}</ul>
      </>}
    </Dialog>
  );
}
