import { fittings, type Fitting } from './fittings.ts';
import { SPEC, UNIT_SPEC, type Kind, type Piece, type UnitKind } from './model.ts';

// Wave is the upcoming battle. An unlock is earned by holding the previous one.
export const survivalUnlocks = [
  ['rocks',1],
  ['pit',2], ['slide',2], ['dog',2],
  ['oil',3], ['pitch',3], ['brazier',3],
  ['ballista',4], ['cart',4],
  ['knight',5], ['smokePot',5],
  ['pikeman',6], ['bow',6],
  ['mangonel',7], ['longbow',7],
  ['volley',8], ['bear',8],
  ['griffinKnight',9], ['crossbow',10], ['vanguard',11],
  ['demolitionist',12], ['powderKeg',12], ['mountainMage',13],
] as const satisfies readonly (readonly [Kind | UnitKind | Fitting, number])[];
export const survivalOnlyUnits: UnitKind[] = ['pikeman','knight','longbow','griffinKnight','crossbow','vanguard','demolitionist','mountainMage'];
export const unlockAfter = (kind:string) => survivalUnlocks.find(([k])=>k===kind)?.[1] ?? 0;
export const unlockName = (kind:typeof survivalUnlocks[number][0]) =>
  kind === 'bow' ? 'Fixed crossbow' : kind in fittings ? fittings[kind as Fitting].label :
  kind in UNIT_SPEC ? UNIT_SPEC[kind as UnitKind].name : SPEC[kind as Kind].name;

export function waveLock(kind:string, wave:number) {
  const item = survivalUnlocks.find(([k,n])=>k===kind && wave<=n);
  return item ? unlockName(item[0])+' unlocks after wave '+item[1]+'.' : null;
}

/** Workshop parts are stored as ordinary boards with a fitting attached. */
export function mechanismLock(pieces: readonly Piece[], wave?: number, existing: readonly Piece[] = []) {
  if (wave === undefined) return null;
  for (const p of pieces) {
    const gear = p.gear?.kind;
    if (!gear) continue;
    const issue = waveLock(gear, wave);
    if (issue && !existing.some(old => old.id === p.id && old.gear?.kind === gear)) return issue;
  }
  return null;
}
