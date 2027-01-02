import { create } from 'zustand';
import { expandRebuild, planRebuild, rebuildNeeds, type SurvivalState } from '../sim/survival.ts';

type Stroke = { ids: Set<string>; supports: boolean };
export type Brush = Stroke & {
  base: SurvivalState;
  mode: 'Add' | 'Erase' | 'Camera';
  radius: number;
  needs: ReturnType<typeof rebuildNeeds>;
  plan: ReturnType<typeof planRebuild>;
  undo: Stroke[];
};

// Transient edits only. The yard's normal undo history gets one entry on confirmation.
export const useBrush = create<{ brush: Brush | null }>(() => ({ brush: null }));
export const closeBrush = () => useBrush.setState({ brush: null });
export function openBrush(base: SurvivalState) {
  const choice = { ids: new Set<string>(), supports: true };
  const needs = rebuildNeeds(base, true);
  useBrush.setState({ brush: { ...choice, base, mode: 'Add', radius: 42, needs,
    plan: planRebuild(base, choice, needs), undo: [] } });
}
export function brushTool(patch: Partial<Pick<Brush, 'mode' | 'radius'>>) {
  const { brush } = useBrush.getState();
  if (brush) useBrush.setState({ brush: { ...brush, ...patch } });
}

function revise(b: Brush, stroke: Stroke, undo: Stroke[]) {
  const needs = stroke.supports === b.supports ? b.needs : rebuildNeeds(b.base, stroke.supports);
  useBrush.setState({ brush: { ...b, ...stroke, needs, undo, plan: planRebuild(b.base, stroke, needs) } });
}
const history = (b: Brush) => [...b.undo.slice(-49), { ids: b.ids, supports: b.supports }];
export function undoStroke() {
  const b = useBrush.getState().brush;
  if (b?.undo.length) revise(b, b.undo[b.undo.length - 1], b.undo.slice(0, -1));
}
export function includeSupports(b: Brush) {
  revise(b, { ids: b.ids, supports: !b.supports }, history(b));
}

/** Return whether this sample changed anything, so a whole drag undoes together. */
export function paint(hits: Set<string>, erase: boolean, first = true) {
  const b = useBrush.getState().brush;
  if (!b || !hits.size) return false;
  const ids = new Set(b.ids);
  if (erase) {
    // Erasing a footing must also unpick the work that would bring it straight back.
    if (![...hits].some(id => b.plan.wanted.has(id))) return false;
    for (const id of ids) {
      if (hits.has(id) || [...expandRebuild(new Set([id]), b.needs)].some(dep => hits.has(dep))) ids.delete(id);
    }
  } else {
    for (const id of hits) if (b.needs.has(id)) ids.add(id);
  }
  if (ids.size === b.ids.size) return false;
  revise(b, { ids, supports: b.supports }, first ? history(b) : b.undo);
  return true;
}
