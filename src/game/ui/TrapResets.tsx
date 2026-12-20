'use client';
import type { ResetBill } from '../../sim/trapRestoration.ts';
import { priceText, short, type Ledger } from '../../sim/village.ts';
import type { SurvivalState } from '../../sim/survival.ts';
import { order, useGame } from '../store.ts';
import { Icon } from './icons.tsx';

export const billText = (bill: ResetBill, village: boolean) =>
  village ? priceText(bill.stock) : bill.credits + (bill.credits === 1 ? ' credit' : ' credits') + (bill.stones ? ' · ' + bill.stones + ' stone' : '');

export function TrapResets({ village, survival }: { village?: Ledger; survival?: SurvivalState }) {
  const reset = useGame((s) => s.resetTrap),
    locked = useGame((s) => s.locked);
  const bills = (village ?? survival)?.pending;
  if (!bills?.length) return null;
  const busy = village ? village.fighting : locked;
  return (
    <section className="reset-list" aria-label="Inactive traps">
      <h3>
        <Icon n="repair" size={18} /> {busy ? 'Wait for the raid to end' : 'Choose a trap to restore'}
      </h3>
      {bills.map((b) => {
        const missing = village
          ? short(village.stock, b.stock)
          : survival!.credits < b.credits
            ? 'credits'
            : survival!.stones < b.stones
              ? 'stone'
              : null;
        return (
          <button
            type="button"
            className="btn"
            key={b.id}
            disabled={!!missing || busy}
            onClick={() => (village ? order({ type: 'fundTrap', id: b.id }) : reset(b.id))}
            title={missing ? 'Not enough ' + missing : busy ? 'No reloads during a raid' : 'Restore ' + b.name}
          >
            <b>
              {b.id.slice(4)} · {b.name}
            </b>
            <span className={'num ' + (missing ? 'bad' : 'warm')}>{billText(b, !!village)}</span>
          </button>
        );
      })}
    </section>
  );
}
