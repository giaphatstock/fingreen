/**
 * CRAZII ENGINE — FINGREEN 1:1 CLEAN EDITION
 * Cài đặt thuật toán Pine Script v6:
 * 1. CRAZII WEB 1:1 — FINGREEN CLEAN EDITION (Biểu đồ chính)
 * 2. CRAZII KSI + KCX_3.0 COMBO — FINGREEN 1:1 (Biểu đồ phụ / Volume dưới)
 */

// =============================================================================
// 1. CÁC HÀM TÍNH TOÁN KỸ THUẬT (TA HELPERS - ZERO REPAINT)
// =============================================================================

export function calcEMA(values, period) {
  const result = new Array(values.length).fill(null);
  const alpha = 2 / (period + 1);
  let prev = null;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || v === undefined || isNaN(v)) continue;
    if (prev === null) {
      prev = v;
      result[i] = v;
    } else {
      prev = alpha * v + (1 - alpha) * prev;
      result[i] = prev;
    }
  }
  return result;
}

export function calcSMA(values, period) {
  const result = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] ?? 0;
    sum += v;
    if (i >= period) {
      sum -= (values[i - period] ?? 0);
    }
    if (i >= period - 1) {
      result[i] = sum / period;
    }
  }
  return result;
}

export function calcRSI(closes, period = 14) {
  const result = new Array(closes.length).fill(50);
  if (closes.length <= period) return result;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;

  result[period] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = 100 - (100 / (1 + rs));
    }
  }
  return result;
}

export function calcMACD(closes, fast = 12, slow = 26, signal = 9) {
  const fastEma = calcEMA(closes, fast);
  const slowEma = calcEMA(closes, slow);
  const macdLine = new Array(closes.length).fill(0);
  for (let i = 0; i < closes.length; i++) {
    if (fastEma[i] !== null && slowEma[i] !== null) {
      macdLine[i] = fastEma[i] - slowEma[i];
    }
  }
  const signalLine = calcEMA(macdLine, signal);
  const hist = new Array(closes.length).fill(0);
  for (let i = 0; i < closes.length; i++) {
    hist[i] = macdLine[i] - (signalLine[i] ?? 0);
  }
  return { macdLine, signalLine, hist };
}

export function calcCCI(bars, period = 10) {
  const n = bars.length;
  const result = new Array(n).fill(0);
  const tp = bars.map(b => (b.high + b.low + b.close) / 3);
  const tpSma = calcSMA(tp, period);

  for (let i = period - 1; i < n; i++) {
    const smaVal = tpSma[i];
    if (smaVal === null) continue;
    let mdSum = 0;
    for (let k = 0; k < period; k++) {
      mdSum += Math.abs(tp[i - k] - smaVal);
    }
    const md = mdSum / period;
    result[i] = md === 0 ? 0 : (tp[i] - smaVal) / (0.015 * md);
  }
  return result;
}

export function calcWPR(bars, period) {
  const n = bars.length;
  const result = new Array(n).fill(-50);
  for (let i = period - 1; i < n; i++) {
    let hh = -Infinity;
    let ll = Infinity;
    for (let k = 0; k < period; k++) {
      const b = bars[i - k];
      if (b.high > hh) hh = b.high;
      if (b.low < ll) ll = b.low;
    }
    const rng = hh - ll;
    result[i] = rng > 0 ? -100 * (hh - bars[i].close) / rng : -50;
  }
  return result;
}

export function calcATR(bars, period = 14) {
  const n = bars.length;
  const tr = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      tr[i] = bars[i].high - bars[i].low;
    } else {
      const h_l = bars[i].high - bars[i].low;
      const h_pc = Math.abs(bars[i].high - bars[i - 1].close);
      const l_pc = Math.abs(bars[i].low - bars[i - 1].close);
      tr[i] = Math.max(h_l, h_pc, l_pc);
    }
  }

  // Wilder RMA
  const atr = new Array(n).fill(0);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i < period) {
      sum += tr[i];
      if (i === period - 1) atr[i] = sum / period;
    } else {
      atr[i] = (atr[i - 1] * (period - 1) + tr[i]) / period;
    }
  }
  return atr;
}

// =============================================================================
// 2. ĐỘNG CƠ TÍNH TOÁN CHÍNH CRAZII
// =============================================================================

