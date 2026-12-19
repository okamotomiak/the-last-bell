import { Vector3 } from 'three';

// Hysteresis keeps a planted or trembling foot from producing a second splash.
// Store the world position at impact so a departing hoof leaves its ring behind.
export function contacts({ cast, steed }) {
  const feet = [];
  const add = (bone, hoof) => feet.push({ bone, hoof, point: new Vector3(), raised: false });
  for (const person of Object.values(cast)) {
    const bones = person.performanceRig?.b;
    if (bones && person.visible) for (const index of [5, 9]) if (bones[index]) add(bones[index], false);
  }
  if (steed?.root.visible) for (const hoof of steed.hooves) add(hoof, true);
  let previous = -Infinity,
    events = [];
  return (frame) => {
    if (frame === previous) return events;
    if (frame < previous || frame - previous > 9) {
      events = [];
      for (const foot of feet) foot.raised = false;
    }
    previous = frame;
    events = events.filter((e) => frame - e[0] < 26);
    for (const foot of feet) {
      const { bone, hoof, point } = foot,
        height = hoof ? 0.198 : 0.092;
      if (hoof) bone.getWorldPosition(point);
      else bone.localToWorld(point.set(0, -0.224, 0.039));
      if (point.y > height + 0.012) foot.raised = true;
      if (foot.raised && point.y < height) {
        foot.raised = false;
        events.push([frame, point.x - (hoof ? 0.043 : 0.005), point.z, hoof ? 1 : 0.78]);
      }
    }
    return events;
  };
}
