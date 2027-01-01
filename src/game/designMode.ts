import { create } from 'zustand';
import type { Blueprint } from '../sim/model.ts';
import type { Opponent } from './designerTest.ts';
import type { Viewpoint } from './ui/designerSpace.ts';
import type { TestRun } from './testRuns.ts';
import type { TrapPlan } from './trapPlans.ts';
import { useGame } from './store.ts';

/** Work in progress, set aside while the player reads the field guide. */
export interface SetAside {
  bp: Blueprint;
  saved?: { bp: Blueprint; plan: TrapPlan };
  name: string;
  undo: { bp: Blueprint }[];
  redo: { bp: Blueprint }[];
  mechanisms: boolean;
  view: Viewpoint;
  runs?: TestRun[];
}
/** An example from the field guide: open it whole, or start empty and put it together one part at a time. */
export type ExampleRequest = { plan: TrapPlan; opponent: Opponent; build?: boolean };
export type DesignRequest = { lesson?: boolean; plan?: TrapPlan; aside?: SetAside; example?: ExampleRequest };
export const useDesign = create<{ request?: DesignRequest }>(() => ({}));
export function openDesigner(request: DesignRequest = {}) {
  const g = useGame.getState();
  if (g.phase === 'run' && g.ledger && g.playing) g.set({ playing: false });
  else if (g.phase !== 'build' && !(g.phase === 'run' && g.ledger)) return;
  if (g.dialog) g.set({ dialog: null });
  useDesign.setState({ request });
}
export function exitDesigner() {
  useDesign.setState({ request: undefined });
}
