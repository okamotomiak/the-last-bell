// Counting people in a panel: with − and +, and by typing.
/** Where a press on − or + leads. Shift takes the larger step, and it stops at none and at the most there can be. */
export const stepped = (value: number, way: -1 | 1, max: number, step = 1) => way < 0 ? Math.max(0, value - step) : Math.max(value, Math.min(max, value + step));
/** What was typed, as a number there can be. Anything that is no number leaves it as it was. */
export const typed = (text: string, value: number, max: number) => { const t = text.trim(); return /^\d+$/.test(t) ? Math.min(Math.max(0, max), +t) : value; };
