{
const E = window.Engine, G = window.Guitar, $ = id => document.getElementById(id), { NQ, NONE, QUAL } = E, audio = $('audio');
const ROMAN = ['I', 'bII', 'II', 'bIII', 'III', 'IV', 'bV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
let store = {}; try { store = JSON.parse(localStorage.getItem('chord-finder') || '{}'); } catch {}
const set = Object.assign({ simple: true, capo: 0, trans: 0, lefty: false, acc: '', meter: 4, vo: {} }, store.set), lib = Array.isArray(store.lib) ? store.lib : [];
// ข้อมูลที่บันทึกก่อนมีคอร์ด add9 ใช้เลขคอร์ดแบบ 8 ชนิดต่อราก
for (const l of lib) if (!l.nq) { l.labels = l.labels.map(c => c === 96 ? NONE : ((c / 8) | 0) * NQ + c % 8); l.nq = NQ; }
if (set.nq !== NQ) { set.vo = {}; set.nq = NQ; }
const persist = () => { try { localStorage.setItem('chord-finder', JSON.stringify({ set, lib })); return true; } catch { return false; } };
let song = null, cur = -1, shown = NONE, undo = [], rec = null, url = null, ac = null, busy = false;

// ---------- โมเดล (เธรดแยก หรือเธรดหลักถ้าเบราว์เซอร์ไม่ให้) ----------
const brain = (() => {
  let ready = null, w = null, id = 0, local = null; const wait = new Map();
  const inline = () => new Promise((ok, no) => { w = null; const s = document.createElement('script'); s.src = 'model.js'; s.onload = () => { try { window.BTC.init(window.BTC_MODEL); ok(); } catch (e) { no(e); } }; s.onerror = no; document.head.append(s); });
  const load = () => ready = ready || new Promise((ok, no) => {
    try { w = new Worker('worker.js'); } catch { inline().then(ok, no); return; }
    let up = false; w.onerror = () => { if (!up) { up = true; inline().then(ok, no); } };
    w.onmessage = e => { const m = e.data; if (m.type === 'ready') { up = true; ok(); return; } const h = wait.get(m.id); if (!h) return; if (m.type === 'progress') h.progress(m.p); else { wait.delete(m.id); m.type === 'done' ? h.ok(m.result) : h.no(new Error(m.message)); } };
  }).catch(e => { ready = null; throw e; });
  const ask = (m, progress) => new Promise((ok, no) => { m.id = ++id; wait.set(m.id, { ok, no, progress }); w.postMessage(m); });
  return {
    load,
    async analyze(pcm, sr, opt, progress) { await load(); return w ? ask({ type: 'analyze', pcm, sr, opt }, progress) : E.analyze(pcm, sr, { ...opt, progress }); },
    start(opt) { if (w) w.postMessage({ type: 'start', opt }); else local = new E.Live(opt); },
    live(pcm, sr, end) { return w ? ask({ type: 'live', pcm, sr, end }) : Promise.resolve(local.push(pcm, sr, end)); },
  };
})();

// ---------- วาดคอกีตาร์ ----------
let uid = 0;
function neck(s, mini) {
  const W = mini ? 150 : 400, H = mini ? 170 : 330, m = mini ? 28 : 66, top = mini ? 24 : 34, rows = 4, fh = (H - top - (mini ? 6 : 8)) / rows, gap = (W - 2 * m) / 5, id = 'w' + ++uid;
  const X = i => m + (set.lefty ? 5 - i : i) * gap, Y = f => top + (f - s.base + .5) * fh, r = mini ? 9.5 : 21, pad = mini ? 12 : 28, L = m - pad, R = W - m + pad;
  let o = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><linearGradient id="${id}" x2="1" y2="0"><stop offset="0" stop-color="#2a1511"/><stop offset=".25" stop-color="#4b2a20"/><stop offset=".8" stop-color="#41231b"/><stop offset="1" stop-color="#1f0f0c"/></linearGradient></defs><rect x="${L}" y="${top}" width="${R - L}" height="${H - top}" fill="url(#${id})"/>`;
  if (!mini) for (let i = 0; i < 9; i++) { const x = L + 12 + i * (R - L - 24) / 8; o += `<path d="M${x} ${top}q${i % 2 ? 7 : -6} 130 ${i % 3 - 1} ${H - top}" stroke="#1d0d09" stroke-opacity=".35" stroke-width="${1 + i % 3}" fill="none"/>`; }
  for (let f = 0; f < rows; f++) { const n = s.base + f; if ([3, 5, 7, 9, 12].includes(n)) o += `<circle cx="${W / 2}" cy="${top + (f + .5) * fh}" r="${mini ? 5 : 11}" fill="#dcd5cb" opacity=".55"/>`; o += `<rect x="${L}" y="${top + (f + 1) * fh - 2}" width="${R - L}" height="${mini ? 2 : 5}" fill="#c9c5bf"/>`; if (!mini) o += `<rect x="${L}" y="${top + (f + 1) * fh + 1}" width="${R - L}" height="2" fill="#716a64"/>`; }
  if (s.base === 1) o += `<rect x="${L}" y="${top - (mini ? 5 : 9)}" width="${R - L}" height="${mini ? 6 : 11}" rx="2" fill="#f6efe2"/>`;
  const label = (f, y) => `<text x="${set.lefty ? R + 4 : L - 4}" y="${y}" text-anchor="${set.lefty ? 'start' : 'end'}" dominant-baseline="central" font-size="${mini ? 13 : 19}" font-weight="600" fill="${mini ? 'currentColor' : '#fff'}">${f}</text>`;
  for (let f = 0; f < rows; f++) if (!mini || (f === 0 && s.base > 1)) o += label(s.base + f, top + (f + .5) * fh);
  for (let i = 0; i < 6; i++) { const w = (mini ? .5 : 1) * (4.4 - i * .55); o += `<rect x="${X(i) - w / 2}" y="${top - 8}" width="${w}" height="${H}" fill="${i < 3 ? '#d9b98a' : '#e9e9ea'}" opacity="${s.frets[i] < 0 ? .4 : 1}"/>`; }
  s.frets.forEach((f, i) => { if (f <= 0) o += `<text x="${X(i)}" y="${mini ? 11 : 15}" text-anchor="middle" dominant-baseline="central" font-size="${mini ? 14 : 23}" font-weight="600" fill="${mini ? 'currentColor' : '#fff'}">${f ? '×' : '○'}</text>`; });
  if (s.barre) { const a = X(s.barre.from), b = X(s.barre.to); o += `<rect x="${Math.min(a, b) - r}" y="${Y(s.barre.fret) - r}" width="${Math.abs(b - a) + 2 * r}" height="${2 * r}" rx="${r}" fill="#fff"/>`; }
  s.frets.forEach((f, i) => { if (f > 0 && !(s.barre && f === s.barre.fret && i !== s.barre.from)) o += `<circle cx="${X(i)}" cy="${Y(f)}" r="${r}" fill="#fff"/><text x="${X(i)}" y="${Y(f) + 1}" text-anchor="middle" dominant-baseline="central" font-size="${mini ? 13 : 26}" font-weight="600" fill="#8f1d12">${s.fingers[i]}</text>`; });
  return o + '</svg>';
}
const EMPTY = { frets: Array(6).fill(0).map(() => NaN), fingers: [], base: 1, barre: null, midi: [] };

// ---------- แปลงคอร์ดที่ได้ยิน -> คอร์ดที่จับ (คีย์ + คาโป) ----------
const off = () => set.trans - set.capo;
const keyShown = () => song && song.key ? { root: ((song.key.root + off()) % 12 + 12) % 12, minor: song.key.minor } : null;
const spell = k => set.acc || k;                    // '#' หรือ 'b' ที่เลือกไว้ ถ้าไม่ได้เลือกใช้ตามคีย์
const play = c => E.shift(c, off()), nm = c => E.name(play(c), spell(keyShown()));
function shapeOf(c) { const p = play(c), l = G.shapes((p / NQ) | 0, QUAL[p % NQ].id), i = (set.vo[p] || 0) % l.length; return { s: l[i], i, n: l.length, p }; }
function show(c) {
  shown = c; $('name').textContent = c === NONE ? '–' : nm(c); $('name').style.fontSize = $('name').textContent.length > 2 ? 'clamp(46px,14vw,64px)' : '';
  if (c === NONE) { $('neck').innerHTML = neck(EMPTY); $('vno').textContent = ''; $('vprev').disabled = $('vnext').disabled = true; return; }
  const v = shapeOf(c); $('neck').innerHTML = neck(v.s); $('vno').textContent = `แบบ ${v.i + 1}/${v.n}`; $('vprev').disabled = $('vnext').disabled = v.n < 2;
}
function turn(d) { if (shown === NONE) return; const v = shapeOf(shown); set.vo[v.p] = (v.i + d + v.n) % v.n; persist(); show(shown); cards(); }

// ---------- หน้าเพลง ----------
const run = i => { let a = i, b = i; while (a > 0 && song.labels[a - 1] === song.labels[i]) a--; while (b + 1 < song.labels.length && song.labels[b + 1] === song.labels[i]) b++; return [a, b]; };
function used() { const m = new Map(); song.labels.forEach(c => { if (c !== NONE) m.set(c, (m.get(c) || 0) + 1); }); return m; }
function bars() { const o = [], p = song.phase % set.meter; if (p) o.push([0, p]); for (let i = p; i < song.labels.length; i += set.meter) o.push([i, Math.min(song.labels.length, i + set.meter)]); return o; }
function mainLoop() {                              // ท่อน 4 ห้องที่วนซ้ำบ่อยที่สุด
  const b = bars().map(([a, z]) => { const n = {}; for (let i = a; i < z; i++) n[song.labels[i]] = (n[song.labels[i]] || 0) + 1; return +Object.keys(n).sort((x, y) => n[y] - n[x])[0]; });
  const cnt = new Map(); for (let i = 0; i + 4 <= b.length; i++) { const w = b.slice(i, i + 4); if (w.includes(NONE) || new Set(w).size < 2) continue; const k = w.join(); cnt.set(k, (cnt.get(k) || 0) + 1); }
  const best = [...cnt].sort((x, y) => y[1] - x[1])[0]; return best && best[1] > 1 ? best[0].split(',').map(Number) : null;
}
const roman = c => { const r = ROMAN[(((c / NQ) | 0) - song.key.root + 12) % 12], q = QUAL[c % NQ]; return (q.iv[1] === 3 ? r.replace(/[IV]+/, a => a.toLowerCase()) : r) + (q.id === 'm' ? '' : q.id.replace(/^m(?!aj)/, '')); };
function cards() {
  if (!song) return;
  $('cards').innerHTML = [...used()].sort((a, b) => b[1] - a[1]).map(([c]) => `<button data-c="${c}"><b>${nm(c)}</b>${neck(shapeOf(c).s, true)}</button>`).join('') || '<p>ไม่พบคอร์ดในเสียงนี้</p>';
}
function hint() {
  const u = used(), cost = k => { let s = k * .05, n = 0; u.forEach((w, c) => { const p = E.shift(c, set.trans - k); s += w * Math.min(...G.shapes((p / NQ) | 0, QUAL[p % NQ].id).map(v => v.cost)); n += w; }); return s / Math.max(1, n); };
  let b = 0; for (let k = 1; k <= 5; k++) if (cost(k) < cost(b) - .15) b = k;
  const el = $('hint'); el.hidden = !u.size || b === set.capo || cost(set.capo) - cost(b) < .15; if (el.hidden) return;
  el.dataset.k = b; el.textContent = `${b ? 'หนีบคาโปช่อง ' + b : 'ไม่ใช้คาโป'} แล้วจับง่ายกว่า: ${[...u].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([c]) => E.name(E.shift(c, set.trans - b), spell({ root: ((song.key ? song.key.root : 0) + set.trans - b + 24) % 12, minor: song.key && song.key.minor }))).join(' ')}`;
}
function render() {
  $('easy').setAttribute('aria-pressed', set.simple); $('full').setAttribute('aria-pressed', !set.simple); $('lefty').setAttribute('aria-pressed', set.lefty); document.querySelectorAll('#acc button').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === set.acc));
  $('capo').textContent = set.capo; $('trans').textContent = (set.trans > 0 ? '+' : '') + set.trans; $('meter').textContent = `จังหวะ ${set.meter}/4`; $('undo').disabled = !undo.length;
  if (!song) return;
  const k = song.key, keyTxt = k ? `คีย์ ${E.noteName(k.root + set.trans, spell({ root: (k.root + set.trans + 12) % 12, minor: k.minor }))}${k.minor ? 'm' : ''}` : 'ไม่พบคีย์';
  $('facts').textContent = `${keyTxt} · ${song.steady ? Math.round(song.bpm) + ' BPM' : 'จับจังหวะไม่ได้'} · ${clock(song.duration)}${set.trans ? ' · เปลี่ยนเฉพาะคอร์ด เสียงเพลงยังเป็นคีย์เดิม' : ''}`;
  const lp = mainLoop(); $('loop').innerHTML = lp ? '<p>ทางคอร์ดหลักที่วนซ้ำ</p>' + lp.map(c => `<b>${nm(c)}${k ? `<small>${roman(c)}</small>` : ''}</b>`).join('') : '';
  let prev = null;
  $('chart').innerHTML = bars().map(([a, z]) => {
    const seg = []; for (let i = a; i < z; i++) if (i === a || song.labels[i] !== song.labels[i - 1]) seg.push([i, 1]); else seg[seg.length - 1][1]++;
    return `<div class="bar">${seg.map(([i, n]) => { const c = song.labels[i], same = c === prev; prev = c; return `<button data-b="${i}" data-n="${n}" style="flex-grow:${n}" class="${same ? 'same' : ''}${seg.length > 1 ? ' two' : ''}">${nm(c)}</button>`; }).join('')}</div>`;
  }).join('');
  cards(); hint(); mark(); if (!rec) show(song.labels[Math.max(0, cur)] ?? NONE);
}
function mark() { document.querySelectorAll('#chart button').forEach(b => { const i = +b.dataset.b; b.classList.toggle('on', cur >= i && cur < i + +b.dataset.n); }); }
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function goto(i) {
  if (!song || rec) return; cur = i; const c = song.labels[i] ?? NONE; if (c !== shown) show(c);
  const z = run(i)[1] + 1; $('next').textContent = z < song.labels.length && song.labels[z] !== NONE ? 'ต่อไป ' + nm(song.labels[z]) : ''; mark();
}
function follow() {
  if (song && !rec && song.pcm) {
    const t = audio.currentTime; let i = 0; while (i + 1 < song.beats.length && song.beats[i + 1] <= t + .03) i++;
    if (i !== cur) goto(i); if (document.activeElement !== $('seek') || !audio.paused) $('seek').value = 1000 * t / song.duration; $('time').textContent = clock(t);
  }
  if (!audio.paused) requestAnimationFrame(follow);
}

// ---------- โหลดเสียง ----------
function wav(x, sr) {
  const b = new DataView(new ArrayBuffer(44 + x.length * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); let mx = .01; for (const v of x) mx = Math.max(mx, Math.abs(v));
  w(0, 'RIFF'); b.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) b.setInt16(44 + i * 2, x[i] / mx * 30000, true);
  return new Blob([b], { type: 'audio/wav' });
}
function setBusy(v) { busy = v; $('prog').hidden = !v; $('mic').disabled = v; $('file').disabled = v; if (v) $('prog').firstChild.style.width = '3%'; }
async function load(pcm, sr, blob, title, done) {
  setBusy(true); audio.pause(); $('status').textContent = 'กำลังแกะคอร์ด';
  try {
    const r = await brain.analyze(pcm, sr, { simple: set.simple, meter: set.meter }, p => { $('prog').firstChild.style.width = p * 100 + '%'; });
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob || wav(pcm, sr)); audio.src = url; audio.playbackRate = +$('rate').value;
    song = r; song.pcm = true; undo = []; cur = -1; $('title').value = title; $('player').hidden = false; $('seek').value = 0; $('time').textContent = '0:00'; if (title !== 'เพลงตัวอย่าง') { set.capo = 0; set.trans = 0; persist(); }
    $('strip').hidden = true; const i = song.labels.findIndex(c => c !== NONE); render(); goto(Math.max(0, i));
    $('status').textContent = i < 0 ? 'ไม่ได้ยินคอร์ด ลองให้เสียงดังขึ้นหรือวางใกล้ขึ้น' : done;
  } catch (e) { console.error(e); $('status').textContent = 'วิเคราะห์เสียงนี้ไม่สำเร็จ'; }
  setBusy(false);
}
async function openFile(f) {
  if (!f || busy || rec) return; setBusy(true); audio.pause(); $('status').textContent = 'กำลังอ่านไฟล์';
  try {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, b = await new C(1, 1, 22050).decodeAudioData(await f.arrayBuffer()), x = new Float32Array(b.length);
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / b.numberOfChannels; }
    await load(x, b.sampleRate, f, f.name.replace(/\.[^.]+$/, ''), 'แกะเสร็จแล้ว กดเล่นเพื่อจับตาม');
  } catch (e) { console.error(e); setBusy(false); $('status').textContent = 'เปิดไฟล์นี้ไม่ได้ ลองไฟล์ MP3, WAV หรือ MP4'; }
}

// ---------- ฟังสดจากไมค์ ----------
async function listen() {
  audio.pause(); let st; $('mic').disabled = true;
  try {
    if (!navigator.mediaDevices) throw new DOMException('', 'NotAllowedError');
    const C = window.AudioContext || window.webkitAudioContext, ctx = new C(); ctx.resume();
    try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (e) { ctx.close(); throw e; }
    $('status').textContent = 'กำลังเตรียมตัวแกะคอร์ด'; await brain.load(); brain.start({ simple: set.simple });
    const src = ctx.createMediaStreamSource(st), p = ctx.createScriptProcessor(4096, 1, 1), sr = ctx.sampleRate, win = new Float32Array(Math.round(sr * 10.4));
    rec = { st, ctx, p, sr, parts: [], n: 0, asked: 0, busy: false, key: '', lock: null };
    try { rec.lock = await navigator.wakeLock.request('screen'); } catch {}
    const strip = $('strip'); strip.textContent = ''; strip.hidden = false; $('player').hidden = true; $('next').textContent = ''; show(NONE);
    const R = rec;
    p.onaudioprocess = e => {
      if (rec !== R) return; const d = e.inputBuffer.getChannelData(0); R.parts.push(new Float32Array(d)); R.n += d.length;
      win.copyWithin(0, d.length); win.set(d, win.length - d.length);
      if (R.n / sr > 600) { stop(); return; }
      if (R.busy || R.n < sr || R.n - R.asked < sr * .3) return; R.busy = true; R.asked = R.n;
      brain.live(win.slice(win.length - Math.min(win.length, R.n)), sr, R.n / sr).then(r => {
        R.busy = false; if (rec !== R) return; const t = clock(R.n / sr), seg = r.segments.slice(-40), key = seg.map(g => g.chord).join() + off() + set.acc;
        if (r.chord !== NONE && r.chord !== shown) show(r.chord);
        if (key !== R.key) { R.key = key; strip.replaceChildren(...seg.map(g => { const b = document.createElement('span'); b.textContent = nm(g.chord); return b; })); strip.scrollLeft = 1e6; }
        $('status').textContent = r.chord === NONE ? `กำลังฟัง ${t} · เสียงเบาไป` : `กำลังฟัง ${t}`;
      }, e => { R.busy = false; console.error(e); });
    };
    src.connect(p); p.connect(ctx.destination); st.getAudioTracks()[0].onended = () => rec === R && stop();
    $('mic').classList.add('live'); $('mic').lastElementChild.textContent = 'หยุดและสรุปทางคอร์ด'; $('status').textContent = 'กำลังฟัง'; $('file').disabled = true;
  } catch (e) {
    if (st) st.getTracks().forEach(t => t.stop()); rec = null; console.warn(e);
    $('status').textContent = !st && e.name !== 'NotAllowedError' && e.name !== 'NotFoundError' || st ? 'เริ่มฟังไม่สำเร็จ ลองโหลดหน้าใหม่' : e.name === 'NotFoundError' ? 'ไม่พบไมค์ในเครื่องนี้ กดเปิดคลิปแทนได้' : 'ใช้ไมค์ไม่ได้ ลองอนุญาตไมค์แล้วเปิดในเบราว์เซอร์ Chrome หรือ Safari หรือกดเปิดคลิปแทน';
  }
  $('mic').disabled = false;
}
async function stop() {
  const R = rec; if (!R) return; rec = null; R.p.onaudioprocess = null; R.p.disconnect(); R.st.getTracks().forEach(t => t.stop()); R.ctx.close(); if (R.lock) R.lock.release().catch(() => {});
  $('mic').classList.remove('live'); $('mic').lastElementChild.textContent = 'ฟังจากไมค์'; $('file').disabled = false;
  const x = new Float32Array(R.n); let o = 0; for (const p of R.parts) { x.set(p, o); o += p.length; }
  if (R.n / R.sr < 2) { $('status').textContent = 'สั้นเกินไป ลองฟังอย่างน้อย 10 วินาที'; $('strip').hidden = true; $('player').hidden = !song || !song.pcm; if (song) render(); return; }
  const d = new Date(); await load(x, R.sr, null, `อัดจากไมค์ ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, 'สรุปแล้ว กดเล่นเพื่อฟังซ้ำและจับตาม');
}

