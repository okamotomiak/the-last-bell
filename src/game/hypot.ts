// Math.hypot for two and three numbers. The browser's own takes any number of them and allocates for each call, which the drawing makes by the ten thousand.
// Step for step the same sum as V8's, so the last bit agrees as well: Math.sqrt(x * x + z * z) would not, and what is drawn would no longer be quite what it was. See tests/quick.test.ts.
export function hypot2(x: number, y: number) {
  x = Math.abs(x); y = Math.abs(y); const m = x > y ? x : y;
  if (!(m > 0 && m < Infinity) || x !== x || y !== y) return Math.hypot(x, y);
  const a = x / m, b = y / m; return Math.sqrt(a * a + b * b) * m;
}
export function hypot3(x: number, y: number, z: number) {
  x = Math.abs(x); y = Math.abs(y); z = Math.abs(z); const m = x > y ? x > z ? x : z : y > z ? y : z;
  if (!(m > 0 && m < Infinity) || x !== x || y !== y || z !== z) return Math.hypot(x, y, z);
  const a = x / m, b = y / m, c = z / m, s = a * a, t = b * b, p = s + t, lost = p - s - t; return Math.sqrt(p + (c * c - lost)) * m;
}
