// The address and Settings controls are used by the local review build only.
// The renderer reads the same choices without subscribing on every frame.
export const choices = ['Placement details', 'Wall extension', 'Squad orders', 'Injury markers', 'Breaks', 'Fire'] as const;
// Inspector cost, snap and copy, bottom orders, pinned wounds, low debris, localized fire.
export const defaults = 'BBABBB';
const query = process.env.NODE_ENV === 'development' && typeof location !== 'undefined'
  ? new URLSearchParams(location.search).get('trial') : '';
let current = query && /^[AB]{6}$/.test(query) ? query : defaults;
export const treatment = (index: number) => process.env.NODE_ENV === 'development' ? current[index] !== defaults[index] : false;
export const trialCode = () => current;
export function switchTrial(index: number, letter: string) {
  if (process.env.NODE_ENV !== 'development') return;
  current = current.slice(0, index) + letter + current.slice(index + 1);
  const url = new URL(location.href);
  url.searchParams.set('trial', current);
  history.replaceState(history.state, '', url);
}