// ---------- เพลงที่บันทึก ----------
function library() {
  $('libwrap').hidden = !lib.length; $('lib').textContent = '';
  lib.forEach((s, i) => { const li = document.createElement('li'), a = document.createElement('button'), b = document.createElement('button'); a.textContent = s.title; b.textContent = 'ลบ'; b.setAttribute('aria-label', 'ลบ ' + s.title);
    a.onclick = () => { if (rec || busy) return; audio.pause(); song = { ...s, labels: [...s.labels], beats: [...s.beats] }; delete song.pcm; undo = []; cur = -1; set.capo = s.capo || 0; set.trans = s.trans || 0; set.meter = s.meter || 4; $('title').value = s.title; $('player').hidden = true; persist(); render(); goto(Math.max(0, song.labels.findIndex(c => c !== NONE))); $('status').textContent = 'แตะห้องในทางคอร์ดเพื่อดูรูปจับ'; scrollTo(0, 0); };
    b.onclick = () => { lib.splice(i, 1); persist(); library(); }; li.append(a, b); $('lib').append(li); });
}

// ---------- ปุ่ม ----------
$('mic').onclick = () => rec ? stop() : listen();
$('file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); openFile(e.dataTransfer.files[0]); });
$('play').onclick = () => audio.paused ? audio.play().catch(() => { $('status').textContent = 'เล่นเสียงไม่ได้'; }) : audio.pause();
audio.onplay = () => { $('play').textContent = 'หยุด'; requestAnimationFrame(follow); }; audio.onpause = () => { $('play').textContent = 'เล่น'; };
$('seek').oninput = e => { if (song) { audio.currentTime = e.target.value / 1000 * song.duration; follow(); } };
$('rate').onchange = e => { audio.playbackRate = +e.target.value; };
$('vprev').onclick = () => turn(-1); $('vnext').onclick = () => turn(1);
$('neck').onclick = () => {
  if (shown === NONE || rec) return; const C = window.AudioContext || window.webkitAudioContext; ac = ac || new C(); ac.resume();
  const x = window.Demo.strum(shapeOf(shown).s.midi.map(m => m === null ? null : m + set.capo), 22050), b = ac.createBuffer(1, x.length, 22050), s = ac.createBufferSource(); b.copyToChannel(x, 0); s.buffer = b; s.connect(ac.destination); s.start();
};
$('chart').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.b; if (song.pcm) audio.currentTime = song.beats[i] + .02; goto(i); };
$('cards').onclick = e => { const b = e.target.closest('button'); if (b && !rec) { show(+b.dataset.c); $('stage').scrollIntoView({ block: 'start' }); } };
document.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { const k = b.dataset.s; set[k] = Math.max(k === 'capo' ? 0 : -6, Math.min(k === 'capo' ? 9 : 6, set[k] + +b.dataset.d)); changed(); }; });
const changed = () => { persist(); render(); if (song && !rec) goto(Math.max(0, cur)); if (rec) show(shown); };
$('hint').onclick = e => { set.capo = +e.target.dataset.k; changed(); };
$('acc').onclick = e => { const b = e.target.closest('button'); if (!b) return; set.acc = b.dataset.a; changed(); [...$('eroot').options].forEach((o, i) => { o.textContent = E.noteName(i, spell(keyShown())); }); };
$('lefty').onclick = () => { set.lefty = !set.lefty; changed(); };
const snap = () => { undo.push({ labels: [...song.labels], beats: [...song.beats], feats: song.feats, bpm: song.bpm, phase: song.phase, meter: set.meter, key: song.key, simple: set.simple }); if (undo.length > 50) undo.shift(); };
const simple = v => { if (set.simple === v) return; if (song && song.feats) { snap(); set.simple = v; Object.assign(song, E.decode(song, set)); } else set.simple = v; changed(); };
$('easy').onclick = () => simple(true); $('full').onclick = () => simple(false);
$('undo').onclick = () => { const { meter, simple: s, ...u } = undo.pop(); set.meter = meter; set.simple = s; Object.assign(song, u); cur = Math.min(cur, song.labels.length - 1); changed(); };
$('meter').onclick = () => { if (!song) return; snap(); set.meter = set.meter === 4 ? 3 : 4; song.phase = E.findPhase(song.labels, set.meter); changed(); };
$('shift').onclick = () => { if (!song) return; snap(); song.phase = (song.phase + 1) % set.meter; changed(); };
$('half').onclick = () => { if (!song || song.labels.length < 8) return; snap(); const o = song.phase % 2, pick = a => a.filter((_, i) => i % 2 === o), F = song.feats; 
  if (F) song.feats = pick(F).map((f, i) => { const g = F[2 * i + o + 1]; return g ? f.map((v, k) => (v + g[k]) / 2) : f; });
  song.labels = pick(song.labels); song.beats = pick(song.beats); song.bpm /= 2; song.phase = E.findPhase(song.labels, set.meter); cur = Math.min(cur >> 1, song.labels.length - 1); changed(); };
