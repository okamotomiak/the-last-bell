import { SPEC, UNIT_SPEC, type Kind, type UnitKind } from './model.ts';

// Wave is the upcoming battle. An unlock is earned by holding the previous one.
export const survivalUnlocks = [
  ['rocks',1], ['pit',2], ['oil',3], ['ballista',4],
  ['knight',5], ['mangonel',7], ['crossbow',10],
] as const satisfies readonly (readonly [Kind | UnitKind, number])[];
export const survivalOnlyUnits: UnitKind[] = ['knight','crossbow'];
export const unlockAfter = (kind:string) => survivalUnlocks.find(([k])=>k===kind)?.[1] ?? 0;
export const unlockName = (kind:typeof survivalUnlocks[number][0]) =>
  kind === 'knight' || kind === 'crossbow' ? UNIT_SPEC[kind].name : SPEC[kind].name;

export function waveLock(kind:string, wave:number) {
  const item = survivalUnlocks.find(([k,n])=>k===kind && wave<=n);
  return item ? unlockName(item[0])+' unlocks after wave '+item[1]+'.' : null;
}
