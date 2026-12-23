// รูปจับกีตาร์: [เฟรตสาย 6→1], [นิ้วสาย 6→1]  (x = ไม่ดีด, 0 = สายเปล่า, นิ้ว 1 ชี้ 2 กลาง 3 นาง 4 ก้อย)
(function (root) {
'use strict';
const OPEN = {
  C: ['x32010', '032010'], D: ['xx0232', '000132'], E: ['022100', '023100'], F: ['xx3211', '003211'], G: ['320003', '210003'], A: ['x02220', '001230'],
  Am: ['x02210', '002310'], Dm: ['xx0231', '000231'], Em: ['022000', '023000'],
  C7: ['x32310', '032410'], D7: ['xx0212', '000213'], E7: ['020100', '020100'], G7: ['320001', '320001'], A7: ['x02020', '002030'], B7: ['x21202', '021304'],
  Cmaj7: ['x32000', '032000'], Dmaj7: ['xx0222', '000123'], Emaj7: ['021100', '031200'], Fmaj7: ['xx3210', '003210'], Gmaj7: ['320002', '320001'], Amaj7: ['x02120', '002130'],
  Am7: ['x02010', '002010'], Dm7: ['xx0211', '000211'], Em7: ['020000', '020000'],
  Csus2: ['x30013', '030014'], Dsus2: ['xx0230', '000130'], Asus2: ['x02200', '001200'],
  Csus4: ['x33011', '034011'], Dsus4: ['xx0233', '000134'], Esus4: ['022200', '023400'], Gsus4: ['330013', '230014'], Asus4: ['x02230', '001240'],
  Cadd9: ['x32030', '021030'], Gadd9: ['3x0203', '200103'], Aadd9: ['x02420', '001320'], Eadd9: ['022102', '023104'],
};
// รูปที่เลื่อนได้: ราก (0=C) ของรูปที่เฟรต 0
const MOVE = [
  [4, { '': '022100', m: '022000', 7: '020100', maj7: '021100', m7: '020000', sus4: '022200' }],
  [9, { '': 'x02220', m: 'x02210', 7: 'x02020', maj7: 'x02120', m7: 'x02010', sus4: 'x02230', sus2: 'x02200', dim: 'x0121x' }],
  [0, { add9: 'x3203x' }],
  [2, { '': 'xx0232', m: 'xx0231', 7: 'xx0212', dim: 'xx0131', sus2: 'xx0230', sus4: 'xx0233' }],
];
const TUNE = [40, 45, 50, 55, 59, 64];
const parse = s => [...s].map(c => c === 'x' ? -1 : +c);
function finger(fr) {
  const used = fr.map((f, s) => [f, s]).filter(a => a[0] > 0), lo = Math.min(...used.map(a => a[0])), fi = Array(6).fill(0);
  const low = used.filter(a => a[0] === lo), barre = low.length > 1; let next = 1;
  if (barre) low.forEach(a => { fi[a[1]] = 1; }); else fi[low[0][1]] = 1;
  const rest = used.filter(a => fi[a[1]] === 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]); next = 2;
  rest.forEach((a, i) => { if (a[0] - lo >= 2 && rest.length - i <= 2) next = Math.max(next, 3); fi[a[1]] = Math.min(4, next++); });
  return fi;
}
function make(fr, fi) {
  const used = fr.filter(f => f > 0), lo = Math.min(...used), hi = Math.max(...used), open = fr.includes(0);
  const b = fr.map((f, s) => fi[s] === 1 && f === lo ? s : -1).filter(s => s >= 0);
  return { frets: fr, fingers: fi, base: hi <= 4 ? 1 : lo, barre: b.length > 1 ? { fret: lo, from: b[0], to: b[b.length - 1] } : null, midi: fr.map((f, s) => f < 0 ? null : TUNE[s] + f), open, cost: b.length > 1 && b[b.length - 1] - b[0] >= 3 ? 4 + lo / 4 : b.length > 1 ? 2 : open ? 0 : 3 + lo / 4 };
}
const cache = {};
function shapes(pc, q) {
  const id = pc + '|' + q; if (cache[id]) return cache[id];
  const nm = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][pc] + q, out = [], mv = [];
  if (OPEN[nm]) out.push(make(parse(OPEN[nm][0]), parse(OPEN[nm][1])));
  for (const [r, T] of MOVE) if (T[q]) { const o = (pc - r + 12) % 12; if (o || !OPEN[nm]) { const at = o || 12; if (at <= (q === 'add9' ? 11 : 10)) { const fr = parse(T[q]).map(f => f < 0 ? f : f + at); mv.push([at, make(fr, finger(fr))]); } } }
  mv.sort((a, b) => a[0] - b[0]);
  // รูปเปิดที่ไม่มีในตาราง (เช่น Ddim) ใช้แบบเลื่อนที่เฟรตสูง
  return cache[id] = out.concat(mv.map(a => a[1]));
}
root.Guitar = { shapes, TUNE };
if (typeof module !== 'undefined') module.exports = root.Guitar;
})(typeof window !== 'undefined' ? window : globalThis);