$('dbl').onclick = () => { if (!song || song.bpm > 250) return; snap(); const two = a => a.flatMap(v => [v, v]), B = song.beats; song.beats = B.flatMap((t, i) => [t, (t + (B[i + 1] ?? song.duration)) / 2]); song.labels = two(song.labels); if (song.feats) song.feats = two(song.feats); song.bpm *= 2; song.phase = E.findPhase(song.labels, set.meter); cur *= 2; changed(); };
$('edit').onclick = () => { if (!song) return; const h = $('editor').hidden = !$('editor').hidden; $('edit').setAttribute('aria-expanded', !h); if (h) return; const c = play(song.labels[Math.max(0, cur)]);
  $('eroot').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i}">${E.noteName(i, spell(keyShown()))}</option>`).join(''); $('equal').innerHTML = QUAL.map((q, i) => `<option value="${i}">${q.id || 'เมเจอร์'}</option>`).join(''); if (c !== NONE) { $('eroot').value = (c / NQ) | 0; $('equal').value = c % NQ; } };
$('apply').onclick = () => { snap(); const [a, b] = run(Math.max(0, cur)), c = E.shift(+$('eroot').value * NQ + +$('equal').value, -off()); for (let i = a; i <= b; i++) song.labels[i] = c; $('editor').hidden = true; $('edit').setAttribute('aria-expanded', false); changed(); };
const segs = () => bars().map(([a, z]) => { const o = []; for (let i = a; i < z; i++) if (i === a || song.labels[i] !== song.labels[i - 1]) o.push({ name: nm(song.labels[i]), beats: 1 }); else o[o.length - 1].beats++; return o; });
function sheetText() {
  const rows = segs().map(b => b.map(z => z.name).join(' ')), out = []; for (let i = 0; i < rows.length; i += 4) out.push('| ' + rows.slice(i, i + 4).join(' | ') + ' |');
  return `${$('title').value}\n${$('facts').textContent}${set.capo ? ' · คาโป ' + set.capo : ''}\n\n${out.join('\n')}\n`;
}
$('copy').onclick = async () => { if (!song) return;
  try { await navigator.clipboard.writeText(sheetText()); $('copy').textContent = 'คัดลอกแล้ว'; } catch { $('copy').textContent = 'คัดลอกไม่ได้'; } setTimeout(() => { $('copy').textContent = 'คัดลอกทางคอร์ด'; }, 1600); };

