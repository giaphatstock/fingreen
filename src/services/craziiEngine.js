/**
 * CRAZII ENGINE — FINGREEN 1:1 CLEAN EDITION (AUTO MTF)
 * Bản cập nhật mới nhất chuẩn Pine Script v6:
 * 1. Tự chuyển mốc theo khung thời gian (AUTO MTF: M5 -> H1 -> H4 -> 1D)
 *    - Tier 1: M1 - M15 (<=900s) -> Phiên Ngày 1D (tierMult = 1.0, Tag: OP)
 *    - Tier 2: M30 - 1H (<=3600s) -> Phiên Tuần 1W (tierMult = 3.0, Tag: OP (1W))
 *    - Tier 3: 2H - 12H gồm 4H (<=43200s) -> Phiên Tháng 1M (tierMult = 6.0, Tag: OP (1M))
 *    - Tier 4: 1D (<=86400s) -> Phiên Quý 3M (tierMult = 11.0, Tag: OP (3M))
 *    - Tier 5: 1W+ (>86400s) -> Phiên Năm 12M (tierMult = 22.0, Tag: OP (1Y))
 * 2. CRAZII KSI + KCX_3.0 COMBO (Biểu đồ phụ / Volume dưới)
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

// =============================================================================
// 2. ĐỘNG CƠ TÍNH TOÁN CHÍNH CRAZII AUTO MTF
// =============================================================================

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
    timeframe = 'M5',
    mtfMode = 'Tự chuyển mốc theo khung (M5:1D | H1:1W | H4:1M | 1D:3M)',
    preset = symbol === 'XAUUSD' ? 'XAUUSD Gold (0.40% OP)' : 'Crypto 24/7 (ATR14 / 3.5)',
    ktrPct = 0.40,
    opMode = 'Daily Open (1D)',
    tz = 'UTC+7',
    mlpMode = 'Body Midpoint (O+C)/2',
    actSide = true,
    emaSc = 1.0,
    diaSens = 1.0,
    diaCool = 4,
    momLen = 10,
    xtreme = -300.0,
    ksiScale = 60.0,
  } = options;

  // 1. Phân tầng khung thời gian tự động (Auto MTF)
  const tfSecMap = {
    M1: 60,
    M5: 300,
    M15: 900,
    M30: 1800,
    H1: 3600,
    '1H': 3600,
    H4: 14400,
    '4H': 14400,
    D1: 86400,
    '1D': 86400,
    W1: 604800,
    '1W': 604800,
  };
  const tfSec = tfSecMap[timeframe] || 300;

  const isAutoMtf = mtfMode === 'Tự chuyển mốc theo khung (M5:1D | H1:1W | H4:1M | 1D:3M)';
  const hideBigTf = (mtfMode === 'Chỉ hiện đường trên M1-M15 (Tự ẩn từ M30/H1/H4/1D+)') && (tfSec > 900);

  // Phân cấp Tier: 1 = M1-M15 (1D), 2 = M30-1H (1W), 3 = 2H-12H gồm 4H (1M), 4 = 1D (3M), 5 = 1W+ (12M)
  const tfTier = !isAutoMtf ? 1 : (tfSec <= 900 ? 1 : tfSec <= 3600 ? 2 : tfSec <= 43200 ? 3 : tfSec <= 86400 ? 4 : 5);

  const opTag = tfTier === 1 ? 'OP' :
    tfTier === 2 ? 'OP (1W)' :
    tfTier === 3 ? 'OP (1M)' :
    tfTier === 4 ? 'OP (3M)' : 'OP (1Y)';

  const tierMult = tfTier === 1 ? 1.0 :
    tfTier === 2 ? 3.0 :
    tfTier === 3 ? 6.0 :
    tfTier === 4 ? 11.0 : 22.0;

  const n = bars.length;
  const closes = bars.map(b => b.close);
  const mintick = symbol === 'XRPUSD' ? 0.0001 : 0.01;

  // 2. Tính 10-EMA R3
  const emaPeriods = [2, 3, 5, 8, 10, 13, 15, 20, 25, 30].map(p =>
    Math.max(2, Math.round(p * emaSc))
  );
  const emas = emaPeriods.map(p => calcEMA(closes, p));

  // 3. Tính RSI & MACD
  const rsi = calcRSI(closes, 14);
  const rsiEma9 = calcEMA(rsi, 9);
  const { hist: mH } = calcMACD(closes, 12, 26, 9);

  // 4. Tính CCI & WPR cho KCX
  const cci = calcCCI(bars, momLen);
  const wpr5 = calcWPR(bars, 5);
  const wpr8 = calcWPR(bars, 8);
  const wpr10 = calcWPR(bars, 10);
  const wpr14 = calcWPR(bars, 14);

  // 5. Volume SMA & ATR
  const volumes = bars.map(b => b.volume || 0);
  const volSma = calcSMA(volumes, 20);
  const atr14 = calcATR(bars, 14);

  // 6. Tính Session Keys theo múi giờ UTC+7
  const getSessionKey = (timeVal, tier) => {
    const d = new Date(timeVal * 1000);
    const utcMs = d.getTime() + (d.getTimezoneOffset() * 60000);
    const targetMs = utcMs + (7 * 3600000); // UTC+7
    const tDate = new Date(targetMs);
    const y = tDate.getUTCFullYear();
    const m = tDate.getUTCMonth(); // 0..11
    const dt = tDate.getUTCDate();

    if (tier === 1) {
      // Ngày mới: YYYYMMDD
      return y * 10000 + (m + 1) * 100 + dt;
    } else if (tier === 2) {
      // Tuần mới: mốc thứ Hai đầu tuần
      const dow = tDate.getUTCDay(); // 0: CN, 1: T2..
      const diffToMon = dow === 0 ? 6 : dow - 1;
      const monMs = targetMs - diffToMon * 86400000;
      const monDate = new Date(monMs);
      return monDate.getUTCFullYear() * 10000 + (monDate.getUTCMonth() + 1) * 100 + monDate.getUTCDate();
    } else if (tier === 3) {
      // Tháng mới: YYYYMM
      return y * 100 + (m + 1);
    } else if (tier === 4) {
      // Quý mới (3 Tháng): YYYYQ (Q = 0..3)
      return y * 10 + Math.floor(m / 3);
    } else {
      // Năm mới: YYYY
      return y;
    }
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
  let lastSessKey = -1;
  let currentOP = bars[0].open;

  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const sKey = getSessionKey(b.time, tfTier);

    const isNewSess = sKey !== lastSessKey && lastSessKey !== -1;
    if (isNewSess) {
      prevO = curO;
      prevH = curH;
      prevL = curL;
      prevC = bars[i - 1].close;
      currentOP = b.open;
      curO = b.open;
      curH = b.high;
      curL = b.low;
      lastSessKey = sKey;
    } else {
      if (lastSessKey === -1) {
        lastSessKey = sKey;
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

    // KTR Step với hệ số bậc tierMult
    let baseStep = currentOP * 0.0040;
    if (preset === 'XAUUSD Gold (0.40% OP)' || symbol === 'XAUUSD') {
      baseStep = currentOP * 0.0040;
    } else if (preset === 'Indices / Nikkei (0.344% OP)') {
      baseStep = currentOP * 0.003444;
    } else if (preset === 'Forex Majors (ATR14 / 4)') {
      baseStep = (atr14[i] || currentOP * 0.004) / 4.0;
    } else if (preset === 'Crypto 24/7 (ATR14 / 3.5)') {
      baseStep = (atr14[i] || currentOP * 0.004) / 3.5;
    } else {
      baseStep = currentOP * (ktrPct / 100.0);
    }

    const ktrStep = baseStep * tierMult;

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

  // 7. Tính nến Vàng / Đỏ (Bull Votes 10-EMA) & Diamonds & KCX & KSI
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

  // 8. Cấu trúc nến chuẩn Lightweight Charts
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

  // 9. Dữ liệu cho Subpane (BOYS BUYING & KCX 3.0)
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

  // 10. Mức giá Level trên cây nến cuối cùng (kèm logic Auto MTF)
  const lastIdx = n - 1;
  const lastClose = closes[lastIdx];
  const lastOP = opPrices[lastIdx];
  const isAboveOP = lastClose >= lastOP;
  const allowLvls = !hideBigTf;

  const latestLevels = {
    op: { value: lastOP, color: '#FFFFFF', tag: opTag, style: 'dotted', show: allowLvls },
    mlp: { value: mlpPrices[lastIdx], color: '#F7E98E', tag: 'MLP', style: 'dotted', show: allowLvls },
    pivot01: {
      value: pivot01s[lastIdx],
      color: '#00C8D7',
      tag: 'Pivot 01',
      style: 'solid',
      show: allowLvls && (!actSide || isAboveOP),
    },
    pivot02: {
      value: pivot02s[lastIdx],
      color: '#E91E63',
      tag: 'Pivot 02',
      style: 'solid',
      show: allowLvls && (!actSide || !isAboveOP),
    },
    kcb01: { value: kcb01s[lastIdx], color: '#B3D9EA', tag: 'KCB 01', style: 'solid', show: allowLvls },
    ktrP1: { value: ktrP1s[lastIdx], color: '#76FF03', tag: 'KTR+1', style: 'dashed', show: allowLvls && (!actSide || isAboveOP) },
    ktrP2: { value: ktrP2s[lastIdx], color: '#F5E614', tag: 'KTR+2', style: 'dashed', show: allowLvls && (!actSide || isAboveOP) },
    ktrP3: { value: ktrP3s[lastIdx], color: '#D4A017', tag: 'KTR+3', style: 'dashed', show: allowLvls && (!actSide || isAboveOP) },
    ktrM1: { value: ktrM1s[lastIdx], color: '#76FF03', tag: 'KTR-1', style: 'dashed', show: allowLvls && (!actSide || !isAboveOP) },
    ktrM2: { value: ktrM2s[lastIdx], color: '#F5E614', tag: 'KTR-2', style: 'dashed', show: allowLvls && (!actSide || !isAboveOP) },
    ktrM3: { value: ktrM3s[lastIdx], color: '#D4A017', tag: 'KTR-3', style: 'dashed', show: allowLvls && (!actSide || !isAboveOP) },
    priceLine: { value: lastClose, color: '#888E99', tag: 'Price Line', style: 'dashed', show: allowLvls },
  };

  // 11. Điểm Buy/Sell DDKIEN (HUD)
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
    opTag,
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
