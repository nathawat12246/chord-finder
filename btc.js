// รันโมเดล BTC ในเบราว์เซอร์: เสียง -> CQT 144 ช่อง -> transformer -> ความน่าจะเป็นของคอร์ดต่อเฟรม
// ใช้ WebAssembly SIMD ถ้ามี ไม่มีก็ใช้ JavaScript ธรรมดา
(function (root) {
'use strict';
const SR = 5512.5, HOP = 512, T = 108, FPS = SR / HOP, BINS = 144, D = 128;
const WASM = 'AGFzbQEAAAABCgFgBn9/f39/fwACCAEBZQFtAgABAwIBAAcGAQJtbQAACtwBAdkBAgV/BHsgBUECdCEJA0AgBCEGIAIhCANAIAH9CQIAIQsgAf0JAgQhDCAB/QkCCCENIAH9CQIMIQ4gACEHIAAgCWohCgNAIAcgB/0ABAAgCyAI/QAEAP3mASAMIAggCWr9AAQA/eYB/eQBIA0gCCAJQQF0av0ABAD95gEgDiAIIAlBA2xq/QAEAP3mAf3kAf3kAf3kAf0LBAAgCEEQaiEIIAdBEGoiByAKSQ0ACyAIIAlBA2xqIQggAUEQaiEBIAZBBGsiBg0ACyAAIAlqIQAgA0EBayIDDQALCw==';
const bytes = s => { if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64')); const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
let W = null, H = null, mm = null, top = 0, mean = 0, std = 1;

function alloc(n) { const p = top; top += (n * 4 + 15) & ~15; return p >> 2; }
function mmJS(c, a, b, n, k, m) {
  c >>= 2; a >>= 2; b >>= 2; const F = H;
  for (let i = 0; i < n; i++, c += m) for (let p = 0, q = b; p < k; p += 4, a += 4, q += 4 * m) {
    const x0 = F[a], x1 = F[a + 1], x2 = F[a + 2], x3 = F[a + 3], q1 = q + m, q2 = q1 + m, q3 = q2 + m;
    for (let j = 0; j < m; j++) F[c + j] += x0 * F[q + j] + x1 * F[q1 + j] + x2 * F[q2 + j] + x3 * F[q3 + j];
  }
}
let S = null;
function init(M, forceJS) {
  if (W) return; const raw = bytes(M.data), dv = new DataView(raw.buffer, raw.byteOffset); mean = M.mean; std = M.std;
  const mem = new WebAssembly.Memory({ initial: 260 }); H = new Float32Array(mem.buffer); mm = mmJS;
  if (!forceJS) try { const f = new WebAssembly.Instance(new WebAssembly.Module(bytes(WASM)), { e: { m: mem } }).exports.mm; mm = f; } catch (e) { mm = mmJS; }
  W = {};
  for (const [name, o, r, c] of M.index) {
    if (c === undefined) { const p = alloc(r); for (let i = 0; i < r; i++) H[p + i] = dv.getFloat32(o + 4 * i, true); W[name] = p; continue; }
    const R = (r + 3) & ~3, p = alloc(c * R);              // เก็บแบบ transpose [in x out] ให้คูณทีละแถวได้
    for (let i = 0; i < r; i++) { const s = dv.getFloat32(o + 4 * i, true), q = o + 4 * r + i * c; for (let j = 0; j < c; j++) H[p + j * R + i] = dv.getInt8(q + j) * s; }
    W[name] = p;
  }
  S = { x: alloc(T * BINS), h: alloc(T * D), a: alloc(T * D), q: alloc(T * D), k: alloc(T * D), v: alloc(T * D), y: alloc(T * D), z: alloc((T + 2) * D), z2: alloc((T + 2) * D), cat: alloc(T * 2 * D), kt: alloc(32 * T), qh: alloc(T * 32), vh: alloc(T * 32), lg: alloc(T * T), ch: alloc(T * 32), out: alloc(T * 172), tm: alloc(T * D) };
  for (let t = 0; t < T; t++) for (let i = 0; i < 64; i++) { const w = t * Math.exp(-i * Math.log(1e4) / 63); H[S.tm + t * D + i] = Math.sin(w); H[S.tm + t * D + 64 + i] = Math.cos(w); }
}
const mul = (c, a, b, n, k, m) => { H.fill(0, c, c + n * m); mm(c * 4, a * 4, b * 4, n, k, m); };
function norm(dst, src, g, b) {
  for (let t = 0; t < T; t++) { const o = src + t * D, d = dst + t * D; let m = 0, v = 0; for (let i = 0; i < D; i++) m += H[o + i]; m /= D; for (let i = 0; i < D; i++) { const e = H[o + i] - m; v += e * e; } v = 1 / (Math.sqrt(v / (D - 1)) + 1e-6); for (let i = 0; i < D; i++) H[d + i] = H[g + i] * (H[o + i] - m) * v + H[b + i]; }
}
function forward() {                                // S.x -> S.out (logit 170 ตัวต่อเฟรม)
  mul(S.h, S.x, W.emb, T, BINS, D); for (let i = 0; i < T * D; i++) H[S.h + i] += H[S.tm + i];
  for (let l = 0; l < 8; l++) {
    for (let b = 0; b < 2; b++) {
      const n = '' + l + b; norm(S.a, S.h, W[n + 'g1'], W[n + 'b1']);
      mul(S.q, S.a, W[n + 'q'], T, D, D); mul(S.k, S.a, W[n + 'k'], T, D, D); mul(S.v, S.a, W[n + 'v'], T, D, D);
      for (let h = 0; h < 4; h++) {
        for (let t = 0; t < T; t++) for (let i = 0; i < 32; i++) { H[S.qh + t * 32 + i] = H[S.q + t * D + h * 32 + i] * 0.17677669529663687; H[S.kt + i * T + t] = H[S.k + t * D + h * 32 + i]; H[S.vh + t * 32 + i] = H[S.v + t * D + h * 32 + i]; }
        mul(S.lg, S.qh, S.kt, T, 32, T);
        for (let t = 0; t < T; t++) { const o = S.lg + t * T, a = b ? t : 0, z = b ? T : t + 1; let m = -1e9, s = 0; for (let j = a; j < z; j++) if (H[o + j] > m) m = H[o + j]; for (let j = 0; j < T; j++) { if (j < a || j >= z) H[o + j] = 0; else s += H[o + j] = Math.exp(H[o + j] - m); } for (let j = a; j < z; j++) H[o + j] /= s; }
        mul(S.ch, S.lg, S.vh, T, T, 32);
        for (let t = 0; t < T; t++) for (let i = 0; i < 32; i++) H[S.v + t * D + h * 32 + i] = H[S.ch + t * 32 + i];
      }
      mul(S.y, S.v, W[n + 'o'], T, D, D); for (let i = 0; i < T * D; i++) H[S.y + i] += H[S.h + i];
      norm(S.z + D, S.y, W[n + 'g2'], W[n + 'b2']);
      for (let i = 0; i < 2; i++) {                  // convolution ความกว้าง 3 เฟรม
        const src = i ? S.z2 : S.z, dst = i ? S.z : S.z2; H.fill(0, src, src + D); H.fill(0, src + (T + 1) * D, src + (T + 2) * D); H.fill(0, dst, dst + (T + 2) * D);
        for (let c = 0; c < 3; c++) mm((dst + D) * 4, (src + c * D) * 4, W[n + 'c' + i + c] * 4, T, D, D);
        const bb = W[n + 'cb' + i]; for (let t = 1; t <= T; t++) for (let j = 0; j < D; j++) { const p = dst + t * D + j, v = H[p] + H[bb + j]; H[p] = v > 0 ? v : 0; }
      }
      for (let t = 0; t < T; t++) for (let i = 0; i < D; i++) H[S.cat + t * 2 * D + b * D + i] = H[S.y + t * D + i] + H[S.z + D + t * D + i];
    }
    mul(S.h, S.cat, W['l' + l], T, 2 * D, D); const bb = W['lb' + l]; for (let t = 0; t < T; t++) for (let i = 0; i < D; i++) H[S.h + t * D + i] += H[bb + i];
  }
  norm(S.a, S.h, W.g, W.b); mul(S.out, S.a, W.out, T, D, 172);
  for (let t = 0; t < T; t++) for (let i = 0; i < 170; i++) H[S.out + t * 172 + i] += H[W.outb + i];
}

// ---------- CQT: ลด sample rate ครึ่งหนึ่งทุกช่วงคู่แปด ทำให้คำนวณเบามาก ----------
const HB = (() => { const n = 23, o = new Float64Array(2 * n + 1); let s = 0; for (let i = -n; i <= n; i++) { const a = Math.PI * i * .47; o[i + n] = (i ? Math.sin(a) / a : 1) * (.5 + .5 * Math.cos(Math.PI * i / (n + 1))); s += o[i + n]; } return o.map(v => v / s); })();
function half(x) { const n = x.length + 1 >> 1, o = new Float32Array(n), h = 23; for (let i = 0; i < n; i++) { let s = 0; const c = 2 * i, a = Math.max(0, c - h), b = Math.min(x.length - 1, c + h); for (let j = a; j <= b; j++) s += x[j] * HB[j - c + h]; o[i] = s; } return o; }
const Q = (() => { const r = Math.pow(2, 2 / 24); return (r + 1) / (r - 1); })();
let kern = null, kt = null;
function kernels(tuning) {
  if (kern && Math.abs(kt - tuning) < .005) return kern; kt = tuning; kern = [];
  for (let b = 0; b < BINS; b++) {
    const oct = 5 - (b / 24 | 0), sr = SR / (1 << oct), f = 440 * Math.pow(2, (24 - 69 + b / 2 + tuning) / 12), L = Q * sr / f, h = Math.floor(L / 2), re = new Float32Array(2 * h + 1), im = new Float32Array(2 * h + 1); let s = 0;
    for (let i = -h; i <= h; i++) { const w = .5 + .5 * Math.cos(2 * Math.PI * i / L), p = 2 * Math.PI * f * i / sr; re[i + h] = w * Math.cos(p); im[i + h] = w * Math.sin(p); s += w; }
    const g = Math.sqrt(Q * 22050 / f) / s; for (let i = 0; i < re.length; i++) { re[i] *= g; im[i] *= g; }
    kern.push({ oct, h, re, im });
  }
  return kern;
}
function cqt(x, tuning = 0) {                       // x ที่ 5512.5 Hz -> log|CQT| [เฟรม x 144]
  const K = kernels(tuning), n = Math.max(1, Math.ceil(x.length / HOP)), out = new Float32Array(n * BINS), L = [x]; for (let i = 1; i < 6; i++) L.push(half(L[i - 1]));
  for (let b = 0; b < BINS; b++) { const { oct, h, re, im } = K[b], y = L[oct], hop = HOP >> oct;
    for (let t = 0; t < n; t++) { const c = t * hop, a = Math.max(-h, -c), z = Math.min(h, y.length - 1 - c); let r = 0, q = 0; for (let i = a; i <= z; i++) { const v = y[c + i]; r += v * re[i + h]; q += v * im[i + h]; } out[t * BINS + b] = Math.log(Math.sqrt(r * r + q * q) + 1e-6); } }
  return { frames: n, data: out };
}
function chunk(C, start) {                          // softmax ของ 108 เฟรมเริ่มที่ start
  for (let t = 0; t < T; t++) for (let b = 0; b < BINS; b++) { const k = start + t; H[S.x + t * BINS + b] = k >= 0 && k < C.frames ? (C.data[k * BINS + b] - mean) / std : 0; }
  forward(); const o = new Float32Array(T * 170);
  for (let t = 0; t < T; t++) { let m = -1e9, s = 0; for (let i = 0; i < 170; i++) m = Math.max(m, H[S.out + t * 172 + i]); for (let i = 0; i < 170; i++) s += o[t * 170 + i] = Math.exp(H[S.out + t * 172 + i] - m); for (let i = 0; i < 170; i++) o[t * 170 + i] /= s; }
  return o;
}
root.BTC = { init, cqt, chunk, half, SR, HOP, T, FPS, isWasm: () => mm !== mmJS };
if (typeof module !== 'undefined') module.exports = root.BTC;
})(typeof self !== 'undefined' ? self : globalThis);