export function normalizeTimeToSec(t) {
  if (typeof t === 'number') {
    return t > 1e11 ? Math.floor(t / 1000) : t;
  }
  if (typeof t === 'string') {
    const d = new Date(t);
    return Math.floor(d.getTime() / 1000);
  }
  if (t && typeof t.year === 'number') {
    const d = new Date(Date.UTC(t.year, t.month - 1, t.day));
    return Math.floor(d.getTime() / 1000);
  }
  return Math.floor(Date.now() / 1000);
}

export function computeCrazii(rawBars, options = {}) {
  if (!rawBars || rawBars.length === 0) {
    return {
      bars: [],
      candles: [],
      levels: {},
      diamonds: { blue: [], orange: [] },
      subpane: { boysBuying: [], kcx: [] },
      latestLevels: null,
      hud: null,
    };
  }

  // Chuẩn hóa và làm sạch bars: đảm bảo time là số nguyên giây tăng dần nghiêm ngặt (UTCTimestamp)
  const bars = [];
  const seenTimes = new Set();
  for (const b of rawBars) {
    if (!b || isNaN(b.close)) continue;
    const t = normalizeTimeToSec(b.time || b.timeUnix);
    if (!seenTimes.has(t)) {
      seenTimes.add(t);
      bars.push({
        ...b,
        time: t,
        open: Number(b.open),
        high: Number(b.high),
        low: Number(b.low),
        close: Number(b.close),
        volume: Number(b.volume || 0),
      });
    }
  }
  bars.sort((a, b) => a.time - b.time);

  if (bars.length === 0) {
    return {
      bars: [],
      candles: [],
      levels: {},
      diamonds: { blue: [], orange: [] },
      subpane: { boysBuying: [], kcx: [] },
      latestLevels: null,
      hud: null,
    };
  }

  const {
    symbol = 'XAUUSD',
    preset = symbol === 'XAUUSD' ? 'XAUUSD Gold (0.40% OP)' : 'Crypto 24/7 (ATR14 / 3.5)',
    ktrPct = 0.40,
    opMode = 'Daily Open (1D)',
    tz = 'UTC+7',
    mlpMode = 'Body Midpoint (O+C)/2',
    actSide = true,
    emaSc = 1.0,
    diaSens = 1.0,
    diaCool = 4,
    confirm = true,
    momLen = 10,
    xtreme = -300.0,
    ksiScale = 60.0,
  } = options;

  const n = bars.length;
  const closes = bars.map(b => b.close);
  const mintick = symbol === 'XRPUSD' ? 0.0001 : 0.01;

  // 1. Tính 10-EMA
  const emaPeriods = [2, 3, 5, 8, 10, 13, 15, 20, 25, 30].map(p =>
    Math.max(2, Math.round(p * emaSc))
  );
  const emas = emaPeriods.map(p => calcEMA(closes, p));

  // 2. Tính RSI & MACD
  const rsi = calcRSI(closes, 14);
  const rsiEma9 = calcEMA(rsi, 9);
  const { hist: mH } = calcMACD(closes, 12, 26, 9);

  // 3. Tính CCI & WPR cho KCX
  const cci = calcCCI(bars, momLen);
  const wpr5 = calcWPR(bars, 5);
  const wpr8 = calcWPR(bars, 8);
  const wpr10 = calcWPR(bars, 10);
  const wpr14 = calcWPR(bars, 14);

  // 4. Volume SMA
  const volumes = bars.map(b => b.volume || 0);
  const volSma = calcSMA(volumes, 20);
  const atr14 = calcATR(bars, 14);

  // 5. Tính Session (OP, MLP, Pivot 01, Pivot 02, KTR, KCB)
  // Quản lý ngày theo UTC+7
  const getDayKey = (timeVal) => {
    let d;
    if (typeof timeVal === 'number') {
      // Nếu là giây hay ms
      d = new Date(timeVal > 1e11 ? timeVal : timeVal * 1000);
    } else if (typeof timeVal === 'string') {
      d = new Date(timeVal);
    } else {
      d = new Date();
    }
    // Chuyển sang UTC+7
    const utcMs = d.getTime() + (d.getTimezoneOffset() * 60000);
    const targetMs = utcMs + (7 * 3600000);
    const targetDate = new Date(targetMs);
    return targetDate.getUTCFullYear() * 10000 + (targetDate.getUTCMonth() + 1) * 100 + targetDate.getUTCDate();
  };

  const opPrices = new Array(n).fill(0);
  const mlpPrices = new Array(n).fill(0);
  const pivot01s = new Array(n).fill(0);
  const pivot02s = new Array(n).fill(0);
  const kcb01s = new Array(n).fill(0);
  const ktrP1s = new Array(n).fill(0);
  const ktrP2s = new Array(n).fill(0);
  const ktrP3s = new Array(n).fill(0);
  const ktrM1s = new Array(n).fill(0);
  const ktrM2s = new Array(n).fill(0);
  const ktrM3s = new Array(n).fill(0);

  let curO = bars[0].open;
  let curH = bars[0].high;
  let curL = bars[0].low;
  let prevO = bars[0].open;
  let prevH = bars[0].high;
  let prevL = bars[0].low;
  let prevC = bars[0].close;
  let lastDayKey = -1;
  let currentOP = bars[0].open;

  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const dKey = getDayKey(b.time);

    const isNewDay = dKey !== lastDayKey && lastDayKey !== -1;
    if (isNewDay) {
      prevO = curO;
      prevH = curH;
      prevL = curL;
      prevC = bars[i - 1].close;
      currentOP = b.open;
      curO = b.open;
      curH = b.high;
      curL = b.low;
      lastDayKey = dKey;
    } else {
      if (lastDayKey === -1) {
        lastDayKey = dKey;
        currentOP = b.open;
      }
      curH = Math.max(curH, b.high);
      curL = Math.min(curL, b.low);
    }

    opPrices[i] = currentOP;

    // MLP
    const mlp = mlpMode === 'Body Midpoint (O+C)/2'
      ? (prevO + prevC) * 0.5
      : (prevH + prevL) * 0.5;
    mlpPrices[i] = mlp;

    // Pivot 01 / 02
    const prevRng = Math.max(prevH - prevL, mintick);
    const floorP = (prevH + prevL + prevC) / 3.0;
    const piv1 = floorP + prevRng;
    const piv2 = 2.0 * floorP - prevH;
    pivot01s[i] = piv1;
    pivot02s[i] = piv2;

    // KTR step
    let ktrStep = currentOP * 0.0040;
    if (preset === 'XAUUSD Gold (0.40% OP)' || symbol === 'XAUUSD') {
      ktrStep = currentOP * 0.0040;
    } else if (preset === 'Indices / Nikkei (0.344% OP)') {
      ktrStep = currentOP * 0.003444;
    } else if (preset === 'Forex Majors (ATR14 / 4)') {
      ktrStep = (atr14[i] || currentOP * 0.004) / 4.0;
    } else if (preset === 'Crypto 24/7 (ATR14 / 3.5)') {
      ktrStep = (atr14[i] || currentOP * 0.004) / 3.5;
    } else {
      ktrStep = currentOP * (ktrPct / 100.0);
    }

    ktrP1s[i] = currentOP + 1.0 * ktrStep;
    ktrP2s[i] = currentOP + 2.0 * ktrStep;
    ktrP3s[i] = currentOP + 3.0 * ktrStep;
    ktrM1s[i] = currentOP - 1.0 * ktrStep;
    ktrM2s[i] = currentOP - 2.0 * ktrStep;
    ktrM3s[i] = currentOP - 3.0 * ktrStep;

    kcb01s[i] = b.close >= currentOP
      ? currentOP + 4.15 * ktrStep
      : currentOP - 4.15 * ktrStep;
  }

  // 6. Tính nến Vàng / Đỏ (Bull Votes 10-EMA) & Diamonds & KCX & KSI
  const isYellowArr = new Array(n).fill(false);
  const candleColors = new Array(n).fill('#E03124');
  const blueDiamonds = [];
  const orangeDiamonds = [];
  const kcxVals = new Array(n).fill(0);
  const ksiVals = new Array(n).fill(0);
  const ksiGreens = new Array(n).fill(false);

  let lastDiaBar = -999;
  let activeDml = null;

  for (let i = 0; i < n; i++) {
    const c = closes[i];
    const b = bars[i];

    // Bull votes từ 10 EMA
    let bullVotes = 0;
    for (let k = 0; k < 10; k++) {
      const eVal = emas[k][i];
      if (eVal !== null && c > eVal) bullVotes++;
    }

    const e3Val = emas[2][i] ?? c;
    const isYel = bullVotes >= 6 && c > e3Val;
    isYellowArr[i] = isYel;
    candleColors[i] = isYel ? '#F5E027' : '#E03124';

    // KSI Green
    const prevHist = i > 0 ? mH[i - 1] : 0;
    const prevRsiVal = i > 0 ? rsi[i - 1] : 50;
    const curRsi = rsi[i];
    const curRsiEma = rsiEma9[i] ?? 50;
    const curHist = mH[i];

    const isKsiGreen = (curHist > 0 && curRsi >= curRsiEma - 2.0) ||
      (curHist > prevHist && prevHist < 0 && curRsi > prevRsiVal);
    ksiGreens[i] = isKsiGreen;

    // KCX Value
    const cciVal = cci[i];
    const w10 = wpr10[i];
    const wSum4 = (wpr5[i] || -50) + (wpr8[i] || -50) + w10 + (wpr14[i] || -50);
    const kcxRaw = 0.30 * wSum4 + 0.70 * Math.min(Math.max(cciVal * 1.65, -400.0), 0.0);
    const kcxVal = (w10 > -40.0 && cciVal > 0.0) ? 0.0 : Math.min(Math.max(kcxRaw, -400.0), 0.0);
    kcxVals[i] = kcxVal;

    // KSI Value (0..4)
    const vs = volSma[i] || 0;
    const v = b.volume || 0;
    const hasVol = v > 0 && vs > 0;
    const relVol = hasVol ? Math.min(Math.max(v / vs, 0.2), 3.0) : 1.0;
    const bodyRatio = Math.abs(b.close - b.open) / Math.max(b.high - b.low, mintick);

    const rawKsi = 0.35 * (bullVotes / 10.0) * 4.0 +
      0.30 * (curRsi / 100.0) * 4.0 +
      0.20 * Math.min(relVol, 2.0) * 2.0 +
      0.15 * bodyRatio * 4.0;
    const ksiVal = Math.min(Math.max(rawKsi, 0.0), 4.0);
    ksiVals[i] = ksiVal;

    // Diamond Conditions
    const prevYel = i > 0 ? isYellowArr[i - 1] : false;
    const ccry = isYel && !prevYel; // Đổi từ Đỏ sang Vàng

    // kcxMin10 (Lowest KCX trong 10 nến)
    let kcxMin10 = 0;
    for (let j = Math.max(0, i - 9); j <= i; j++) {
      if (kcxVals[j] < kcxMin10) kcxMin10 = kcxVals[j];
    }

    // Zebra check (lắc nến)
    let flipCount = 0;
    for (let j = Math.max(1, i - 5); j <= i; j++) {
      if (isYellowArr[j] !== isYellowArr[j - 1]) flipCount++;
    }
    const isZebra = flipCount >= 3;

    const kcxHadDip = kcxMin10 <= (-260.0 / diaSens);
    const canDia = (i - lastDiaBar) >= diaCool;

    const isBlueDia = ccry && isKsiGreen && kcxHadDip && canDia;
    const isOrangeDia = ccry && (b.close > opPrices[i]) && (b.close > mlpPrices[i]) &&
      isKsiGreen && !kcxHadDip && !isZebra && canDia;

    if (isBlueDia) {
      lastDiaBar = i;
      activeDml = b.close;
      blueDiamonds.push({
        time: b.time,
        price: b.low,
        type: 'blueDiamond',
        color: '#4DEEEA',
        yOffset: 12,
      });
    } else if (isOrangeDia) {
      lastDiaBar = i;
      activeDml = b.close;
      orangeDiamonds.push({
        time: b.time,
        price: b.low,
        type: 'orangeDiamond',
        color: '#F4B084',
        char: '❖',
        yOffset: 12,
      });
    }
  }

  // 7. Cấu trúc nến chuẩn Lightweight Charts
  const candles = bars.map((b, i) => {
    const col = candleColors[i];
    return {
      time: b.time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      color: col,
      borderColor: col,
      wickColor: col,
    };
  });

  // 8. Dữ liệu cho Subpane (BOYS BUYING & KCX 3.0)
  const boysBuyingData = bars.map((b, i) => ({
    time: b.time,
    value: ksiVals[i] * ksiScale,
    color: ksiGreens[i] ? '#169C24' : '#D8231B',
  }));

  // KCX Blue (từ 0 xuống tối đa -300)
  const kcxBlueData = bars.map((b, i) => {
    const val = kcxVals[i];
    if (val < 0) {
      return {
        time: b.time,
        value: Math.max(val, xtreme),
        color: '#1E90FF',
      };
    }
    return { time: b.time, value: 0, color: 'transparent' };
  });

  // KCX Green Xtreme (phần chóp vượt dưới -300)
  const kcxGreenData = bars.map((b, i) => {
    const val = kcxVals[i];
    if (val < xtreme) {
      return {
        time: b.time,
        value: val,
        color: '#00C800',
      };
    }
    return null;
  }).filter(Boolean);

  // 9. Lấy các mốc Level mới nhất trên cây nến cuối cùng (phục vụ vẽ đường kẻ toàn màn hình)
  const lastIdx = n - 1;
  const lastClose = closes[lastIdx];
  const lastOP = opPrices[lastIdx];
  const isAboveOP = lastClose >= lastOP;
  const ktrStep = Math.abs(ktrP1s[lastIdx] - lastOP);

  const latestLevels = {
    op: { value: lastOP, color: '#FFFFFF', tag: 'OP', style: 'dotted', show: true },
    mlp: { value: mlpPrices[lastIdx], color: '#F7E98E', tag: 'MLP', style: 'dotted', show: true },
    pivot01: {
      value: pivot01s[lastIdx],
      color: '#00C8D7',
      tag: 'Pivot 01',
      style: 'solid',
      show: !actSide || isAboveOP || pivot01s[lastIdx] <= lastOP * 1.015,
    },
    pivot02: {
      value: pivot02s[lastIdx],
      color: '#E91E63',
      tag: 'Pivot 02',
      style: 'solid',
      show: !actSide || !isAboveOP || pivot02s[lastIdx] >= lastOP * 0.985,
    },
    kcb01: { value: kcb01s[lastIdx], color: '#B3D9EA', tag: 'KCB 01', style: 'solid', show: true },
    ktrP1: { value: ktrP1s[lastIdx], color: '#76FF03', tag: 'KTR+1', style: 'dashed', show: !actSide || isAboveOP },
    ktrP2: { value: ktrP2s[lastIdx], color: '#F5E614', tag: 'KTR+2', style: 'dashed', show: !actSide || isAboveOP },
    ktrP3: { value: ktrP3s[lastIdx], color: '#D4A017', tag: 'KTR+3', style: 'dashed', show: !actSide || isAboveOP },
    ktrM1: {
      value: ktrM1s[lastIdx],
      color: '#76FF03',
      tag: 'KTR-1',
      style: 'dashed',
      show: !actSide || !isAboveOP || Math.abs(lastClose - lastOP) <= ktrStep * 1.2,
    },
    ktrM2: { value: ktrM2s[lastIdx], color: '#F5E614', tag: 'KTR-2', style: 'dashed', show: !actSide || !isAboveOP },
    ktrM3: { value: ktrM3s[lastIdx], color: '#D4A017', tag: 'KTR-3', style: 'dashed', show: !actSide || !isAboveOP },
    priceLine: { value: lastClose, color: '#888E99', tag: 'Price Line', style: 'dashed', show: true },
  };

  // 10. Điểm Buy/Sell DDKIEN (HUD)
  const buyGate = lastClose > lastOP && isYellowArr[lastIdx];
  const sellGate = lastClose < lastOP && !isYellowArr[lastIdx];
  const refDml = activeDml || lastOP;

  const buyScore = buyGate
    ? (2 + (lastClose > mlpPrices[lastIdx] ? 1 : 0) + (ksiGreens[lastIdx] ? 1 : 0) + (lastClose >= refDml ? 1 : 0))
    : 0;
  const sellScore = sellGate
    ? (2 + (lastClose < mlpPrices[lastIdx] ? 1 : 0) + (!ksiGreens[lastIdx] ? 1 : 0) + (lastClose <= refDml ? 1 : 0))
    : 0;

  const hudStatus = buyScore === 5 ? 'BUY BIG 5/5' : buyScore === 4 ? 'BUY 4/5' :
    sellScore === 5 ? 'SELL BIG 5/5' : sellScore === 4 ? 'SELL 4/5' : 'WAIT';
  const hudColor = buyScore >= 4 ? '#00C853' : sellScore >= 4 ? '#E03124' : '#78909C';

  const hud = {
    status: hudStatus,
    color: hudColor,
    isAboveOP,
    isYellow: isYellowArr[lastIdx],
    candleColor: candleColors[lastIdx],
    ksiGreen: ksiGreens[lastIdx],
    kcxVal: kcxVals[lastIdx],
    buyScore,
    sellScore,
  };

  return {
    bars,
    candles,
    levels: latestLevels,
    diamonds: {
      blue: blueDiamonds,
      orange: orangeDiamonds,
      all: [...blueDiamonds, ...orangeDiamonds].sort((a, b) => a.time - b.time),
    },
    subpane: {
      boysBuying: boysBuyingData,
      kcxBlue: kcxBlueData,
      kcxGreen: kcxGreenData,
      xtreme,
      ksiScale,
    },
    hud,
  };
}
