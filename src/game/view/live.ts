// Small shared scratch state between the pointer, the camera and the frame loop. Changed in place, never through React.
import type { Ghost } from '../editing.ts';
import { useGame } from '../store.ts';
import type { V3 } from '../../sim/model.ts';

export const live = {
  ghosts: [] as Ghost[],
  replayMark: null as V3 | null,
  /** piece or defender being dragged, hidden while its ghost moves */
  hide: null as string | null,
  /** joint under the cursor with the fastening tool, as a pair key */
  joint: null as string | null,
  /** a ghost left standing by a lifted finger, waiting for Place or Cancel */
  pending: false,
  /** two finger movement since the last frame: pixels, and a zoom factor */
  pinch: { x: 0, y: 0, k: 1 },
  /** true while a pointer drag belongs to the editor */
  busy: false,
  /** the orbit controls, switched off the moment the editor takes a press */
  orbit: null as { enabled: boolean } | null,
  /** camera keys held down, and which way each pulls */
  keys: new Map<string, [number, number]>(),
  shake: 0,
  /** playback speed set by the replay film, or null */
  film: null as number | null,
  /** view clock in seconds: follows playback speed and stops when paused */
  t: 0,
  eye: [0, 0, 0] as V3,
};
/** Asked for by the player in Settings or by the system. */
export const calm = () => useGame.getState().calm || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
