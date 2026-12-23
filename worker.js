// คำนวณโมเดลในเธรดแยก หน้าจอจึงไม่ค้าง
importScripts('btc.js', 'engine.js', 'model.js');
let live = null;
BTC.init(BTC_MODEL); BTC_MODEL = null; postMessage({ type: 'ready' });
onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === 'analyze') postMessage({ id: m.id, type: 'done', result: await Engine.analyze(m.pcm, m.sr, { ...m.opt, progress: p => postMessage({ id: m.id, type: 'progress', p }) }) });
    else if (m.type === 'start') live = new Engine.Live(m.opt);
    else if (m.type === 'live') postMessage({ id: m.id, type: 'done', result: live.push(m.pcm, m.sr, m.end) });
  } catch (err) { postMessage({ id: m.id, type: 'error', message: String(err) }); }
};
