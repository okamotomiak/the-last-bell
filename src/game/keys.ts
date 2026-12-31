// Every key the game listens to, once: what it does, where it works and what it is called.
// The handlers, the labels on buttons and the list of shortcuts all read this, so they cannot disagree.

/** Where somebody is playing. In the Long Siege building and giving orders happen together. */
export type Where = 'build' | 'siege' | 'long' | 'replay' | /** soldiers are selected. Looked up before the others */ 'squad';
export type Page = 'Moving about' | 'Build' | 'Trap designer' | 'Siege' | 'Replay' | 'Field guide';
export interface Key { id: string; page: Page; name: string; keys: string[]; in: Where[] }
/** The player's own choices. An empty string turns a key off. */
export type Own = Record<string, string>;

const ALL: Where[] = ['build', 'siege', 'long', 'replay'], HAND: Where[] = ['build', 'long'], LIVE: Where[] = ['siege', 'long'], RUN: Where[] = ['siege', 'long', 'replay'];
const of = (page: Page, where: Where[], list: [id: string, keys: string | string[], name: string][]): Key[] => list.map(([id, keys, name]) => ({ id, page, name, keys: [keys].flat(), in: where }));
export const KEYS: Key[] = [
  ...of('Moving about', ALL, [['ahead', 'W', 'Camera forward'], ['left', 'A', 'Camera left'], ['back', 'S', 'Camera back'], ['right', 'D', 'Camera right'], ['focus', 'F', 'Look at the selection'], ['yard', ['H', 'Home'], 'Look at the whole yard'], ['bell', 'J', 'Look at the bell'], ['floor', '\\', 'Hide the top floor, to see the one below'], ['stress', 'L', 'Structural stress colours on and off']]),
  ...of('Build', ['build'], [['group', 'M', 'Group what is selected, or ungroup it'], ['select', '1', 'Select'], ['post', '2', 'Post'], ['beam', '3', 'Beam'], ['stone', '4', 'Stone'], ['fasten', '5', 'Fasten'], ['erase', '6', 'Remove tool']]),
  ...of('Build', HAND, [['archer', '7', 'Archer'], ['guard', '8', 'Guard'], ['mason', '9', 'Mason'], ['last', '0', 'The last piece you used'],
    ['turn', 'R', 'Turn, with Shift the other way'], ['raise', ['PageUp', 'E'], 'Raise 25 cm, with Shift 5 cm'], ['lower', ['PageDown', 'Z'], 'Lower 25 cm, with Shift 5 cm'], ['tilt', 'T', 'Tilt a brace or wedge, with Shift the other way'], ['snap', 'G', 'Snapping on and off'],
    ['copy', 'C', 'Copy the selected piece or group'], ['pick', 'V', 'Copy the piece or group under the mouse'], ['remove', ['Delete', 'Backspace'], 'Remove what is selected']]),
  ...of('Build', [...HAND, 'siege'], [['away', 'Q', 'Put the piece away, let go of the selection']]),
  ...of('Siege', LIVE, [['order1', '1', 'Order: focus on one target'], ['order2', '2', 'Order: fall back or hold'], ['order3', '3', 'Order: sally out or return'], ['order4', '4', 'Order: fire arrows'], ['order5', '5', 'Order: open or shut the gates'], ['order6', 'U', 'Blow the relief horn'], ['order7', 'O', 'Call the eagles'], ['order8', '6', 'Order: hold or resume fire with all bows and crossbows'],
    ['band', 'M', 'Group the selected soldiers, or take the group apart'], ['shape', 'K', 'Next formation, with Shift turn it']]),
  ...of('Siege', ['squad'], [['charge', 'T', 'Attack-move: then click where to. They fight whoever they meet on the way'], ['run', 'R', 'Those on the way run, and again they walk. It costs stamina'], ['stop', 'G', 'Stop the selected soldiers where they are'], ['stay', 'V', 'Hold position: they never leave the spot to chase'], ['keg', 'E', 'Place the demolitionist’s barrel, then click the spot']]),
  ...of('Siege', ['long'], [['ideas', 'I', 'Ideas']]),
  ...of('Siege', RUN, [['threat', 'X', 'Look at the next threat'], ['slower', '-', 'Slower'], ['faster', '=', 'Faster'],
    ['movie', 'P', 'Movie camera, the game films the battle'], ['follow', 'Y', 'Follow one soldier, again for first person'], ['hop', ';', 'Next soldier, or whoever killed the one you follow']]),
  ...of('Siege', LIVE, [['rush', 'N', 'Skip to the next wave']]),
  ...of('Siege', ['siege', 'replay'], [['rebuild', 'B', 'Back to building']]),
  ...of('Replay', ['replay'], [['frameback', ',', 'One frame back'], ['framenext', '.', 'One frame forward'], ['eventback', '[', 'Event before'], ['eventnext', ']', 'Event after'], ['again', 'N', 'Run again with the same castle']]),
];
/** Keys that stay as they are, and what the mouse does. */
export const FIXED: [page: Page, keys: string, name: string][] = [
  ['Moving about', 'Tab', 'Next button, with Shift the one before'], ['Moving about', 'Arrows', 'Move the camera, when nothing is in hand or selected'], ['Moving about', 'Esc', 'Close the top thing: a menu, then what is in hand, then the selection'], ['Moving about', '?', 'This list'],
  ['Build', 'Arrows', 'Move the piece in hand 50 cm or the selected one 25 cm, with Shift less'], ['Build', 'Enter', 'Put the piece down'], ['Build', 'Hold Ctrl or Cmd', 'Handles on the selected piece, or the one under the mouse: pull an end to make it longer or taller, drag the ring to turn it. Shift for small steps'], ['Build', 'Shift and scroll', 'Raise and lower the piece'], ['Build', 'Shift and click', 'Select more pieces or people, or drag a box around them. A box takes the people first'], ['Build', 'Shift and double click', 'Select everything similar, like all the stones or all the archers'], ['Build', 'Ctrl or Cmd Z', 'Undo, with Shift redo'], ['Build', 'Ctrl Y', 'Redo'],
  ['Trap designer', 'Ctrl or Cmd A', 'Select every part, to move or turn the whole design'], ['Trap designer', 'G', 'Move the selected part, as in Blender'], ['Trap designer', 'R', 'Rotate it, or turn the part in hand by 90°'], ['Trap designer', 'S', 'Resize it'], ['Trap designer', 'X, Y or Z', 'Keep to that axis, twice for the part’s own axis'], ['Trap designer', 'Shift and X, Y or Z', 'Keep to the other two axes'], ['Trap designer', 'Numbers', 'Exact metres, degrees, or times as big'], ['Trap designer', 'Enter or click', 'Keep the change'], ['Trap designer', 'Esc or right click', 'Put the part back'], ['Trap designer', 'Ctrl and Shift', 'While dragging, Ctrl switches snapping and Shift takes finer steps'],
  ['Siege', 'Space', 'Pause and play'], ['Siege', 'Click', 'Select a soldier, or look at anything else. On empty ground it lets the selection go'], ['Siege', 'Drag', 'Select everyone in the box. With Shift they are added'], ['Siege', 'Shift and click', 'Add one soldier, or take them out'], ['Siege', 'Double click', 'Select everyone of that kind in view'], ['Siege', 'Right click', 'Send the selected soldiers there, in their formation. On a raider or an engine they attack it, and run after a raider who flees. In the Long Siege, Survival and the Sandbox'], ['Siege', 'Double right click', 'The same, but they run. It costs stamina, and out of breath they walk the rest'], ['Siege', 'Shift and right click', 'Give one more order for when they are done with the last. They go from one to the next'], ['Siege', 'Ctrl and 1 to 9', 'Give the selected soldiers that number'], ['Siege', '1 to 9', 'Select that group, twice to look at it'], ['Siege', 'Middle drag, or Alt and drag', 'Turn the view'], ['Siege', 'Right drag, nobody selected', 'Move the view'], ['Siege', 'Right drag, several selected', 'Lay out their front: where it stands, how wide and which way it looks'], ['Siege', 'Click the map', 'Look there. A right click sends the selected soldiers, and twice makes them run'], ['Siege', 'Place barrel, then a spot', 'The demolitionist sets his barrel down there. Right click or Esc calls it off'], ['Siege', 'Barracks, then right click', 'Move its flag, where new soldiers gather'],
  ['Replay', 'Space', 'Pause and play'], ['Replay', 'Left and Right', 'One frame, or one second on the time bar'], ['Replay', 'Page Up and Down', 'Ten seconds, on the time bar'], ['Replay', 'Home and End', 'Start and end, on the time bar'],
  ['Field guide', 'Left and Right', 'Page before and after'], ['Field guide', '/', 'Search the pages'], ['Field guide', 'Backspace', 'Back to the page you read before'], ['Field guide', 'H', 'Reset the view'], ['Field guide', 'Esc', 'Close the guide'],
];
const KEPT = new Set(['Space', 'Enter', 'Tab', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '?', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Process', 'Unidentified', 'End']);

type Press = { key: string; code: string; getModifierState?(k: string): boolean };
/** The one name of a key, with or without Shift. Letters go by what is printed on them, and by place when they are not Latin. */
export function nameOf(e: Press): string {
  if (e.code === 'Space') return 'Space'; if (/^(Digit|Numpad)\d$/.test(e.code) && !e.getModifierState?.('AltGraph') && (e.code[0] === 'D' || /\d/.test(e.key))) return e.code.at(-1)!;
  if (e.key.length > 1) return e.key; if (/^Key[A-Z]$/.test(e.code) && !/^[a-z]$/i.test(e.key)) return e.code[3]; return { _: '-', '+': '=' }[e.key] ?? e.key.toUpperCase();
}
export const keysOf = (k: Key, own: Own) => (own[k.id] === undefined ? k.keys : own[k.id] ? [own[k.id]] : []);
/** What a press means here. With `single` off, keys that print one character do nothing. */
export const meaning = (e: Press, where: Where, own: Own, single = true) => { const n = nameOf(e); return !single && n.length === 1 ? undefined : KEYS.find(k => k.in.includes(where) && keysOf(k, own).includes(n))?.id; };
const SHOWN: Record<string, string> = { PageUp: 'Page Up', PageDown: 'Page Down', Delete: 'Del' };
export const shown = (n: string) => SHOWN[n] ?? n;
/** How a key is written on a button. Anything that is not in the list is shown as it is. */
export const hint = (id: string | undefined, own: Own, single = true) => { const k = KEYS.find(x => x.id === id); if (!k) return id; const n = keysOf(k, own).find(x => single || x.length > 1); return n && pressed(k, n); };
/** Numbers alone pick groups of soldiers, so the army orders on them go with Shift. */
export const pressed = (k: Key, n: string) => (/^[1-9]$/.test(n) && k.id.startsWith('order') ? `Shift ${n}` : shown(n));
/** Why a key cannot be given to this action, or nothing when it can. */
export function clash(id: string, n: string, own: Own): string | null {
  if (KEPT.has(n)) return `${shown(n)} always does the same thing. Pick another key.`;
  const me = KEYS.find(k => k.id === id)!, other = KEYS.find(k => k.id !== id && k.in.some(w => me.in.includes(w)) && keysOf(k, own).includes(n)); return other ? `${shown(n)} is already “${other.name}”. Change that one first.` : null;
}
/** Only what makes sense, from a saved file. */
export const readOwn = (x: unknown): Own => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([id, n]) => typeof n === 'string' && n.length < 20 && !KEPT.has(n) && KEYS.some(k => k.id === id)));

export const typing = (el: Element) => !!el.closest('input,select,textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=slider]');
/** True when a button or a slider has the keyboard, so Enter and Space are its own. */
export const onControl = (el: Element) => !!el.closest('button, summary, a, input, select, textarea, [role=slider]');
/** Gives the keyboard to the yard, so arrows and Enter go on with the piece that was just chosen. */
export const toYard = () => document.querySelector<HTMLElement>('[data-yard]')?.focus({ preventScroll: true });
