/** ?layout: drag, resize and annotate HUD pieces, then copy the changes for Claude to turn into CSS. */
export type Tweak = { path: string; dx: number; dy: number; w?: number; h?: number; note?: string; label: string };
type El = { tagName: string; id?: string; classList: Iterable<string>; parentElement: El | null; children: ArrayLike<El> };

/** A CSS path that finds the same element after a reload: id, else tag.classes with :nth-of-type when siblings clash. */
export function pathOf(el: El): string {
  const parts: string[] = [];
  for (let e: El | null = el; e && e.tagName !== 'BODY' && e.tagName !== 'HTML'; e = e.parentElement) {
    if (e.id) { parts.unshift('#' + e.id); break; }
    const tag = e.tagName.toLowerCase(), cls = [...e.classList].filter(c => /^[a-z][\w-]*$/i.test(c)).map(c => '.' + c).join('');
    const same = e.parentElement ? Array.from(e.parentElement.children).filter(s => s.tagName === e!.tagName) : [];
    parts.unshift(tag + cls + (same.length > 1 ? `:nth-of-type(${same.indexOf(e) + 1})` : ''));
  }
  return parts.join(' > ');
}

/** What gets copied: only pieces that moved, resized or carry a note. */
export const report = (screen: string, tweaks: Tweak[]) => JSON.stringify({
  screen, viewport: typeof innerWidth === 'number' ? [innerWidth, innerHeight] : undefined,
  changes: tweaks.filter(t => t.dx || t.dy || t.w || t.h || t.note),
}, null, 1);
