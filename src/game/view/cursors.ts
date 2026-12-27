// What the mouse pointer looks like over the battle with soldiers selected, so a right click holds no surprises.
export type Sign = '' | 'pick' | 'go' | 'attack' | 'charge' | 'aim';
const INK = '#1d1712', drawn = (body: string, x: number, y: number, or: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`)}") ${x} ${y}, ${or}`;
// the point of the blade is what points
const SWORD = '<path d="M2 2 L7.5 3.2 L20.6 16.3 L16.3 20.6 L3.2 7.5 Z" fill="#f0e9dc"/><path d="M4.5 4.5 L17.5 17.5" stroke-width="1" fill="none"/><path d="M22.8 13.6 L24.6 15.4 L15.4 24.6 L13.6 22.8 Z" fill="#d9a441"/><path d="M20.4 18.6 L26.6 24.8 L24.8 26.6 L18.6 20.4 Z" fill="#8a4b2a"/><circle cx="27" cy="27" r="2.6" fill="#d9a441"/>';
const RING = '<path d="M27.5 9.5 A11 11 0 0 0 21 3.5 M4 22 A11 11 0 0 0 9.5 27.8" fill="none" stroke="#d2542f" stroke-width="2.6"/>';
const BOOT = '<path d="M11 3 L20 3 L19.6 15 Q20 18 24 19.4 Q29 21 29 25 L10.6 25 Q9.4 20 10.6 14 Z" fill="#a9683c"/><path d="M10.6 6.6 L20 6.6" stroke-width="1.3" fill="none"/><path d="M10.6 25 L29 25 L29 28 L19 28 L18 26.6 L16 28 L10.6 28 Z" fill="#5d3820"/><path d="M2 27 L8 27 M4 22 L8 22" stroke="#f0e9dc" stroke-width="2.2"/>';
export const POINTER: Record<Sign, string> = { '': '', pick: 'pointer', go: drawn(BOOT, 15, 27, 'move'), attack: drawn(SWORD, 2, 2, 'crosshair'), charge: drawn(SWORD + RING, 2, 2, 'crosshair'), aim: 'crosshair' };
