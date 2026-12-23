// ตัววิเคราะห์คอร์ด: เสียง (PCM) -> โมเดล BTC (btc.js) -> จัดลงจังหวะ -> คอร์ด ใช้ได้ทั้งในเบราว์เซอร์และ Node
(function (root) {
'use strict';
const SR = 11025, N = 4096, HOP = 1024;
const BTC = root.BTC || require('./btc.js');

// ---------- ชนิดคอร์ด ----------
const QUAL = [
  { id: '',     iv: [0, 4, 7] },
  { id: 'm',    iv: [0, 3, 7] },
  { id: '7',    iv: [0, 4, 7, 10] },
  { id: 'maj7', iv: [0, 4, 7, 11] },
  { id: 'm7',   iv: [0, 3, 7, 10] },
  { id: 'sus4', iv: [0, 5, 7] },
  { id: 'sus2', iv: [0, 2, 7] },
  { id: 'dim',  iv: [0, 3, 6] },
  { id: 'add9', iv: [0, 4, 7, 2] },
];
const NQ = QUAL.length, NC = 12 * NQ + 1, NONE = NC - 1;   // chord = root*NQ + qual, NONE = ไม่มีคอร์ด
// โมเดลมีคอร์ด 14 ชนิดต่อราก ย่อเหลือชนิดที่แอปแสดง
//            min maj dim aug m6 6  m7 mM7 maj7 7 dim7 m7b5 sus2 sus4
const MAP14 = [1,  0,  7,  0,  1, 0, 4, 1,  3,   2, 7,   7,   6,   5];
const MINOR = q => QUAL[q].iv[1] === 3;

// ---------- FFT ----------
function makeFFT(n) {
  const rev = new Uint32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const re = new Float32Array(n), im = new Float32Array(n), win = new Float32Array(n), mag = new Float32Array(n / 2);
  for (let i = 0; i < n; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n);
  return (x, off) => {
    for (let i = 0; i < n; i++) { const j = off + i; re[rev[i]] = j >= 0 && j < x.length ? x[j] * win[i] : 0; }
    im.fill(0);
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, st = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0, w = 0; k < h; k++, w += st) {
        const a = i + k, b = a + h, tr = re[b] * cos[w] + im[b] * sin[w], ti = im[b] * cos[w] - re[b] * sin[w];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
    return mag;
  };
}
const fftBig = makeFFT(N), fftSmall = makeFFT(1024);

// ---------- ลด sample rate ด้วย windowed sinc ----------
function resample(x, from, to = SR) {
  if (from === to) return x;
  const ratio = from / to, cut = Math.min(1, 1 / ratio) * .92, half = Math.ceil(12 * Math.max(1, ratio));
  const n = Math.floor(x.length / ratio), out = new Float32Array(n), PH = 64, W = 2 * half + 1, ker = [];
  for (let p = 0; p <= PH; p++) {
    const k = new Float32Array(W); let s = 0;
    for (let i = 0; i < W; i++) {
      const d = i - half - p / PH, a = Math.PI * d * cut;
      const w = Math.abs(d) > half ? 0 : .5 + .5 * Math.cos(Math.PI * d / (half + 1));
      k[i] = (Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a) * w; s += k[i];
    }
    ker.push(k.map(v => v / s));
  }
  for (let i = 0; i < n; i++) {
    const pos = i * ratio, b = Math.floor(pos), k = ker[Math.round((pos - b) * PH)]; let s = 0;
    for (let j = 0, q = b - half; j < W; j++, q++) if (q >= 0 && q < x.length) s += x[q] * k[j];
    out[i] = s;
  }
  return out;
}

// ---------- สเปกตรัม -> peak -> โน้ต ----------
function peaks(mag) {
  const out = [], hz = SR / N;
  for (let i = 12; i < N / 2 - 2; i++) {
    const b = mag[i];
    if (b > mag[i - 1] && b >= mag[i + 1] && b > 1e-3) {
      const la = Math.log(mag[i - 1] + 1e-9), lb = Math.log(b), lc = Math.log(mag[i + 1] + 1e-9);
      const d = .5 * (la - lc) / (la - 2 * lb + lc || -1);
      out.push([69 + 12 * Math.log2((i + d) * hz / 440), b]);
    }
  }
  return out;
}
function tuningOf(list) {                         // เสียงตั้งสายเพี้ยนจาก A440 กี่ครึ่งเสียง (-.5 ถึง .5)
  let x = 0, y = 0;
  for (const pk of list) for (const [m, a] of pk) if (m > 45 && m < 90) {
    const w = Math.sqrt(a), t = 2 * Math.PI * m; x += w * Math.cos(t); y += w * Math.sin(t);
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}

// ---------- ความน่าจะเป็นของคอร์ดต่อเฟรม ----------
function collapse(p, o, out, at) {                // 170 ช่องของโมเดล -> คอร์ดของแอป
  for (let r = 0; r < 12; r++) for (let q = 0; q < 14; q++) out[at + r * NQ + MAP14[q]] += p[o + r * 14 + q];
  out[at + NONE] += p[o + 168] + p[o + 169];
}
function emission(P, simple, key) {               // -> log คะแนน; โหมดง่ายรวม 7/sus เข้ากับเมเจอร์หรือไมเนอร์
  const s = new Float32Array(NC); let n = 0; for (let c = 0; c < NC; c++) n += P[c]; if (!n) { s.fill(-6); s[NONE] = 0; return s; }
  if (simple) { for (let c = 0; c < NONE; c++) s[((c / NQ) | 0) * NQ + (MINOR(c % NQ) ? 1 : 0)] += P[c]; s[NONE] = P[NONE]; } else s.set(P);
  for (let c = 0; c < NC; c++) s[c] = Math.log(s[c] / n + .002) + (key && c !== NONE && inKey(c, key) ? .25 : 0) - (simple && c !== NONE && c % NQ > 1 ? 99 : 0);
  return s;
}
function inKey(ch, k) {
  const sc = k.minor ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11], r = (ch / NQ) | 0;
  return QUAL[ch % NQ].iv.every(iv => sc.includes((r + iv - k.root + 24) % 12)) && !(k.minor && (r - k.root + 12) % 12 === 11 && ch % NQ < 2);
}
function viterbi(S, stay) {
  const n = S.length; if (!n) return [];
  let v = S[0]; const back = [];
  for (let i = 1; i < n; i++) {
    let bi = 0; for (let c = 1; c < NC; c++) if (v[c] > v[bi]) bi = c;
    const bk = new Uint8Array(NC), w = new Float32Array(NC), jump = v[bi] - (typeof stay === 'function' ? stay(i) : stay);
    for (let c = 0; c < NC; c++) { if (v[c] >= jump) { bk[c] = c; w[c] = v[c]; } else { bk[c] = bi; w[c] = jump; } w[c] += S[i][c]; }
    back.push(bk); v = w;
  }
  let c = 0; for (let k = 1; k < NC; k++) if (v[k] > v[c]) c = k;
  const out = [c]; for (let i = n - 2; i >= 0; i--) out.push(c = back[i][c]);
  return out.reverse();
}

// ---------- คีย์ ----------
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function findKey(labels) {
  const h = new Float32Array(12); let n = 0;
  labels.forEach(c => { if (c !== NONE) { n++; QUAL[c % NQ].iv.forEach((iv, i) => { h[(((c / NQ) | 0) + iv) % 12] += i ? .7 : 1; }); } });
  if (!n) return null;
  const first = labels.find(c => c !== NONE), last = labels.filter(c => c !== NONE).pop();
  let best = null;
  for (let r = 0; r < 12; r++) for (const minor of [false, true]) {
    const P = minor ? MIN : MAJ, mp = P.reduce((a, b) => a + b) / 12, mh = h.reduce((a, b) => a + b) / 12;
    let a = 0, b = 0, c = 0; for (let i = 0; i < 12; i++) { const x = h[(r + i) % 12] - mh, y = P[i] - mp; a += x * y; b += x * x; c += y * y; }
    let s = a / Math.sqrt(b * c + 1e-9);
    const k = { root: r, minor }, tonic = l => ((l / NQ) | 0) === r && (QUAL[l % NQ].iv[1] === 3) === minor;
    s += .5 * labels.filter(l => l !== NONE && inKey(l, k)).length / n + (tonic(first) ? .1 : 0) + (tonic(last) ? .1 : 0);
    if (!best || s > best.s) best = { ...k, s };
  }
  return best;
}

// ---------- จังหวะ ----------
function findBeats(x) {
  const H = 256, fps = SR / H, n = Math.floor(x.length / H), flux = new Float32Array(n); let prev = new Float32Array(512);
  for (let i = 0; i < n; i++) {
    const m = fftSmall(x, i * H - 512).map(v => Math.log(1 + 20 * v)); let s = 0;
    for (let k = 2; k < 512; k++) { const d = m[k] - prev[k]; if (d > 0) s += d; }
    flux[i] = i ? s : 0; prev = m;
  }
  const o = new Float32Array(n), W = Math.round(fps / 2); let sd = 0;
  for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let j = Math.max(0, i - W); j < Math.min(n, i + W); j++) { s += flux[j]; w++; } o[i] = Math.max(0, flux[i] - s / w); sd += o[i] * o[i]; }
  sd = Math.sqrt(sd / n) || 1; for (let i = 0; i < n; i++) o[i] /= sd;
  const dur = x.length / SR; if (dur < 5) return grid(dur, 90);
  const ac = l => { let s = 0; for (let i = l; i < n; i++) s += o[i] * o[i - l]; return s / n; };
  let best = 0, lag = 0; const L = Math.ceil(fps * 60 / 55) * 4 + 5, A = Array.from({ length: L }, (_, l) => ac(l));
  for (let l = Math.floor(fps * 60 / 190); l <= fps * 60 / 55; l++) {
    const bpm = 60 * fps / l, w = Math.exp(-.5 * (Math.log2(bpm / 100) / .7) ** 2);
    const s = (A[l] + .5 * Math.max(A[2 * l - 1], A[2 * l], A[2 * l + 1]) + .8 * Math.max(...A.slice(4 * l - 2, 4 * l + 3))) * w; if (s > best) { best = s; lag = l; }
  }
  if (!lag || best < .02) return grid(dur, 90);
  const a = A[lag - 1], b = A[lag], c = A[lag + 1], den = a - 2 * b + c, per = lag + (den < 0 ? Math.max(-.5, Math.min(.5, .5 * (a - c) / den)) : 0);
  const D = new Float32Array(n), P = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let m = 0, pj = -1;
    for (let j = Math.max(0, Math.round(i - 2 * per)); j <= i - per / 2; j++) { const v = D[j] - 100 * Math.log((i - j) / per) ** 2; if (v > m) { m = v; pj = j; } }
    D[i] = o[i] + m; P[i] = pj;
  }
  let e = n - 1; for (let i = Math.max(0, Math.floor(n - per)); i < n; i++) if (D[i] > D[e]) e = i;
  const bt = []; for (; e >= 0; e = P[e]) bt.unshift(e / fps);
  const pd = per / fps;
  while (bt[0] > pd * .6) bt.unshift(Math.max(0, bt[0] - pd));
  while (bt[bt.length - 1] < dur - pd * .6) bt.push(bt[bt.length - 1] + pd);
  return { bpm: 60 / pd, times: bt, steady: true };
}
function align(T, P) {                             // การตีขึ้นอาจทำให้ล็อกที่จังหวะยก: เลือกแนวที่ตรงกับจุดเปลี่ยนคอร์ด
  const n = P.length / NC, F = BTC.FPS, nov = new Float32Array(n);
  for (let f = 1; f < n; f++) { let s = 0; for (let c = 0; c < NC; c++) s += Math.abs(P[f * NC + c] - P[(f - 1) * NC + c]); nov[f] = s; }
  const d = T[1] - T[0], near = t => { let s = 0; for (let f = Math.max(1, Math.floor((t - d / 2) * F)); f <= (t + d / 2) * F + 1 && f < n; f++) s += nov[f] * Math.max(0, 1 - Math.abs((f - .5) / F - t) / (d / 2)); return s; };
  const score = X => X.slice(1, -1).reduce((s, t) => s + near(t), 0) / Math.max(1, X.length - 2);
  const mid = T.slice(0, -1).map((t, i) => (t + T[i + 1]) / 2); if (!(mid.length > 4)) return T;
  if (mid[0] - d > -.05) mid.unshift(Math.max(0, mid[0] - d)); mid.push(2 * mid[mid.length - 1] - mid[mid.length - 2]);
  return score(mid) > score(T) * 1.1 ? mid : T;
}
function grid(dur, bpm) { const t = []; for (let a = 0; a < Math.max(dur, .1); a += 60 / bpm) t.push(a); return { bpm, times: t, steady: false }; }

