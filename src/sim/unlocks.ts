import { SPEC, UNIT_SPEC, type Kind, type UnitKind } from './model.ts';

// Wave is the upcoming battle. An unlock is earned by holding the previous one.
export const survivalUnlocks = [
  ['rocks',1], ['pit',2], ['oil',3], ['ballista',4],
  ['knight',5], ['pikeman',6], ['mangonel',7], ['volley',8], ['griffinKnight',9], ['crossbow',10], ['vanguard',11], ['demolitionist',12],
] as const satisfies readonly (readonly [Kind | UnitKind, number])[];
export const survivalOnlyUnits: UnitKind[] = ['pikeman','knight','griffinKnight','crossbow','vanguard','demolitionist'];
export const unlockAfter = (kind:string) => survivalUnlocks.find(([k])=>k===kind)?.[1] ?? 0;
export const unlockName = (kind:typeof survivalUnlocks[number][0]) =>
  kind in UNIT_SPEC ? UNIT_SPEC[kind as UnitKind].name : SPEC[kind as Kind].name;

export function waveLock(kind:string, wave:number) {
  const item = survivalUnlocks.find(([k,n])=>k===kind && wave<=n);
  return item ? unlockName(item[0])+' unlocks after wave '+item[1]+'.' : null;
}
