import * as T from 'three';

// The six planted soles from Varen's walk to the bell, sampled on the
// campaign rig at 24 fps. Store them in set coordinates so shots after the
// walk can reconstruct impressions without having played the approach.
const steps = [
  [46, -2.312, 1.093],
  [73, -2.112, 1.099],
  [96, -1.631, 0.651],
  [118, -1.428, 0.671],
  [143, -0.948, 0.221],
  [178, -0.743, 0.247],
];
export function campTracks(root, id) {
  const line = Number(id.split('-')[1]);
  if (line < 3) return;
  const shape = new T.Shape();
  shape.moveTo(-0.047, -0.121);
  shape.quadraticCurveTo(-0.075, -0.054, -0.046, -0.018);
  shape.bezierCurveTo(-0.043, 0.014, -0.098, 0.139, -0.012, 0.155);
  shape.bezierCurveTo(0.068, 0.16, 0.064, 0.092, 0.05, 0.005);
  shape.lineTo(0.048, -0.118);
  shape.quadraticCurveTo(0, -0.141, -0.047, -0.121);
  const soles = new T.InstancedMesh(
    new T.ShapeGeometry(shape, 5),
    new T.MeshBasicMaterial({
      color: 0x20130b,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    steps.length,
  );
  const pose = new T.Object3D();
  steps.forEach(([, x, z], i) => {
    pose.rotation.set(-Math.PI / 2, -1.02 + (i % 2 ? 0.13 : -0.12), 0, 'YXZ');
    pose.position.set(x, 0.002, z);
    pose.updateMatrix();
    soles.setMatrixAt(i, pose.matrix);
  });
  soles.frustumCulled = false;
  root.add(soles);
  return (frame) => {
    soles.count = line > 3 ? steps.length : steps.filter(([at]) => at <= frame).length;
  };
}
