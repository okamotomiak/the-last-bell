import { waveNet, type SurvivalState } from '../../sim/survival.ts';

export const signedCredits = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';

/** Only the latest wave has a receipt. Manual repairs and pending traps
 * are separate transactions, never deducted from this wave twice. */
export function WaveCredits({ sv, earned }: { sv: SurvivalState; earned: number }) {
  const reset = sv.lastReset;
  return <div className="wave-credits" role="group" aria-label="Wave credits">
    <div>Credits earned<b className="num">+{earned}</b></div>
    {!!sv.ammoSpent && <div>Ammo<b className="num">−{sv.ammoSpent}</b></div>}
    {!!reset?.count && <>
      <div>Auto-reset · {reset.count} {reset.count === 1 ? 'trap' : 'traps'}<b className="num">{reset.credits ? `−${reset.credits}` : 'Free'}</b></div>
      {reset.lines?.map((l, i) => <div className="reset-part" key={i}>
        <span>{l.name}{l.n > 1 && ` × ${l.n}`}</span><span className="num">{l.credits}</span>
      </div>)}
    </>}
    <div className="wave-net">Net credits<b className="num">{signedCredits(waveNet(sv, earned))}</b></div>
  </div>;
}
