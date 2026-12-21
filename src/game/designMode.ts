import { create } from 'zustand';
import type { TrapPlan } from './trapPlans.ts';
import { useGame } from './store.ts';

export type DesignRequest = { files?: boolean; lesson?: boolean; plan?: TrapPlan };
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
