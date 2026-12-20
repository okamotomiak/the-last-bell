import { plan } from '../sim/layout.ts';
import { useGame } from './store.ts';
import { practiceYard } from './trapLessons.ts';

// Borrow the renderer, keeping the original build and undo stack by reference.
// The practice controls never open a scenario or start the battle worker.
export function practiceTraps(onReturn?: () => void) {
  const g = useGame.getState();
  if (g.practice || g.phase !== 'build' || g.ground || g.arrival || g.leaving) return;
  const site = practiceYard();
  const {
    screen,
    yaw,
    roll,
    lift,
    fastenWith,
    wall,
    stand,
    snap,
    isolate,
    sid,
    bp,
    past,
    future,
    tool,
    panel,
    sel,
    squad,
    side,
    overlay,
    cinema,
    coach,
    news,
    tag,
    rec,
    sv,
    ledger,
    locked,
    pending,
    hint,
    toast,
  } = g;
  const leave = () => {
    if (useGame.getState().practice?.site !== site) return;
    g.set({
      practice: undefined,
      screen,
      yaw,
      roll,
      lift,
      fastenWith,
      wall,
      stand,
      snap,
      isolate,
      sid,
      bp,
      past,
      future,
      tool,
      panel,
      sel,
      squad,
      side,
      overlay,
      cinema,
      coach,
      news,
      tag,
      rec,
      sv,
      ledger,
      locked,
      pending,
      hint,
      toast,
      home: useGame.getState().home + 1,
    });
    onReturn?.();
  };
  g.set({
    practice: { site, leave },
    screen: 'play',
    sid: 'sandbox',
    bp: plan(site, []),
    past: [],
    future: [],
    tool: 'select',
    panel: false,
    sel: null,
    squad: [],
    side: false,
    overlay: false,
    cinema: false,
    isolate: false,
    coach: -1,
    news: null,
    tag: null,
    rec: null,
    sv: null,
    ledger: null,
    locked: false,
    pending: false,
    hint: null,
    toast: null,
    dialog: null,
    home: g.home + 1,
  });
}