// ---------- วิเคราะห์ทั้งเพลง ----------
async function analyze(pcm, sr, opt = {}) {
  const tick = opt.progress || (() => {}), x = normalize(resample(pcm, sr)), dur = x.length / SR; let last = Date.now();
  const rest = async p => { if (Date.now() - last > 40) { tick(p); await new Promise(r => setTimeout(r)); last = Date.now(); } };
  const pk = [], step = Math.max(2048, Math.floor(x.length / 400));
  for (let i = N; i < x.length; i += step) pk.push(peaks(fftBig(x, i - N))); await rest(.08);
  const tuning = tuningOf(pk), C = BTC.cqt(BTC.half(x), tuning), P = new Float32Array(C.frames * NC); await rest(.2);
  const hop = 81, w = new Float32Array(C.frames), n = Math.max(1, Math.ceil((C.frames - 108) / hop) + 1);
  for (let k = 0; k < n; k++) {                   // หน้าต่าง 10 วินาทีเหลื่อมกัน ให้น้ำหนักตรงกลางมากกว่าขอบ
    const s = k * hop, q = BTC.chunk(C, s);
    for (let t = 0; t < 108 && s + t < C.frames; t++) { const g = Math.min(1, (Math.min(t, 107 - t) + 1) / 27), o = new Float32Array(NC); collapse(q, t * 170, o, 0); for (let c = 0; c < NC; c++) P[(s + t) * NC + c] += g * o[c]; w[s + t] += g; }
    await rest(.2 + .7 * (k + 1) / n);
  }
  for (let f = 0; f < C.frames; f++) { let e = 0; for (let i = f * 1024 - 512; i < f * 1024 + 512; i++) e += (x[i] || 0) ** 2; const quiet = Math.sqrt(e / 1024) < .004; for (let c = 0; c < NC; c++) P[f * NC + c] = quiet ? (c === NONE ? 1 : 0) : P[f * NC + c] / w[f]; }
  const beat = findBeats(x), T = beat.steady ? align(beat.times, P) : beat.times, feats = [];
  for (let i = 0; i < T.length; i++) { const a = T[i], b = i + 1 < T.length ? T[i + 1] : dur; feats.push(mean(P, a + .04, b - .04)); }
  const res = { duration: dur, tuning, bpm: beat.bpm, steady: beat.steady, beats: T, feats };
  Object.assign(res, decode(res, opt)); tick(1);
  return res;
}
function mean(P, a, b) {                          // ความน่าจะเป็นเฉลี่ยในช่วงเวลา a-b
  const o = new Float32Array(NC), n = P.length / NC, i0 = Math.max(0, Math.min(n - 1, Math.round(a * BTC.FPS))), i1 = Math.min(n - 1, Math.max(i0, Math.floor(b * BTC.FPS)));
  for (let f = i0; f <= i1; f++) for (let c = 0; c < NC; c++) o[c] += P[f * NC + c] / (i1 - i0 + 1);
  return o;
}
function decode(res, opt = {}) {                  // แยกไว้เพื่อสลับ "คอร์ดง่าย" ได้ทันทีโดยไม่ต้องวิเคราะห์เสียงใหม่
  const run = (key, stay = STAY) => viterbi(res.feats.map(p => emission(p, opt.simple, key)), stay);
  let labels = run(null); const key = findKey(labels), m = opt.meter || 4;
  if (key && res.steady) {                        // คอร์ดมักเปลี่ยนต้นห้อง รองลงมาคือกลางห้อง
    const ph = findPhase(labels, m);
    labels = run(key, i => { const k = (i - ph + m) % m; return k === 0 ? STAY * .5 : m === 4 && k === 2 ? STAY : STAY * 1.6; });
  }
  return { labels, key: findKey(labels), meter: m, phase: findPhase(labels, m) };
}
const STAY = 1.6;
function findPhase(labels, m) {
  const c = new Array(m).fill(0); for (let i = 1; i < labels.length; i++) if (labels[i] !== labels[i - 1]) c[i % m]++;
  const f = labels.findIndex(l => l !== NONE); if (f >= 0) c[f % m] += .5;
  return c.indexOf(Math.max(...c));
}
function normalize(x) {
  let s = 0; for (const v of x) s += v * v; s = Math.sqrt(s / (x.length || 1)); if (s < 5e-4) return x;
  return x.map(v => v * .1 / s);
}

