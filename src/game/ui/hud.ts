// What is folded out on a small touch screen. Nothing of it is saved. See docs/mobile-controls.md.
import { create } from 'zustand';
import { useGame } from '../store.ts';

type Hud = { /** the shelf with everything to build */ drawer: boolean; /** the settings of the piece in hand */ options: boolean; /** the formations */ forms: boolean; /** the card of whoever is selected */ card: boolean };
const SHUT: Hud = { drawer: false, options: false, forms: false, card: false };
export const useHud = create<Hud>(() => SHUT);
export const flip = (k: keyof Hud) => useHud.setState({ ...SHUT, [k]: !useHud.getState()[k] });
// taking something in hand folds the shelf away, and letting soldiers go folds away what was theirs
useGame.subscribe((s, p) => {
  if (s.tool !== p.tool || s.phase !== p.phase || s.sid !== p.sid || s.screen !== p.screen) useHud.setState(SHUT); else if (s.sel !== p.sel) useHud.setState({ card: false, ...(!s.sel && { forms: false }) });
});
