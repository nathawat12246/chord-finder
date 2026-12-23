// เพลงตัวอย่าง: สังเคราะห์กีตาร์ เบส และกลองขึ้นเอง ไม่มีลิขสิทธิ์
(function (root) {
'use strict';
const G = root.Guitar || require('./guitar.js'), E = root.Engine || require('./engine.js');
function pluck(out, sr, at, midi, dur, amp) {     // Karplus–Strong
  const p = sr / (440 * Math.pow(2, (midi - 69) / 12)) - .5, n = Math.floor(p), fr = p - n, buf = new Float32Array(n + 1); let lp = 0;
  for (let i = 0; i <= n; i++) { lp = .5 * lp + .5 * (Math.random() * 2 - 1); buf[i] = lp; }
  let prev = 0; const s0 = Math.floor(at * sr), L = Math.floor(dur * sr);
  for (let i = 0, k = 0; i < L && s0 + i < out.length; i++) {
    const a = buf[k], b = buf[(k + 1) % (n + 1)], v = a * (1 - fr) + b * fr;
    out[s0 + i] += v * amp * Math.min(1, (L - i) / (sr * .03)); buf[k] = .996 * (.5 * v + .5 * prev); prev = v; k = (k + 1) % (n + 1);
  }
}
const CH = ['G', 'D', 'Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'D', 'G', 'Em', 'C', 'D', 'G', 'G'], BPM = 96;
function song() {
  const sr = 22050, b = 60 / BPM, x = new Float32Array(Math.floor(sr * (CH.length * 4 * b + 1)));
  CH.forEach((n, i) => {
    const c = E.parse(n), m = G.shapes((c / E.NQ) | 0, E.QUAL[c % E.NQ].id)[0].midi.filter(v => v !== null), t = i * 4 * b;
    for (const [k, up] of [[0, 0], [1, 0], [1.5, 1], [2.5, 1], [3, 0], [3.5, 1]]) (up ? [...m].reverse().slice(0, 4) : m).forEach((v, j) => pluck(x, sr, t + k * b + j * .012, v, b * 1.4, up ? .16 : .24));
    for (const k of [0, 2]) pluck(x, sr, t + k * b, 28 + (((c / E.NQ) | 0) + 8) % 12, b * 1.9, .5);
    for (let k = 0; k < 4; k++) for (let q = 0, s = Math.floor((t + k * b) * sr); q < sr * .12; q++) {
      const e = q / sr; x[s + q] += k % 2 ? (Math.random() * 2 - 1) * .13 * Math.exp(-e * 45) : .5 * Math.sin(2 * Math.PI * (48 * e + 3 * (1 - Math.exp(-e * 30)))) * Math.exp(-e * 28);
    }
  });
  return { pcm: x, sr, chords: CH, bpm: BPM };
}
function strum(midi, sr) { const x = new Float32Array(sr * 2.2); midi.filter(v => v !== null).forEach((v, i) => pluck(x, sr, i * .035, v, 2, .3)); return x; }
root.Demo = { song, strum };
if (typeof module !== 'undefined') module.exports = root.Demo;
})(typeof window !== 'undefined' ? window : globalThis);
