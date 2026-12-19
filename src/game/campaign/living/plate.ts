// The feast master contains the same three table candles as the live set.
// Reproject the baked moth paths around the flames as the camera pushes in.
// This layer is silent and follows decoded frames (including pause and seek).
export function candlePlate(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  let paths: number[][][] | undefined;
  let previous = -1;
  const request = new AbortController();
  void fetch('/campaign/living/mothsPaths.json', { signal: request.signal })
    .then((r) => r.json())
    .then((data: [string, ...number[]][][]) => {
      paths = [0, 1, 2].map((i) => {
        const xs = data.map((row) => row[i][1]),
          ys = data.map((row) => row[i][2]);
        const center = (a: number[]) => (Math.max(...a) + Math.min(...a)) / 2;
        const x = center(xs),
          y = center(ys);
        return xs.map((v, j) => [(v - x) * 158, (ys[j] - y) * 115]);
      });
    })
    .catch(() => {});
  return {
    dispose: () => request.abort(),
    draw(seconds: number) {
      const frame = Math.floor(seconds * 24);
      if (!ctx || !paths || frame === previous) return;
      previous = frame;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (frame < 0 || frame >= 334) return;
      // A second, much more distant bank of candles slides behind Aldwyn.
      if (frame >= 156) {
        const u = (frame - 156) / 178;
        ctx.globalAlpha = 0.76 * Math.min(1, u * 9, (1 - u) * 9);
        const [dx, dy] = paths[0][Math.floor(u * (paths[0].length - 1))];
        ctx.save();
        ctx.translate(
          (0.35 - 0.204 * u - 0.1 * u * u) * canvas.width + dx * 0.72,
          (0.273 - 0.108 * u) * canvas.height - dy * 0.82 + 13 * Math.sin(seconds * 4),
        );
        ctx.rotate(0.53 * Math.sin(seconds * 4));
        ctx.fillStyle = '#ffdc9e';
        const span = 1.12 + 1.65 * Math.abs(Math.sin(26 * seconds));
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(side * span, 0, span, 1.48, -side * 0.56, 0, 2 * Math.PI);
          ctx.fill();
        }
        ctx.restore();
        return;
      }
      const u = frame / 156;
      ctx.globalAlpha = Math.min(0.87, frame / 10, (156 - frame) / 10);
      paths.forEach((track, i) => {
        const [x, y] = track[Math.floor(u * (track.length - 1))];
        // Normalized positions tracked on the 16:9 plate.
        const anchor = [0.2 - 0.19 * u, 0.38 - 0.079 * u, 0.8 + 0.19 * u][i];
        ctx.save();
        ctx.translate(anchor * canvas.width + x, 698 - 21 * u - y + 9 * Math.sin(seconds * 8 + i));
        ctx.rotate(0.64 * Math.sin(seconds * 5 + 2 * i));
        ctx.fillStyle = i === 1 ? '#dfad68' : '#ffe5a8';
        ctx.shadowColor = '#48270b';
        ctx.shadowBlur = 2;
        for (const side of [-1, 1]) {
          const span = 1.6 + 2.9 * Math.abs(Math.cos(seconds * 24 + i));
          ctx.beginPath();
          ctx.ellipse(side * span, 0, span, 2.4, side * -0.42, 0, 2 * Math.PI);
          ctx.fill();
        }
        ctx.restore();
      });
    },
  };
}
