// Small shared scratch state between the pointer, the camera and the frame loop. Changed in place, never through React.
import { useMemo } from 'react';
import type { Ghost } from '../editing.ts';
import type { Handle, Moved } from '../triggers.ts';
import { chosen } from '../groups.ts';
import { useGame } from '../store.ts';
import type { V3 } from '../../sim/model.ts';
import type { Matrix4 } from 'three';
import type { RootState } from '@react-three/fiber';
import type { Drill } from '../bands.ts';

export const live = {
  ghosts: [] as Ghost[],
  replayMark: null as V3 | null,
  /** pieces or the defender being dragged, hidden while their ghosts move */
  hide: null as ReadonlySet<string> | null,
  /** handles are out on the selected piece, so its name sign stays away */
  tuning: false,
  /** the trigger under the cursor, and where it is being dragged to */
  trigger: null as Handle | null,
  slide: null as Moved | null,
  /** where the mouse points on the yard, from -1 to 1 both ways */
  mouse: null as { x: number; y: number } | null,
  /** where a formation would stand while a line is dragged out for it */
  drill: null as Drill | null,
  /** where the barrel would go, under the mouse */
  keg: null as V3 | null,
  /** joint under the cursor with the fastening tool, as a pair key */
  joint: null as string | null,
  /** a ghost left standing by a lifted finger, waiting for Place or Cancel */
  pending: false,
  /** what fingers did to the camera since the last frame: pixels, a zoom factor, a turn in radians and a tilt in pixels */
  pinch: { x: 0, y: 0, k: 1, turn: 0, tilt: 0 },
  /** the last press anywhere came from a finger */
  touch: false,
  /** a finger is picking people out of a battle, which slows down meanwhile */
  ponder: false,
  /** true while a pointer drag belongs to the editor */
  busy: false,
  /** the orbit controls, switched off the moment the editor takes a press */
  orbit: null as { enabled: boolean } | null,
  /** camera keys held down, and which way each pulls */
  keys: new Map<string, [number, number]>(),
  shake: 0,
  /** playback speed set by the replay film, or null */
  film: null as number | null,
  /** the camera is filming: no marks and no names in the picture */
  clean: false,
  /** how fast a replay runs around a big moment, 1 the rest of the time */
  slow: 1,
  /** how much light a film lets through: 0 is black */
  fade: 1,
  /** a film is being made picture by picture, so how long a picture takes says nothing about the computer */
  studio: false,
  /** when the sky and the air are ready to be filmed */
  air: Promise.resolve() as Promise<unknown>,
  /** when the models are in place */
  kit: Promise.resolve() as Promise<unknown>,
  /** the canvas, for whoever films it */
  stage: null as (() => RootState) | null,
  /** what is in focus, in metres from the camera, and how soft the rest is, 0 to 1 */
  soft: { at: 10, k: 0 },
  /** whose eyes the camera sits behind. The painter fills in the head and leaves it out of the picture. */
  eyes: null as { id: string; m: Matrix4; on: boolean } | null,
  /** what to do when the last highlight has been shown */
  reelDone: null as (() => void) | null,
  /** view clock in seconds: follows playback speed and stops when paused */
  t: 0,
  eye: [0, 0, 0] as V3,
};
/** Asked for by the player in Settings or by the system. */
export const calm = () => useGame.getState().calm || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
const NONE: ReadonlySet<string> = new Set();
/** The pieces selected in the yard, whole groups included. */
export function usePicked() {
  const sel = useGame(g => g.sel), squad = useGame(g => g.squad), bp = useGame(g => g.bp), on = useGame(g => g.phase === 'build');
  return useMemo(() => (on && sel ? new Set(chosen({ sel, squad, bp })) : NONE), [sel, squad, bp, on]);
}