// ---------- Export ----------
const saver = window.claude && window.claude.use ? window.claude.use('downloads').catch(() => null) : null;
function sheetData() {
  const lp = mainLoop(), k = song.key;
  return { title: $('title').value.trim() || 'ไม่มีชื่อ', facts: `${$('facts').textContent.split(' · เปลี่ยนเฉพาะ')[0]} · จังหวะ ${set.meter}/4`, capo: set.capo, lefty: set.lefty, bars: segs(),
    loop: lp ? lp.map(c => ({ name: nm(c), roman: k ? roman(c) : '' })) : [], shapes: [...used()].sort((a, b) => b[1] - a[1]).map(([c]) => ({ name: nm(c), shape: shapeOf(c).s })) };
}
async function save(filename, data) {
  if (saver) { const d = await saver; if (!d) throw { code: 'unavailable' }; await d.save({ filename, data }); return; }
  const a = document.createElement('a'), u = URL.createObjectURL(data); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
}
$('export').onclick = () => { const h = $('exporter').hidden = !$('exporter').hidden; $('export').setAttribute('aria-expanded', !h); $('xmsg').textContent = ''; };
$('exporter').onclick = async e => {
  const b = e.target.closest('button'); if (!b || !song || rec || busy) return; const all = document.querySelectorAll('#exporter button'), t = b.dataset.x; all.forEach(x => { x.disabled = true; }); $('xmsg').textContent = 'กำลังสร้างไฟล์';
  try {
    const d = sheetData(), name = (d.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 60) || 'ทางคอร์ด') + '.' + t;
    await save(name, t === 'txt' ? new Blob(['\ufeff' + sheetText()], { type: 'text/plain' }) : await window.Sheet[t](d)); $('xmsg').textContent = 'ส่งไฟล์ให้บันทึกแล้ว';
  } catch (err) { console.warn(err); $('xmsg').textContent = err.code === 'declined' ? 'ยกเลิกแล้ว' : err.code === 'rate_limited' ? 'รอสักครู่แล้วกดใหม่' : ['unavailable', 'host_unavailable', 'not_granted', 'capability_disabled', 'capability_removed'].includes(err.code) ? 'หน้านี้บันทึกไฟล์ไม่ได้ ลองเปิดใน Chrome หรือ Safari หรือใช้ปุ่มคัดลอกแทน' : 'สร้างไฟล์ไม่สำเร็จ ลองอีกครั้ง'; }
  all.forEach(x => { x.disabled = false; });
};
$('save').onclick = () => { if (!song || rec || busy) return; const r = v => Math.round(v * 1000) / 1000, s = { title: $('title').value.trim() || 'ไม่มีชื่อ', labels: song.labels, beats: song.beats.map(r), bpm: song.bpm, steady: song.steady, duration: song.duration, key: song.key, phase: song.phase, meter: set.meter, capo: set.capo, trans: set.trans, nq: NQ };
  const i = lib.findIndex(l => l.title === s.title), old = [...lib]; if (i >= 0) lib[i] = s; else lib.unshift(s); const ok = persist(); if (!ok) lib.splice(0, lib.length, ...old); library(); $('save').textContent = ok ? 'บันทึกแล้ว' : 'บันทึกไม่ได้'; setTimeout(() => { $('save').textContent = 'บันทึก'; }, 1600); };

show(NONE); render(); library();
setTimeout(() => { const d = window.Demo.song(); load(d.pcm, d.sr, null, 'เพลงตัวอย่าง', 'เพลงตัวอย่าง กดเล่นดูก่อนได้'); }, 60);
}
