'use client';
import { useEffect, useRef, useState } from 'react';
import { controlHint } from './designHints.ts';

function explain(el: Element) {
  const label =
    el.getAttribute('aria-label') || el.getAttribute('data-label') || el.textContent?.trim().replace(/\s+/g, ' ') || '';
  let text = el.getAttribute('aria-description') || controlHint(label);
  if (el.closest('.bench-log')) text = 'Jump to this event in the test recording.';
  if (el.closest('.bench-lessons')) text = el.querySelector('small')?.textContent || text;
  if (el.closest('.bench-file') && label === 'Edit') text = 'Open a copy of the saved design on the grid.';
  if (el.closest('.stress-scale') && label === 'Live') text = 'Show the current load as the test runs.';
  if (label === 'Remove' && el.closest('.bench-track')) text = 'Take this section out and reconnect the remaining track.';
  if (label === 'Up' && el.closest('.track-grade'))
    text = 'Slope this rail section uphill. A cart needs enough speed to climb it.';
  if (el.closest('.bench-tabs') && label === 'Post height') text = 'Set the height, diameter and ground fixing for new posts.';
  if (el.matches(':disabled') && !el.getAttribute('aria-description')) {
    if (['Save', 'Gravity only', 'Test with raider', 'Place here', 'Place in yard'].includes(label))
      text = el.closest('main')?.querySelector('[data-test].bench-foot')
        ? 'Return to Edit first.'
        : 'Place a part on the grid first.';
    if (label === 'Undo' || label === 'Redo') text = 'No change to ' + label.toLowerCase() + ' yet.';
  }
  return { label, text };
}

// A single delegate covers the palette, inspector and transient replay controls.
// Use the active dialog as the host so its top layer never hides the tip.
export function BenchHelp() {
  const button = useRef<HTMLButtonElement>(null);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const toggle = button.current!,
      root = toggle.closest('main')!;
    const tip = document.createElement('div');
    tip.className = 'bench-hint';
    tip.id = 'designer-tooltip';
    tip.setAttribute('role', 'tooltip');
    const heading = document.createElement('strong'),
      detail = document.createElement('span');
    tip.append(heading, detail);
    let timer = 0,
      current: Element | null = null;
    function clear() {
      window.clearTimeout(timer);
      if (current?.getAttribute('aria-describedby') === tip.id) current.removeAttribute('aria-describedby');
      current = null;
      tip.remove();
    }
    function present(el: Element, delay = 0) {
      if (el === current) return;
      clear();
      const { label, text } = explain(el);
      if (!text) return;
      current = el;
      const draw = () => {
        if (!el.isConnected || el !== current) return;
        heading.textContent = label;
        detail.textContent = text;
        (el.closest('dialog') || root).append(tip);
        if (!el.hasAttribute('aria-describedby')) el.setAttribute('aria-describedby', tip.id);
        const r = el.getBoundingClientRect(),
          w = tip.offsetWidth,
          h = tip.offsetHeight;
        const clamp = (n: number, max: number) => Math.max(8, Math.min(max - 8, n));
        const pane = el.closest('.bench-rack,.bench-zoom');
        const left = pane && pane.getBoundingClientRect().left > w + 20;
        const x = left ? pane.getBoundingClientRect().left - w - 10 : r.left + (r.width - w) / 2;
        const y = left ? r.top + (r.height - h) / 2 : r.bottom + h + 12 < innerHeight ? r.bottom + 8 : r.top - h - 8;
        tip.style.left = clamp(x, innerWidth - w) + 'px';
        tip.style.top = clamp(y, innerHeight - h) + 'px';
      };
      if (delay) timer = window.setTimeout(draw, delay);
      else draw();
    }
    const target = (e: Event) =>
      e.target instanceof Element
        ? e.target.closest('button,.bench-check,.bench-joint,select,input:not([type="checkbox"]),summary,[data-label]')
        : null;
    const hover = (e: PointerEvent) => {
      if (reading || e.buttons || e.pointerType === 'touch') return;
      const el = target(e);
      if (el) present(el, 360);
      else clear();
    };
    const leave = (e: PointerEvent) => {
      if (!reading && current && !(e.relatedTarget instanceof Node && current.contains(e.relatedTarget))) clear();
    };
    const focus = (e: FocusEvent) => {
      const el = target(e);
      if (el && e.target instanceof Element && e.target.matches(':focus-visible') && !el.matches('input[type=text]')) present(el);
    };
    const explainOnly = (e: Event) => {
      const el = target(e);
      if (reading && el !== toggle) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        if (el) present(el);
        else clear();
      } else clear();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (reading || tip.isConnected)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        clear();
        setReading(false);
      } else if (reading && !['Tab', 'Shift'].includes(e.key)) {
        // Do not let workshop shortcuts place a part or start a test in help mode.
        if (e.key === 'Enter' || e.key === ' ') {
          const el = target(e);
          if (el === toggle) return;
          if (el) present(el);
        }
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    root.addEventListener('pointerover', hover);
    root.addEventListener('pointerout', leave);
    root.addEventListener('focusin', focus);
    root.addEventListener('focusout', clear);
    root.addEventListener('change', clear);
    root.addEventListener('pointerdown', explainOnly, true);
    root.addEventListener('click', explainOnly, true);
    root.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    window.addEventListener('keydown', escape, true);
    return () => {
      clear();
      root.removeEventListener('pointerover', hover);
      root.removeEventListener('pointerout', leave);
      root.removeEventListener('focusin', focus);
      root.removeEventListener('focusout', clear);
      root.removeEventListener('change', clear);
      root.removeEventListener('pointerdown', explainOnly, true);
      root.removeEventListener('click', explainOnly, true);
      root.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
      window.removeEventListener('keydown', escape, true);
    };
  }, [reading]);
  return (
    <>
      {reading && (
        <span className="bench-reading" role="status">
          Tap a control for help. Tap ? to finish.
        </span>
      )}
      <button
        type="button"
        ref={button}
        className="btn"
        aria-label="Designer help"
        aria-pressed={reading}
        onClick={() => setReading(!reading)}
      >
        ?
      </button>
    </>
  );
}
