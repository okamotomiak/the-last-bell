// Runs in the page before the game, instead of drawing. Keeps a copy of what every buffer and data texture on the card holds, and signs each draw call with everything it would be drawn from:
// the instances it uses, its uniforms, its bones. So two builds can be compared picture by picture, and a change that was made but never uploaded shows as well.
(() => {
  const W = WebGL2RenderingContext.prototype, wrap = (k, f) => { const o = W[k]; W[k] = function (...a) { const r = o.apply(this, a); f.call(this, a, r); return r; }; };
  const mem = new WeakMap(), ids = new WeakMap(); let next = 0; const id = o => { let i = ids.get(o); if (i === undefined) ids.set(o, i = ++next); return i; };
  const bytes = d => d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength), scratch = new ArrayBuffer(8), F = new Float32Array(scratch), I = new Int32Array(scratch);
  const sign = (u8, from, to) => { let h = 0x811c9dc5 | 0, i = from; const n = (to - from) >> 2; if (!((u8.byteOffset + from) & 3)) { const v = new Int32Array(u8.buffer, u8.byteOffset + from, n); for (let k = 0; k < n; k++) h = Math.imul(h ^ v[k], 0x01000193) ^ (h >>> 15); i += n * 4; } for (; i < to; i++) h = Math.imul(h ^ u8[i], 0x01000193); return h | 0; };
  // buffers
  const EL = 0x8893, B = {}; let vao = null; const plain = { at: new Map() }, vaos = new WeakMap(), now = () => vao ? vaos.get(vao) ?? (vaos.set(vao, { at: new Map() }), vaos.get(vao)) : plain;
  wrap('bindVertexArray', a => { vao = a[0]; }); wrap('bindBuffer', a => { if (a[0] === EL) now().index = a[1]; else B[a[0]] = a[1]; }); const buf = t => t === EL ? now().index : B[t];
  wrap('bufferData', a => { const b = buf(a[0]); if (b) mem.set(b, { d: typeof a[1] === 'number' ? new Uint8Array(a[1]) : bytes(a[1]).slice(), v: 0, seen: new Map() }); });
  wrap('bufferSubData', a => { const m = mem.get(buf(a[0])); if (!m) return; const s = a[2], one = s.BYTES_PER_ELEMENT ?? 1, off = (a[3] ?? 0) * one, len = a[4] ? a[4] * one : s.byteLength - off; m.d.set(bytes(s).subarray(off, off + len), a[1]); m.v++; m.seen.clear(); });
  wrap('vertexAttribPointer', a => { const n = now().at, o = n.get(a[0]) ?? {}; n.set(a[0], { ...o, b: B[0x8892], size: a[1], type: a[2], stride: a[4], off: a[5] }); }); wrap('vertexAttribIPointer', a => { const n = now().at, o = n.get(a[0]) ?? {}; n.set(a[0], { ...o, b: B[0x8892], size: a[1], type: a[2], stride: a[3], off: a[4] }); });
  wrap('enableVertexAttribArray', a => { const n = now().at; n.set(a[0], { ...n.get(a[0]), on: true }); }); wrap('disableVertexAttribArray', a => { const n = now().at; n.set(a[0], { ...n.get(a[0]), on: false }); }); wrap('vertexAttribDivisor', a => { const n = now().at; n.set(a[0], { ...n.get(a[0]), div: a[1] }); });
  const part = (b, from, to) => { const m = mem.get(b); if (!m) return 0; to = Math.min(to, m.d.length); const k = from + ':' + to; let h = m.seen.get(k); if (h === undefined) m.seen.set(k, h = sign(m.d, from, to)); return h; };
  // data textures: only the float ones hold anything that moves
  let unit = 0; const T = {}; wrap('activeTexture', a => { unit = a[0] - 0x84C0; }); wrap('bindTexture', a => { T[unit + ':' + a[0]] = a[1]; });
  const wide = {}; wrap('pixelStorei', a => { wide[a[0]] = a[1]; });
  wrap('texStorage2D', a => { if (a[2] === 0x8814) mem.set(T[unit + ':' + a[0]], { d: new Uint8Array(a[3] * a[4] * 16), w: a[3], seen: new Map() }); });
  wrap('texSubImage2D', a => { const t = T[unit + ':' + a[0]], m = t && mem.get(t), d = a[8]; if (!m || !ArrayBuffer.isView(d)) return; const [x, y, w, h] = a.slice(2, 6), row = (wide[0x0CF2] || w) * 16, s = bytes(d), o = (wide[0x0CF4] || 0) * 16 + (wide[0x0CF3] || 0) * row; for (let j = 0; j < h; j++) m.d.set(s.subarray(o + j * row, o + j * row + w * 16), ((y + j) * m.w + x) * 16); m.seen.clear(); });
  // uniforms
  const names = new WeakMap(), progs = new WeakMap(); let prog = null; const of = p => progs.get(p) ?? (progs.set(p, { u: new Map(), attr: null }), progs.get(p));
  wrap('useProgram', a => { prog = a[0]; }); wrap('getUniformLocation', (a, r) => { if (r) names.set(r, a[1]); });
  for (const k of ['1f', '2f', '3f', '4f', '1i', '2i', '3i', '4i', '1ui']) wrap('uniform' + k, a => { let h = 17; for (let i = 1; i < a.length; i++) { F[0] = a[i]; h = Math.imul(h ^ I[0], 0x01000193); } of(prog).u.set(names.get(a[0]), k === '1i' ? { i: a[1], h } : { h }); });
  for (const k of ['1fv', '2fv', '3fv', '4fv', '1iv', '2iv', '3iv', '4iv', '1uiv', '2uiv', '3uiv', '4uiv']) wrap('uniform' + k, a => { const v = Float32Array.from(a[1]); of(prog).u.set(names.get(a[0]), { h: sign(bytes(v), 0, v.byteLength) }); });
  for (const k of ['Matrix2fv', 'Matrix3fv', 'Matrix4fv']) wrap('uniform' + k, a => { const v = Float32Array.from(a[2]); of(prog).u.set(names.get(a[0]), { h: sign(bytes(v), 0, v.byteLength) }); });
  const blocks = {}; wrap('bindBufferBase', a => { blocks[a[0] + ':' + a[1]] = a[2]; });
  const SAMPLES = new Set([0x8B5E, 0x8B5F, 0x8B60, 0x8B62, 0x8DC1, 0x8DC4, 0x8DC5, 0x8DCA, 0x8DD2, 0x8DCF, 0x8DD7]);
  const X = window.__witness = { on: false, list: [], named: false }; let vp = ''; wrap('viewport', a => { vp = a[2] + 'x' + a[3]; });
  // The broken stones share one buffer, and which of them lies where in it says nothing about the picture. So each is signed by itself, its row and its corners, and those are added up. A row that is all nothing draws nothing.
  const shards = (P, S, from, n) => {
    const at = [], tex = mem.get(T[P.u.get('shards').i + ':3553']); let who; for (const [loc, name] of P.attr) { const a = S.at.get(loc); if (!a?.on || !a.b) continue; const one = a.stride || a.size * 4; if (name === 'aId') who = new Float32Array(mem.get(a.b).d.buffer, 0); else at.push([text(name), a.b, one]); }
    let sum = 0, count = 0, corners = 0; const w = tex.w * 16; for (let i = from, j; i < from + n; i = j) { const k = who[i]; for (j = i + 1; j < from + n && who[j] === k;) j++; if (new Float32Array(tex.d.buffer, k * w, 15).every(v => !v)) continue; let h = sign(tex.d, k * w, (k + 1) * w); for (const [t, b, one] of at) h = Math.imul(h, 31) + Math.imul(t ^ part(b, i * one, j * one), 0x9E3779B1) | 0; sum = (sum + Math.imul(h, 0x01000193)) | 0; count++; corners += j - i; }
    return { draw: `${vp} shards ${count} of ${corners}`, corners: sum };
  };
  const draw = gl => (mode, n, from, inst, flat) => {
    if (!X.on) return; const P = of(prog); if (!P.attr) { P.attr = new Map(); for (let i = 0, c = gl.getProgramParameter(prog, gl.ACTIVE_ATTRIBUTES); i < c; i++) { const a = gl.getActiveAttrib(prog, i); P.attr.set(gl.getAttribLocation(prog, a.name), a.name); } P.live = new Map(); for (let i = 0, c = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < c; i++) { const u = gl.getActiveUniform(prog, i); P.live.set(u.name, u.type); } }
    const S = now(); if (flat && [...P.attr.values()].includes('aId') && P.live.has('shards')) { const say = shards(P, S, from, n); for (const [name, v] of P.u) if (P.live.has(name) && !SAMPLES.has(P.live.get(name))) say[name] = v.h; X.list.push(say); return; }
    const say = { draw: `${vp} n${n} x${inst} @${from}` };
    for (const [loc, name] of P.attr) for (let k = 0; k < (name === 'instanceMatrix' ? 4 : 1); k++) { const a = S.at.get(loc + k); if (!a?.on || !a.b) continue; const one = a.stride || a.size * ({ 5120: 1, 5121: 1, 5122: 2, 5123: 2 }[a.type] ?? 4), m = mem.get(a.b); if (!m) continue; say[name] = a.div ? part(a.b, 0, Math.ceil(inst / a.div) * one) : flat ? part(a.b, from * one, (from + n) * one) /* no index: just these corners */ : part(a.b, 0, m.d.length); }
    if (S.index) say.index = part(S.index, 0, mem.get(S.index)?.d.length ?? 0);
    for (const [name, v] of P.u) { if (!P.live.has(name)) continue; const t = v.i !== undefined && P.live.get(name) === 0x8B5E && T[v.i + ':3553'], m = t && mem.get(t); if (m) { if (X.raw) X.raw.push([say.draw, m.w, inst, Array.from(new Float32Array(m.d.buffer, 0, Math.min(m.d.length, inst * m.w * 16) / 4))]); say[name] = part(t, 0, inst > 0 ? Math.min(m.d.length, inst * m.w * 16) : m.d.length); } else if (!SAMPLES.has(P.live.get(name))) say[name] = v.h; /* which slot a picture sits in says nothing */ }
    X.list.push(say);
  };
  W.drawElements = function (m, n, t, o) { draw(this)(m, n, o, 0); }; W.drawArrays = function (m, o, n) { draw(this)(m, n, o, 0, true); }; W.drawElementsInstanced = function (m, n, t, o, i) { draw(this)(m, n, o, i); }; W.drawArraysInstanced = function (m, o, n, i) { draw(this)(m, n, o, i, true); }; W.generateMipmap = W.blitFramebuffer = () => {};
  const text = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h | 0; };
  /** One number a draw: what it is, and the signatures of what it is made of. */
  X.take = keep => { const l = X.list; X.list = []; if (keep) (X.kept ??= {})[keep] = l; return l.map(s => { let h = 0; for (const k in s) h = (h + Math.imul(text(k) ^ (typeof s[k] === 'string' ? text(s[k]) : s[k]), 0x9E3779B1)) | 0; return h; }); };
})();
