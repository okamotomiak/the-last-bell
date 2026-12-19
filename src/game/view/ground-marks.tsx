'use client';
// While the ground is being shaped: an outline round every rock, the picked one in ochre.
import { useMemo } from 'react';
import * as THREE from 'three';
import { useGame } from '../store.ts';

const UNIT = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
export function GroundMarks() {
  const ground = useGame(g => g.ground), rocks = useGame(g => g.siege.rocks);
  const mats = useMemo(() => [new THREE.LineBasicMaterial({ color: '#fff2d7', transparent: true, opacity: 0.45, depthTest: false }), new THREE.LineBasicMaterial({ color: '#efb961', depthTest: false })], []);
  if (!ground) return null;
  return <>{rocks.map((b, i) => <lineSegments key={i} geometry={UNIT} material={mats[i === ground.pick ? 1 : 0]} position={b.c} scale={[b.h[0] * 2 + 0.04, b.h[1] * 2 + 0.04, b.h[2] * 2 + 0.04]} renderOrder={10} />)}</>;
}
