import { chapter } from '../../sim/campaign.ts';
import { useGame } from '../store.ts';
import { held } from './journey.ts';

/** Going back from a replay may show the scene again, never award a second win. */
export function toRoad(ending = false) {
  const g = useGame.getState();
  const n = chapter(g.sid);
  if (g.screen === 'play') {
    if (g.phase !== 'build') g.build();
    if (n) g.checkpoint({ stop: n, screen: ending && held(g.journey, n) ? 'after' : 'map', page: 0 });
  }
  g.set({ screen: 'campaign', sel: null, tool: 'select', news: null, said: null, toast: null, dialog: null });
}
