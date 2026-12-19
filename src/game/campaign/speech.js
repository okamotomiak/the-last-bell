import tracks from './speech.json' with { type: 'json' };

// Seconds since the cut, including the quarter-second audio lead baked into
// each take. Use the dialogue clock so pauses and seeks are sample stable.
export function speechPose(cue, elapsed) {
  const track = tracks[cue.voice];
  if (!Array.isArray(track) || !Number.isFinite(elapsed)) return null;
  const position = Math.max(0, elapsed * 24);
  const index = Math.floor(position);
  const a = track[index];
  if (!a) return [0, 0, 0, 0, 0];
  const b = track[index + 1] ?? a;
  return a.map((v, j) => (v + (b[j] - v) * (position - index)) / 100);
}
