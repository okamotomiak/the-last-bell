import { Vector3 } from 'three';

// Short inserts inside the existing edit. The director keeps the cast,
// dialogue and camera path running behind each cut, even on a seek.
const shots = {
  '14b0-0': [['shelter', 1.55, 3.95, [-1.16, 0.65, 2.67], [-1.82, 0.22, 0.61], 34, [-1.39, 0.57, 2.59]]],
  '11e0-3': [
    ['track', 2.14, 6.14, [-0.79, 0.73, 3.27], [-1.63, 0.4, 0.76], 37, [-0.48, 0.69, 3.08], [-1.29, 0.4, 0.6]],
  ],
  '11e1-2': [
    ['lantern', 0.55, 3.04, [0.01, 1.68, 2.94], [-1.4, 1.61, -0.64], 35, [0.04, 1.69, 2.67], [-0.55, 1.39, -0.18]],
  ],
  '2b0-0': [['millFish', 0.94, 3.18, [-20.15, 0.58, 20.75], [-20.33, 0.17, 18.98], 32, [-20.53, 0.46, 20.72]]],
  '5b0-1': [['abbeyBee', 1.78, 5.4, [-35.92, 2.24, 4.59], [-36.225, 2.13, 4.52], 31, [-35.9, 2.22, 4.5]]],
  '1b0-0': [['toll', 0.92, 3.76, [-1.08, 6.06, 20.12], [0, 5.59, 18.02], 44, [-0.49, 5.95, 20.14], [0, 5.83, 18.02]]],
  '4b0-0': [['water', 0.72, 3.58, [-36.91, 0.55, -3.41], [-37.89, 0.13, -5.29], 31, [-37.22, 0.54, -3.47]]],
  '4e1-1': [
    [
      'lights',
      0.88,
      4.15,
      [-36.94, 0.87, -6.07],
      [-37.81, 0.41, -2.68],
      35,
      [-36.41, 0.81, -6.23],
      [-37.43, 0.41, -2.47],
    ],
  ],
  '7b1-0': [
    ['stair', 0.6, 2.68, [-4.72, 3.82, 1.74], [-2.65, 3.12, -2.26], 33, [-4.84, 3.94, 1.25], [-2.65, 3.3, -2.21]],
  ],
  '9e0-10': [
    ['shade', 2.02, 3.25, [1.46, 4.34, 2.74], [-0.29, 0.57, -0.7], 41, [1.78, 4.15, 2.86]],
    ['flock', 3.25, 6.98, [-1.99, 3.32, 3.65], [0.74, 5.59, -7.95], 47, [-1.79, 3.58, 3.18], [1.47, 7.59, -8.45]],
  ],
  '13b1-0': [['keep', 0.84, 3.74, [-2.35, 1.68, 9.55], [0.5, 6.18, -3], 59, [-1.81, 1.54, 8.28], [0.18, 3.44, -3]]],
  '13e2-0': [
    [
      'honey',
      0.86,
      3.46,
      [-2.45, 0.413, 0.195],
      [-2.428, 0.34, -0.146],
      26,
      [-2.36, 0.396, 0.199],
      [-2.42, 0.34, -0.146],
    ],
    ['wings', 6.55, 10.46, [0.02, 1.49, -0.29], [-0.31, 1.19, -0.78], 32, [-0.2, 1.42, -0.24]],
  ],
};

export function insert(id, t, available, camera) {
  const shot = shots[id]?.find(([key, start, end]) => t >= start && t < end && available(key));
  if (!shot) return;
  const [, start, end, from, aim, fov, to, target = aim] = shot;
  const u = (t - start) / (end - start);
  const point = new Vector3().fromArray(aim).lerp(new Vector3().fromArray(target), u);
  camera.position.fromArray(from).lerp(new Vector3().fromArray(to), u);
  camera.lookAt(point);
  camera.near = 0.006;
  camera.fov = fov * (camera.aspect < 1 ? 1.28 : 1);
  camera.updateProjectionMatrix();
  return camera.position.distanceTo(point);
}