// ---------- ฟังสด: วิเคราะห์ 10 วินาทีล่าสุดซ้ำเรื่อย ๆ และแก้คอร์ดย้อนหลังเมื่อได้ยินมากขึ้น ----------
class Live {
  constructor(opt = {}) { this.opt = opt; this.P = []; this.tun = [0, 0]; }
  // samples: เสียงล่าสุดไม่เกิน 10.5 วินาที, end: เวลานับจากเริ่มฟัง (วินาที)
  push(samples, sr, end) {
    let x = resample(samples, sr), e = 0; const m = Math.min(x.length, SR >> 1); for (let i = x.length - m; i < x.length; i++) e += x[i] * x[i];
    const level = Math.sqrt(e / m), quiet = level < (this.opt.gate || .0015); x = normalize(x);
    for (let i = N; i <= x.length; i += 8192) { const t = 2 * Math.PI * tuningOf([peaks(fftBig(x, x.length - i))]); this.tun[0] = this.tun[0] * .98 + Math.cos(t); this.tun[1] = this.tun[1] * .98 + Math.sin(t); }
    const C = BTC.cqt(BTC.half(x), Math.atan2(this.tun[1], this.tun[0]) / (2 * Math.PI)), s = C.frames - 108, q = BTC.chunk(C, s), last = Math.round(end * BTC.FPS);
    for (let t = Math.max(0, -s); t < 108; t++) { const f = last - 107 + t; if (f < 0 || (s > 0 && t < 20 && this.P[f])) continue; const o = new Float32Array(NC); if (quiet && t > 102) o[NONE] = 1; else collapse(q, t * 170, o, 0); this.P[f] = o; }
    for (let f = 0; f < last; f++) if (!this.P[f]) { this.P[f] = new Float32Array(NC); this.P[f][NONE] = 1; }
    const from = Math.max(0, this.P.length - 650), L = viterbi(this.P.slice(from).map(p => emission(p, this.opt.simple, this.key).map(v => v * .5)), LSTAY), seg = [];
    L.forEach((c, i) => { const g = seg[seg.length - 1]; if (g && g.chord === c) g.n++; else seg.push({ chord: c, start: (from + i) / BTC.FPS, n: 1 }); });
    if (L.length > 80) this.key = findKey(L);
    return { chord: quiet ? NONE : L[L.length - 1], level, segments: seg.filter(g => g.chord !== NONE && g.n > 3) };
  }
}
const LSTAY = 1.6;

