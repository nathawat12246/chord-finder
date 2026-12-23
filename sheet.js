// วาดใบทางคอร์ดลง canvas แล้วแปลงเป็น PDF (A4) หรือรูปภาพ
(function (root) {
'use strict';
const W = 1240, PAGE = 1754, M = 84, RED = '#c22f20', INK = '#231312', MUTE = '#6d4f4b', SOFT = '#f6e7e4';
const TITLE = "Kanit, 'Noto Sans Thai', sans-serif", BODY = "Anuphan, 'Noto Sans Thai', sans-serif";
function fit(c, text, max, size, weight, fam) { do { c.font = `${weight} ${size}px ${fam}`; size -= 2; } while (c.measureText(text).width > max && size > 14); }
function box(c, x, y, w, s, name, lefty) {        // ไดอะแกรมคอร์ดแบบพิมพ์
  const gw = w * .62, gap = gw / 5, x0 = x + (w - gw) / 2 + 8, top = y + 84, fh = 38, X = i => x0 + (lefty ? 5 - i : i) * gap, Y = f => top + (f - s.base + .5) * fh;
  c.fillStyle = INK; c.textAlign = 'center'; fit(c, name, w - 10, 38, 500, TITLE); c.fillText(name, x0 + gw / 2, y + 38);
  c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 6; i++) { c.moveTo(x0 + i * gap, top); c.lineTo(x0 + i * gap, top + 4 * fh); } for (let f = 0; f <= 4; f++) { c.moveTo(x0, top + f * fh); c.lineTo(x0 + gw, top + f * fh); } c.stroke();
  if (s.base === 1) { c.fillStyle = INK; c.fillRect(x0 - 1, top - 7, gw + 2, 8); } else { c.font = `600 22px ${BODY}`; c.textAlign = 'right'; c.fillText(s.base, x0 - 16, top + fh / 2 + 8); }
  c.textAlign = 'center'; c.font = `600 22px ${BODY}`; c.fillStyle = INK; s.frets.forEach((f, i) => { if (f <= 0) c.fillText(f ? '×' : '○', X(i), top - 14); });
  c.fillStyle = RED; if (s.barre) { const a = X(s.barre.from), b = X(s.barre.to), y1 = Y(s.barre.fret); c.lineCap = 'round'; c.strokeStyle = RED; c.lineWidth = 28; c.beginPath(); c.moveTo(a, y1); c.lineTo(b, y1); c.stroke(); }
  s.frets.forEach((f, i) => { if (f > 0 && !(s.barre && f === s.barre.fret && i !== s.barre.from)) { c.fillStyle = RED; c.beginPath(); c.arc(X(i), Y(f), 14, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = `600 19px ${BODY}`; c.fillText(s.fingers[i], X(i), Y(f) + 7); } });
}
// d: { title, facts, capo, loop:[{name,roman}], bars:[[{name,beats}]], shapes:[{name,shape}], lefty }
function blocks(d) {
  const B = [], add = (h, draw) => B.push({ h, draw }), head = t => add(78, (c, y) => { c.fillStyle = INK; c.textAlign = 'left'; c.font = `500 34px ${TITLE}`; c.fillText(t, M, y + 50); });
  add(d.loop && d.loop.length ? 372 : 236, (c, y) => {
    c.fillStyle = RED; c.fillRect(0, y, W, 200); c.fillStyle = '#fff'; c.textAlign = 'left'; const cw = d.capo ? 200 : 0;
    fit(c, d.title, W - 2 * M - cw, 62, 500, TITLE); c.fillText(d.title, M, y + 100); c.font = `400 27px ${BODY}`; c.fillText(d.facts, M, y + 152);
    if (d.capo) { c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(W - M - 176, y + 62, 176, 76, 14); c.fill(); c.fillStyle = INK; c.textAlign = 'center'; c.font = `500 34px ${TITLE}`; c.fillText('คาโป ' + d.capo, W - M - 88, y + 112); }
    if (d.loop && d.loop.length) { c.textAlign = 'left'; c.fillStyle = MUTE; c.font = `400 24px ${BODY}`; c.fillText('ทางคอร์ดหลักที่วนซ้ำ', M, y + 252); let x = M; for (const l of d.loop) { c.fillStyle = INK; c.font = `500 52px ${TITLE}`; c.fillText(l.name, x, y + 314); const w = c.measureText(l.name).width; c.fillStyle = MUTE; c.font = `400 22px ${BODY}`; c.fillText(l.roman || '', x, y + 346); x += Math.max(w, 40) + 50; } }
  });
  head('คอร์ดที่ต้องจับ');
  const n = 7, cw = (W - 2 * M) / n; for (let i = 0; i < d.shapes.length; i += n) add(258, (c, y) => d.shapes.slice(i, i + n).forEach((s, k) => box(c, M + k * cw, y, cw, s.shape, s.name, d.lefty)));
  head('ทางคอร์ด');
  const bw = (W - 2 * M) / 4; for (let i = 0; i < d.bars.length; i += 4) add(92, (c, y) => {
    const row = d.bars.slice(i, i + 4); c.fillStyle = MUTE; c.font = `400 19px ${BODY}`; c.textAlign = 'right'; c.fillText(i + 1, M - 14, y + 47);
    row.forEach((b, k) => { const x = M + k * bw, tot = b.reduce((s, z) => s + z.beats, 0); if (i % 8 === 0) { c.fillStyle = SOFT; c.fillRect(x, y, bw, 76); } c.fillStyle = INK; c.fillRect(x, y, 3, 76); if (k === row.length - 1) c.fillRect(x + bw - 3, y, 3, 76); let p = x; c.textAlign = 'left'; for (const z of b) { const w = bw * z.beats / tot; c.fillStyle = INK; fit(c, z.name, w - 22, b.length > 1 ? 34 : 42, 500, TITLE); c.fillText(z.name, p + 16, y + 52); p += w; } });
  });
  return B;
}
function canvas(h) { const e = document.createElement('canvas'); e.width = W; e.height = h; const c = e.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, h); return [e, c]; }
async function fonts() { try { await Promise.all([`500 40px Kanit`, `400 24px Anuphan`, `600 24px Anuphan`].map(f => document.fonts.load(f, 'กคอร์ดA'))); } catch {} }
async function image(d) { await fonts(); const B = blocks(d), [e, c] = canvas(B.reduce((s, b) => s + b.h, 60)); let y = 0; for (const b of B) { b.draw(c, y); y += b.h; } return e; }
async function pages(d) {
  await fonts(); const P = []; let cur = null, y = 0; const B = blocks(d);
  B.forEach((b, i) => { const need = b.h === 78 && B[i + 1] ? b.h + B[i + 1].h : b.h; if (!cur || y + need > PAGE - 90) { cur = canvas(PAGE); P.push(cur); y = P.length > 1 ? 80 : 0; } b.draw(cur[1], y); y += b.h; });
  P.forEach(([, c], i) => { c.fillStyle = MUTE; c.font = `400 20px ${BODY}`; c.textAlign = 'left'; c.fillText(d.title.slice(0, 60), M, PAGE - 40); c.textAlign = 'right'; c.fillText(`หน้า ${i + 1}/${P.length}`, W - M, PAGE - 40); });
  return P.map(p => p[0]);
}
const blob = (e, type, q) => new Promise((ok, no) => e.toBlob(b => b ? ok(b) : no(new Error('canvas')), type, q));
async function pdf(d) {                           // PDF ขั้นต่ำ: หนึ่งรูป JPEG ต่อหน้า
  const C = await pages(d), parts = [], off = [], enc = new TextEncoder(); let len = 0; const put = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); len += b.length; }, obj = (n, body) => { off[n] = len; put(`${n} 0 obj\n${body}`); };
  put('%PDF-1.4\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>\nendobj\n'); obj(2, `<</Type/Pages/Count ${C.length}/Kids[${C.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>\nendobj\n`);
  for (let i = 0; i < C.length; i++) { const n = 3 + i * 3, j = new Uint8Array(await (await blob(C[i], 'image/jpeg', .92)).arrayBuffer()), s = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>\nendobj\n`); obj(n + 1, `<</Length ${s.length}>>stream\n${s}\nendstream\nendobj\n`); obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${C[i].width}/Height ${C[i].height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); put(j); put('\nendstream\nendobj\n'); }
  const x = len; put(`xref\n0 ${off.length}\n0000000000 65535 f \n${off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${off.length}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
root.Sheet = { pdf, png: async d => blob(await image(d), 'image/png'), pages };
})(window);
