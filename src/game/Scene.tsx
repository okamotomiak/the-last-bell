'use client';
// The 3D view. Reads the blueprint being built or a Recording, never the simulation. Parts live in view/.
import { Canvas } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import type { Scenario } from '../sim/model.ts';
import { useGame } from './store.ts';
import { CameraRig } from './view/camera.tsx';
import { Pointer } from './view/editor.tsx';
import { GroundMarks } from './view/ground-marks.tsx';
import { Stage } from './view/stage.tsx';

export default function Scene({ scenario, children }: { scenario: Scenario; children?: ReactNode }) {
  const practice = useGame(s => !!s.practice);
  const high = useGame(s => s.quality) === 'high', tags = useRef<HTMLDivElement>(null);
  return (
    <div data-yard tabIndex={practice ? -1 : 0} aria-hidden={practice} role="application" aria-label="The yard. Arrows move the piece in hand, Enter puts it down, question mark lists the keys." className="yardview absolute inset-0 overflow-hidden touch-none">
      <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={[1, high ? 1.75 : 1.5]} style={{ touchAction: 'none' }} gl={{ powerPreference: 'high-performance', antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} camera={{ fov: 40, near: 0.15, far: 900, position: [3.6, 9.4, 14.2] }} aria-label="Courtyard view">
        <CameraRig s={scenario} />
        <Stage s={scenario} labels={tags} />
        {!practice && <Pointer s={scenario} />}
        <GroundMarks />
        {children}
      </Canvas>
      <div className="vignette" aria-hidden />
      <div ref={tags} className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden />
    </div>
  );
}
