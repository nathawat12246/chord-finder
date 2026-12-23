const test = require('node:test'), assert = require('assert'), E = require('../engine.js'), D = require('../demo.js');
require('../btc.js').init(require('../model.js'));
const s = D.song();
test('วิเคราะห์เพลงตัวอย่างได้คอร์ด คีย์ และจังหวะถูก', async () => {
  const r = await E.analyze(s.pcm, s.sr, { simple: true }), bar = 240 / s.bpm; let ok = 0;
  s.chords.forEach((c, i) => { const t = (i + .5) * bar, k = r.beats.findIndex(b => b > t) - 1; ok += E.name(r.labels[k]) === c; });
  assert.equal(ok, s.chords.length, r.labels.map(c => E.name(c)).join(' '));
  assert.equal(E.name(r.key.root * E.NQ), 'G'); assert(!r.key.minor); assert(Math.abs(r.bpm - s.bpm) < 3, 'bpm ' + r.bpm);
});
test('ฟังสดตามคอร์ดทัน และรายการคอร์ดย้อนหลังถูก', () => {
  const L = new E.Live({ simple: true }), bar = 240 / s.bpm; let ok = 0, n = 0, r;
  for (let t = 1; t < s.chords.length * bar; t += .5) { r = L.push(s.pcm.subarray(Math.max(0, (t - 10.4) * s.sr | 0), t * s.sr | 0), s.sr, t); n++; ok += E.name(r.chord) === s.chords[t / bar | 0]; }
  assert(ok / n > .7, 'ถูก ' + ok / n);
  const want = s.chords.filter((c, i) => c !== s.chords[i - 1]).join(' ');
  assert.equal(r.segments.map(g => E.name(g.chord)).join(' '), want);
});
test('ความเงียบและคลิปสั้นมากไม่พัง', async () => {
  const a = await E.analyze(new Float32Array(44100), 44100); assert(a.labels.every(l => l === E.NONE)); assert.equal(a.key, null);
  await E.analyze(new Float32Array(500), 44100);
});
test('เลือกชื่อโน้ตแบบ # หรือ b ได้', () => {
  const all = k => Array.from({ length: 12 }, (_, i) => E.noteName(i, k)).join(' ');
  assert.equal(all('#'), 'C C# D D# E F F# G G# A A# B'); assert.equal(all('b'), 'C Db D Eb E F Gb G Ab A Bb B');
  assert.equal(E.noteName(10, { root: 5, minor: false }), 'Bb'); assert.equal(E.noteName(6, { root: 7, minor: false }), 'F#');
});
