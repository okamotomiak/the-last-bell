'use client';
// The 3D view. Reads the blueprint being built or a Recording, never the simulation. Parts live in view/.
import { Canvas } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { Scenario } from '../sim/model.ts';
import { presetOf, useGame } from './store.ts';
import { CameraRig } from './view/camera.tsx';
import { useBrush } from './rebuildBrush.ts';
import { BrushPointer } from './view/BrushPointer.tsx';
import { Pointer } from './view/editor.tsx';
import { GroundMarks } from './view/ground-marks.tsx';
import { Stage } from './view/stage.tsx';

export default function Scene({ scenario, children }: { scenario: Scenario; children?: ReactNode }) {
  const brushing = useBrush(b => !!b.brush);
  const high = useGame(s => ['high', 'ultra'].includes(presetOf(s))), tags = useRef<HTMLDivElement>(null), hidden = useGame(s => s.screen) === 'title'; // the bell tower covers the yard, so it rests
  // nothing of it is built, or fetched, until somebody goes there for the first time
  // or until the title has been looked at for a while on a machine with memory to spare: then it is got ready behind it, never drawn, and rests once it is complete
  const behind = useGame(s => s.behind), [met, meet] = useState(!hidden); if (!met && (!hidden || behind !== 'none')) meet(true);
  useEffect(() => () => useGame.setState({ behind: 'none' }), []); // what was got ready goes with it
  return (
    <div data-yard tabIndex={0} role="application" aria-label="The yard. Arrows move the piece in hand, Enter puts it down, question mark lists the keys." className="yardview absolute inset-0 overflow-hidden touch-none">
      {met && <Canvas frameloop={hidden && behind !== 'begun' ? 'never' : 'always'} shadows={{ type: THREE.PCFShadowMap }} dpr={[1, high ? 1.75 : 1.5]} style={{ touchAction: 'none' }} gl={{ powerPreference: 'high-performance', antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} camera={{ fov: 40, near: 0.15, far: 900, position: [3.6, 9.4, 14.2] }} aria-label="Courtyard view">
        <CameraRig s={scenario} />
        <Stage s={scenario} labels={tags} />
        {brushing ? <BrushPointer /> : <Pointer s={scenario} />}
        <GroundMarks />
        {children}
      </Canvas>}
      <div className="vignette" aria-hidden />
      <div ref={tags} className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden />
    </div>
  );
}