// ---------- ชื่อคอร์ด ----------
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], MIX = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
// key: คีย์ของเพลง (เลือก # หรือ b ให้เอง) หรือ '#' / 'b' เพื่อบังคับ
function noteName(pc, key) { pc = (pc % 12 + 12) % 12; if (key === '#') return SHARP[pc]; if (key === 'b') return FLAT[pc]; if (!key) return MIX[pc]; const maj = (key.root + (key.minor ? 3 : 0)) % 12; return ([5, 10, 3, 8, 1].includes(maj) ? FLAT : SHARP)[pc]; }
function name(c, key, shift = 0) { return c === NONE ? '–' : noteName(((c / NQ) | 0) + shift, key) + QUAL[c % NQ].id; }
function shift(c, s) { return c === NONE ? c : ((((c / NQ) | 0) + s) % 12 + 12) % 12 * NQ + c % NQ; }

root.Engine = { analyze, decode, findPhase, findKey, Live, QUAL, NQ, NONE, name, noteName, shift, resample, SR, parse: s => { const m = /^([A-G][#b]?)(.*)$/.exec(s); const r = Math.max(SHARP.indexOf(m[1]), FLAT.indexOf(m[1])); return r * NQ + QUAL.findIndex(q => q.id === m[2]); } };
if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
