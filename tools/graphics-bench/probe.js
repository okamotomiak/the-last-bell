// Runs in the page before the game. Holds the clock, so every branch draws the same moments, and counts what reaches WebGL.
(() => {
  const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance); let q = [], c = null; const P = window.__probe = { free: true, now };
  window.requestAnimationFrame = f => { if (P.free) return raf(f); q.push(f); return q.length + 1e6; };
  performance.now = () => c ?? now();
  P.tick = (ms = 1000 / 60) => { c = (c ?? now()) + ms; const l = q; q = []; for (const f of l) f(c); };
  const W = WebGL2RenderingContext.prototype, T = P.n = { calls: 0, tris: 0, by: {}, tex: 0, buf: 0, programs: 0, upload: 0 };
  P.zero = () => { T.calls = T.tris = T.upload = 0; T.by = {}; };
  const wrap = (k, f) => { const o = W[k]; W[k] = function (...a) { f.call(this, a); return o.apply(this, a); }; };
  let vp = ''; wrap('viewport', a => { vp = a[2] + 'x' + a[3]; });
  const draw = (mode, n, k = 1) => { const t = mode === 4 ? n / 3 * k : mode === 5 || mode === 6 ? (n - 2) * k : 0; T.calls++; T.tris += t; const b = T.by[vp] ??= [0, 0]; b[0]++; b[1] += t; };
  wrap('drawElements', a => draw(a[0], a[1])); wrap('drawArrays', a => draw(a[0], a[2])); wrap('drawElementsInstanced', a => draw(a[0], a[1], a[4])); wrap('drawArraysInstanced', a => draw(a[0], a[2], a[3]));
  wrap('linkProgram', () => { T.programs++; });
  // memory: what each texture, renderbuffer and buffer was given
  const SIZE = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822E: 4, 0x8230: 8, 0x822F: 4, 0x8C3A: 4, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x81A5: 2, 0x8CAD: 8, 0x1908: 4, 0x1907: 3, 0x8051: 3, 0x8C41: 3, 0x9278: 1, 0x9279: 1, 0x9274: .5, 0x8E8C: 1, 0x8E8D: 1, 0x83F3: 1, 0x83F1: .5, 0x93B0: 1, 0x93D0: 1 };
  // by canvas, as each has its own bindings, and takes all it holds with it when it is given up
  const held = new WeakMap(), ctx = new WeakMap(), on = gl => { let s = ctx.get(gl); if (!s) { ctx.set(gl, s = { unit: 0, tex: {}, bufs: {}, rb: null, sum: { tex: 0, buf: 0 } }); gl.canvas.addEventListener?.('webglcontextlost', () => { T.tex -= s.sum.tex; T.buf -= s.sum.buf; s.sum = { tex: 0, buf: 0 }; ctx.delete(gl); }); } return s; };
  const own = (gl, o, bytes, kind) => { if (!o) return; const more = bytes - (held.get(o)?.[0] ?? 0); T[kind] += more; on(gl).sum[kind] += more; held.set(o, [bytes, kind]); }, drop = (gl, o) => { const h = o && ctx.has(gl) && held.get(o); if (h) { T[h[1]] -= h[0]; on(gl).sum[h[1]] -= h[0]; held.delete(o); } };
  wrap('activeTexture', function (a) { on(this).unit = a[0]; }); wrap('bindTexture', function (a) { const s = on(this); s.tex[s.unit + ':' + a[0]] = a[1]; }); wrap('bindRenderbuffer', function (a) { on(this).rb = a[1]; }); wrap('bindBuffer', function (a) { on(this).bufs[a[0]] = a[1]; });
  const mips = n => { let s = 0; for (let i = 0; i < n; i++) s += 1 / 4 ** i; return s; }, at = (gl, t) => { const s = on(gl); return s.tex[s.unit + ':' + (t >= 0x8515 && t <= 0x851A ? 0x8513 : t)]; };
  wrap('texStorage2D', function (a) { own(this, at(this, a[0]), a[3] * a[4] * (SIZE[a[2]] ?? 4) * mips(a[1]) * (a[0] === 0x8513 ? 6 : 1), 'tex'); }); wrap('texStorage3D', function (a) { own(this, at(this, a[0]), a[3] * a[4] * a[5] * (SIZE[a[2]] ?? 4) * mips(a[1]), 'tex'); });
  wrap('texImage2D', function (a) { if (a[1] === 0 && a.length > 6) own(this, at(this, a[0]), a[3] * a[4] * (SIZE[a[2]] ?? 4), 'tex'); }); wrap('renderbufferStorage', function (a) { own(this, on(this).rb, a[2] * a[3] * (SIZE[a[1]] ?? 4), 'tex'); }); wrap('renderbufferStorageMultisample', function (a) { own(this, on(this).rb, a[1] * a[3] * a[4] * (SIZE[a[2]] ?? 4), 'tex'); });
  wrap('bufferData', function (a) { const n = typeof a[1] === 'number' ? a[1] : a[1]?.byteLength ?? 0; own(this, on(this).bufs[a[0]], n, 'buf'); T.upload += typeof a[1] === 'number' ? 0 : n; }); wrap('bufferSubData', a => { T.upload += a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : a[2]?.byteLength ?? 0; });
  wrap('deleteTexture', function (a) { drop(this, a[0]); }); wrap('deleteBuffer', function (a) { drop(this, a[0]); }); wrap('deleteRenderbuffer', function (a) { drop(this, a[0]); });
  wrap('texSubImage2D', a => { const d = a.at(-1); if (ArrayBuffer.isView(d)) T.upload += d.byteLength; });
  // whoever draws the yard, and from where: the game's own camera is held to the benchmark's
  window.__THREE_DEVTOOLS__ = new EventTarget(); window.__THREE_DEVTOOLS__.addEventListener('observe', e => { const g = e.detail; if (!g?.isWebGLRenderer) return; const r = g.render; g.render = function (s, cam) { if (cam?.isPerspectiveCamera && s?.children?.length > 2 && !this.__side) { P.gl = this; P.camera = cam; P.scene = s; P.first ??= now(); if (P.view && !cam.__held) { cam.__held = true; const o = cam.updateMatrixWorld; for (const [i, k] of ['x', 'y', 'z'].entries()) { let own = cam.position[k]; Object.defineProperty(cam.position, k, { get: () => P.view ? P.view[i] : own, set: v => { own = v; }, configurable: true, enumerable: true }); } cam.updateMatrixWorld = function (...a) { if (P.view) this.lookAt(P.view[3], P.view[4], P.view[5]); return o.apply(this, a); }; } } return r.apply(this, arguments); }; });
  const revive = (_, v) => v === '@inf' ? Infinity : v && v['@a'] ? new globalThis[v['@a']](v.v) : v; let give; window.lbBattle = new Promise(r => { give = t => r(JSON.parse(t, revive)); }); P.give = t => give(t);
})();
