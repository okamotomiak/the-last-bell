import { ARMIES, armyName, type Army } from '../../sim/armies.ts';
import { commanderPortrait } from '../portraits.ts';
import { UnitIcon } from './icons.tsx';

const descriptions = {
  classic: 'Human raiders bring ladders, bows and siege engines. Later a Dornak carries bowmen up to your wall and breaks it.',
  zombies: 'Only the dead attack. Thin their ranks before they climb over each other. Zombie bears run with the later waves.',
  infernal: 'Imps rush the bell. Gargoyles hunt archers, and a walking belfry hurls Imps over your walls.',
  fantasy: 'Wargs leap ahead of human soldiers and orcs. Trolls join the later waves, and at last a stone golem.',
};

export function ArmyPicker({ army, choose }: { army: Army; choose: (value: Army) => void }) {
  return <fieldset className="army-picker">
    <legend>Attacking army</legend>
    <div className="army-options">{ARMIES.map(a => <button key={a} type="button" aria-pressed={army === a} onClick={() => choose(a)}>
      <UnitIcon n={{ classic: 'footman', zombies: 'zombie', fantasy: 'orc', infernal: 'pitLord' }[a]} size={26} />{armyName[a]}
    </button>)}</div>
    <p aria-live="polite">{descriptions[army]}</p>
  </fieldset>;
}
/** The same raids for the same money, led by somebody who always sends the worst thing for your castle. */
export function NoMercy({ army, on, set }: { army: Army; on: boolean; set: (on: boolean) => void }) {
  const dead = army === 'zombies';
  return <fieldset className="army-picker">
    <legend>Extra challenge</legend>
    <div><button type="button" aria-pressed={on} disabled={dead} onClick={() => set(!on)}>{dead ? <UnitIcon n="zombie" size={26} /> : <img className="unit-icon" src={commanderPortrait(army, 'engineer')} alt="" width={26} height={26} />}No mercy</button></div>
    <p>{dead ? 'The dead have no captain, so they cannot plan.' : 'The enemy commander always sends whatever hurts your castle most. Scores are kept apart.'}</p>
  </fieldset>;
}
