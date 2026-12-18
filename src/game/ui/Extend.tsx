'use client';
import { useEffect, useRef, useState } from 'react';
import { aabbHalf, obb, SPEC, type Piece } from '../../sim/model.ts';
import { place } from '../editing.ts';
import { extendible, extension } from '../extension.ts';
import { useGame } from '../store.ts';
import { treatment } from '../trials.ts';
import { onScreen } from '../view/camera.tsx';
import { onCourse } from '../view/editor.tsx';
import { live } from '../view/live.ts';
import { usePick, useScenario } from './bits.tsx';

export function Extend() {
  const { bp, tool, sel, dialog } = usePick('bp', 'tool', 'sel', 'dialog');
  const p = bp.pieces.find(p => p.id === sel);
  return !dialog && treatment(1) && tool === 'select' && p && extendible(p)
    ? <Handle key={p.id} anchor={p} /> : null;
}

function Handle({ anchor }: { anchor: Piece }) {
  const { bp, sv, fastenWith, set } = usePick('bp', 'sv', 'fastenWith', 'set'), sc = useScenario();
  const handle = useRef<HTMLButtonElement>(null), drag = useRef<[number, number] | null>(null);
  const work = useRef<ReturnType<typeof extension>>(null);
  const [length, show] = useState(0);
  const height = anchor.y + aabbHalf(obb(anchor))[1];
  useEffect(() => {
    const el = handle.current!;
    let frame = 0;
    const position = () => {
      const p = onScreen([anchor.x, height, anchor.z]);
      if (p) { el.style.left = p[0] * 100 + '%'; el.style.top = p[1] * 100 + '%'; }
      frame = requestAnimationFrame(position);
    };
    position();
    return () => {
      cancelAnimationFrame(frame);
      if (work.current && live.ghosts === work.current.run) { live.ghosts = []; set({ tag: null }); }
      work.current = drag.current = null;
    };
  }, [anchor, bp, height, set]);
  const update = (dx: number, dz: number) => {
    if (useGame.getState().toast?.startsWith('Piece ')) set({toast:null});
    const next = extension(anchor, dx, dz, bp, sc, fastenWith, sv);
    work.current = next;
    live.ghosts = next?.run ?? [];
    set({ tag: next?.tag ?? null });
    show(next?.run.length ?? 0);
  };
  const pitch = SPEC[anchor.kind].pitch;
  const finish = () => {
    const next = work.current, g = useGame.getState();
    if (next && !next.tag.error && g.bp === bp) g.edit(place(next.run, sc, fastenWith));
    else if (next?.tag.error) g.say(next.tag.error);
    update(0, 0);
  };
  return <>
    <button type="button" className="extend" ref={handle} aria-label="Extend wall" title="Drag to extend, or use arrow keys and Enter"
      onPointerDown={e => { drag.current = [e.clientX,e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={e => {
        if (!drag.current) return;
        const a = onCourse(...drag.current, height), b = onCourse(e.clientX,e.clientY,height);
        if (a && b) update(b.x - a.x, b.z - a.z);
      }}
      onPointerUp={() => { drag.current = null; if (work.current) finish(); }}
      onPointerCancel={() => { drag.current = null; update(0,0); }}
      onKeyDown={e => {
        if (e.key === 'Escape') { e.stopPropagation(); update(0,0); return; }
        if (!e.key.startsWith('Arrow')) return;
        e.preventDefault();
        const old = work.current?.run.at(-1)?.piece ?? anchor;
        const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
        const z = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
        update(x ? old.x-anchor.x+x*pitch : 0, z ? old.z-anchor.z+z*pitch : 0);
      }}
      onClick={e => { if (!e.detail) length ? finish() : update(pitch,0); }}>↔</button>
    {length > 0 && <output className="extension-note panel">{work.current?.tag.error || `Extend by ${length}`}</output>}
  </>;
}
