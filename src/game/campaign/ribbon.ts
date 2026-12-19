// Screen-space centres and half-extents in CSS pixels. Let a banner move
// around its standard before sacrificing another clickable destination.
export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function placeRibbon(pin: Bounds, width: number, w: number, h: number, taken: Bounds[]) {
  const height = 19;
  const gap = 4;
  const mid = Math.max(width + gap, Math.min(pin.x, w - width - gap));
  const side = pin.width + width + gap;
  const rise = pin.height + height + gap;
  for (const [x, y] of [
    [mid, pin.y - rise],
    [mid, pin.y + rise],
    [pin.x + side, pin.y],
    [pin.x - side, pin.y],
    [pin.x + side, pin.y - rise],
    [pin.x - side, pin.y - rise],
  ]) {
    if (x - width < 0 || x + width > w || y - height < 0 || y + height > h) continue;
    if (taken.every((b) => Math.abs(b.x - x) >= width + b.width || Math.abs(b.y - y) >= height + b.height))
      return { x, y, width, height };
  }
  // The same title remains in the mission brief and destination selector
  // when the player has zoomed the entire route into a very small area.
  return null;
}
