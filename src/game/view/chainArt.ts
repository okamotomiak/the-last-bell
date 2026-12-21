import { Color, InstancedMesh, Matrix4, Quaternion, TorusGeometry, Vector3 } from 'three';
const Y = new Vector3(0, 1, 0),
  q = new Quaternion(),
  mat = new Matrix4(),
  scale = new Vector3(),
  color = new Color();
// A chain is drawn as iron links, each turned a quarter from the last and
// threaded through it. Only the line itself: pulley parts and knots keep
// their own shapes.
const LINK = 0.065,
  linkAt = new Vector3(),
  linkDir = new Vector3(),
  linkQ = new Quaternion(),
  quarter = new Quaternion().setFromAxisAngle(Y, Math.PI / 2),
  shape = new TorusGeometry(0.028, 0.009, 5, 10).scale(1, 1.6, 1);
export function chainOf(mesh: InstancedMesh, rope: (a: Vector3, b: Vector3, w: number, c: string) => void) {
  let next = 0,
    n = 0;
  return (a: Vector3, b: Vector3, w: number, c: string) => {
    if (w !== 0.054) return rope(a, b, w, c);
    const length = linkDir.subVectors(b, a).length();
    if (length < 0.001) return;
    linkQ.setFromUnitVectors(Y, linkDir.divideScalar(length));
    for (; next < length; next += LINK) {
      // Very long runs can exhaust the link pool. Keep the rest visible.
      if (mesh.count >= mesh.instanceMatrix.count) {
        next = 0;
        return rope(a, b, w, c);
      }
      mat.compose(
        linkAt.copy(a).addScaledVector(linkDir, next),
        n++ % 2 ? q.copy(linkQ).multiply(quarter) : linkQ,
        scale.set(1, 1, 1),
      );
      mesh.setMatrixAt(mesh.count, mat);
      mesh.setColorAt(mesh.count++, color.set(c));
    }
    next -= length;
  };
}
export const linkShape = shape;
