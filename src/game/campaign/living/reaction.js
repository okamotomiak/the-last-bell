// Latch a flush at the first crossing, even when the visitor subsequently leaves.
// Use scene seconds and interpolate the crossing so a slow frame cannot delay it.
export function approach(radius) {
  let previous, start;
  return (time, distance) => {
    if (previous && time < previous.time) {
      previous = undefined;
      if (time < start) start = undefined;
    }
    if (start === undefined && distance <= radius) {
      start =
        previous && Number.isFinite(previous.distance) && previous.distance > radius
          ? previous.time + ((time - previous.time) * (previous.distance - radius)) / (previous.distance - distance)
          : time;
    }
    previous = { time, distance };
    return start === undefined ? -Infinity : time - start;
  };
}
