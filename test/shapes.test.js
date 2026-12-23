const test = require('node:test'), assert = require('assert'), E = require('../engine.js'), G = require('../guitar.js');
test('ทุกคอร์ดมีรูปจับ และทุกโน้ตที่ดังอยู่ในคอร์ด', () => {
  for (let r = 0; r < 12; r++) for (const q of E.QUAL) {
    const list = G.shapes(r, q.id), nm = E.noteName(r) + q.id; assert(list.length, nm);
    for (const s of list) {
      const pcs = new Set(s.midi.filter(m => m !== null).map(m => (m - r + 120) % 12)), at = nm + ' ' + s.frets;
      for (const p of pcs) assert(q.iv.includes(p), at);
      for (const iv of q.iv) if (iv !== 7) assert(pcs.has(iv), at + ' ขาด ' + iv);
      const u = s.frets.filter(f => f > 0); assert(Math.max(...u) - Math.min(...u) <= 3, at);
      const seen = {}; s.frets.forEach((f, i) => { if (f > 0) { const g = s.fingers[i]; assert(g >= 1 && g <= 4, at); assert(seen[g] === undefined || seen[g] === f, at + ' นิ้วซ้ำ ' + s.fingers); seen[g] = f; if (!s.barre && s.fingers.filter(z => z === g).length > 1) assert.fail(at); } });
    }
  }
});
