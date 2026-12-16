/* Indicador de cicle BTC (ICC) — càlcul. Funciona al navegador i a Node (per als tests). */
(function (root) {
  'use strict';
  const DAY = 864e5;
  const PEAK_OFF = 529.5;   // mediana de dies halving -> pic (371, 525, 546, 534)
  const BOT_OFF = -520.5;   // mediana de dies fons -> halving següent (-376, -542, -513, -528)
  const SELL_W = 45, BUY_W = 120, ALERT_DAYS = 120;
  const M_BULL = 1.5, M_BUY = 1.3, M_STRONG = 1.0, M_DEEP = 0.8;
  const KNOWN_HALVINGS = ['2012-11-28', '2016-07-09', '2020-05-11', '2024-04-20'];

  const toMs = (s) => Date.parse(s + 'T00:00:00Z');
  const toStr = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (s, n) => toStr(toMs(s) + n * DAY);

  // Sèrie diària contínua a partir de {start, closes} + un mapa de dates noves -> preu
  function buildDaily(hist, extra) {
    const map = new Map();
    let t = toMs(hist.start);
    for (const c of hist.closes) { map.set(toStr(t), c); t += DAY; }
    if (extra) for (const [d, p] of extra) if (p > 0) map.set(d, p);
    const dates = [...map.keys()].sort();
    const out = [];
    let cur = dates[0], last = dates[dates.length - 1], prev = null;
    while (cur <= last) {               // omple forats amb l'últim preu conegut
      const p = map.has(cur) ? map.get(cur) : prev;
      out.push({ d: cur, p });
      prev = p; cur = addDays(cur, 1);
    }
    return out;
  }

  // Mitjana de 200 setmanes = mitjana mòbil de 1400 dies (mínim 700 dies)
  function addMA(daily) {
    let sum = 0;
    for (let i = 0; i < daily.length; i++) {
      sum += daily[i].p;
      if (i >= 1400) sum -= daily[i - 1400].p;
      const n = Math.min(i + 1, 1400);
      daily[i].ma = n >= 700 ? sum / n : NaN;
      if (i >= 199) { let s2 = 0; for (let j = i - 199; j <= i; j++) s2 += daily[j].p; daily[i].ma200d = s2 / 200; }
    }
    return daily;
  }

  // Tancaments setmanals (setmana que acaba en diumenge)
  function weekly(daily) {
    const out = [];
    for (const r of daily) {
      const dow = new Date(toMs(r.d)).getUTCDay();
      const label = addDays(r.d, (7 - dow) % 7);
      const last = out[out.length - 1];
      const row = { label, d: r.d, p: r.p, ma: r.ma, m: r.p / r.ma };
      if (last && last.label === label) out[out.length - 1] = row; else out.push(row);
    }
    return out;
  }

  // Finestres de compra i venda a partir de les dates de halving
  function windows(halvings) {
    const W = [];
    for (const h of halvings) {
      const hm = toMs(h);
      W.push({ tipus: 'Venda', halving: h, inici: toStr(hm + Math.ceil(PEAK_OFF - SELL_W) * DAY), fi: toStr(hm + Math.floor(PEAK_OFF + SELL_W) * DAY) });
      W.push({ tipus: 'Compra', halving: h, inici: toStr(hm + Math.ceil(BOT_OFF - BUY_W) * DAY), fi: toStr(hm + Math.floor(BOT_OFF + BUY_W) * DAY) });
    }
    return W.sort((a, b) => (a.inici < b.inici ? -1 : 1));
  }

  function state(dateStr, M, W) {
    const t = dateStr;
    if (!(M > 0)) return 'MANTENIR';
    for (const w of W.filter((r) => r.tipus === 'Venda')) {
      if (w.inici <= t && t <= w.fi) return M >= M_BULL ? 'VENDA' : 'MANTENIR';
      if (addDays(w.inici, -ALERT_DAYS) <= t && t < w.inici) return 'ALERTA VENDA';
    }
    for (const w of W.filter((r) => r.tipus === 'Compra')) {
      if (w.inici <= t && t <= w.fi) return M <= M_STRONG ? 'COMPRA FORTA' : M <= M_BUY ? 'COMPRA' : 'ESPERA';
    }
    return M <= M_DEEP ? 'COMPRA FORTA' : 'MANTENIR';
  }

  // Rellotge del cicle: 0 al fons esperat, 100 al pic esperat
  function clock(dateStr, halvings) {
    const d = toMs(dateStr); let val = NaN;
    const H = halvings.map(toMs);
    for (let k = 0; k < H.length; k++) {
      const b = H[k] + BOT_OFF * DAY, pk = H[k] + PEAK_OFF * DAY;
      const nbot = (k + 1 < H.length ? H[k + 1] : H[k] + 1458 * DAY) + BOT_OFF * DAY;
      const days = (x) => Math.floor(x / DAY);
      if (b <= d && d < pk) val = 100 * days(d - b) / days(pk - b);
      else if (pk <= d && d < nbot) val = 100 * (1 - days(d - pk) / days(nbot - pk));
    }
    return val;
  }

  function compute(hist, extra, halvings) {
    const daily = addMA(buildDaily(hist, extra));
    const W = windows(halvings);
    const wk = weekly(daily).map((r) => ({ ...r, senyal: state(r.label, r.m, W), rellotge: clock(r.label, halvings) }));
    const last = wk[wk.length - 1];
    const lastDay = daily[daily.length - 1];
    const peakCycle = Math.max(...daily.filter((r) => r.d >= KNOWN_HALVINGS[3]).map((r) => r.p));
    const nextOf = (t) => W.filter((w) => w.tipus === t && w.fi >= last.d)[0];
    return { daily, weekly: wk, windows: W, last, lastDay, peakCycle, compra: nextOf('Compra'), venda: nextOf('Venda'),
      mayer: lastDay.p / lastDay.ma200d };
  }

  const api = { compute, windows, state, clock, weekly, buildDaily, addMA, addDays, toMs, toStr, KNOWN_HALVINGS,
    PARAMS: { PEAK_OFF, BOT_OFF, SELL_W, BUY_W, ALERT_DAYS, M_BULL, M_BUY, M_STRONG, M_DEEP } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ICC = api;
})(typeof window !== 'undefined' ? window : globalThis);
