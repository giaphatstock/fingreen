import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineStyle,
} from 'lightweight-charts';

// Primitive vẽ Kim cương (Blue Diamond ◆ & Orange 4-Diamond ❖) chuẩn Pine Script
class CraziiDiamondPrimitive {
  constructor() {
    this._markers = [];
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
  }

  setMarkers(markers) {
    this._markers = markers;
    if (this._requestUpdate) this._requestUpdate();
  }

  attached({ chart, series, requestUpdate }) {
    this._chart = chart;
    this._series = series;
    this._requestUpdate = requestUpdate;
  }

  detached() {
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
  }

  updateAllViews() {}

  paneViews() {
    return [{
      renderer: () => ({
        draw: (target) => {
          target.useMediaCoordinateSpace(({ context: ctx }) => {
            if (!this._chart || !this._series) return;
            const timeScale = this._chart.timeScale();

            for (const m of this._markers) {
              const x = timeScale.timeToCoordinate(m.time);
              if (x === null || x < -30 || x > ctx.canvas.width + 30) continue;
              const yPrice = this._series.priceToCoordinate(m.price);
              if (yPrice === null) continue;
              const y = yPrice + (m.yOffset || 14);

              if (m.type === 'blueDiamond') {
                // Kim Cương Xanh Lam (#4DEEEA) hình thoi TradingView
                const s = 6.0;
                ctx.save();
                ctx.fillStyle = '#4DEEEA';
                ctx.shadowColor = 'rgba(77, 238, 234, 0.8)';
                ctx.shadowBlur = 6;
                ctx.beginPath();
                ctx.moveTo(x, y - s);
                ctx.lineTo(x + s, y);
                ctx.lineTo(x, y + s);
                ctx.lineTo(x - s, y);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
              } else if (m.type === 'orangeDiamond') {
                // Cụm 4 Kim Cương Cam Đào (❖ #F4B084)
                ctx.save();
                ctx.font = 'bold 15px "Segoe UI Symbol", "Apple Symbols", sans-serif';
                ctx.fillStyle = '#F4B084';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.shadowColor = 'rgba(244, 176, 132, 0.6)';
                ctx.shadowBlur = 4;
                ctx.fillText('❖', x, y);
                ctx.restore();
              }
            }
          });
        }
      })
    }];
  }
}

function ensureTimestamp(timeVal) {
  if (typeof timeVal === 'number') {
    return timeVal > 1e11 ? Math.floor(timeVal / 1000) : Math.floor(timeVal);
  }
  if (typeof timeVal === 'string') {
    const d = new Date(timeVal);
    return Math.floor(d.getTime() / 1000);
  }
  return Math.floor(Date.now() / 1000);
}

function cleanAndSortSeries(dataList) {
  if (!Array.isArray(dataList) || dataList.length === 0) return [];
  const clean = [];
  const seen = new Set();
  for (const item of dataList) {
    if (!item || item.value === undefined || item.value === null) continue;
    const t = ensureTimestamp(item.time);
    if (!isNaN(t) && !seen.has(t)) {
      seen.add(t);
      clean.push({ ...item, time: t });
    }
  }
  clean.sort((a, b) => a.time - b.time);
  return clean;
}

export default function CraziiCryptoChart({
  bars = [],
  symbol = 'XAUUSD',
  timeframe = 'M5',
  craziiData = {},
  theme = 'dark',
  showHud = true,
  onCrosshairMove,
}) {
  const mainContainerRef = useRef(null);
  const subContainerRef = useRef(null);

  // References cho Chart chính
  const mainChartRef = useRef(null);
  const candleSeriesRef = useRef(null);
  const diamondPrimitiveRef = useRef(null);
  const mainPriceLinesRef = useRef([]);

  // References cho Chart phụ (Subpane KSI + KCX)
  const subChartRef = useRef(null);
  const boysBuyingSeriesRef = useRef(null);
  const kcxBlueSeriesRef = useRef(null);
  const kcxGreenSeriesRef = useRef(null);
  const subPriceLinesRef = useRef([]);

  // State tọa độ Y của các đường levels mép trái để vẽ badge
  const [levelPills, setLevelPills] = useState([]);

  // Flag ngăn vòng lặp đồng bộ timeScale
  const isSyncingRef = useRef(false);

  // Cấu hình giao diện chung
  const bgMain = '#0B0E14'; // Nền biểu đồ chính tối dịu
  const bgSub = '#000000';  // Nền biểu đồ phụ đen kịt MT4 chuẩn 100%
  const gridColor = 'rgba(255, 255, 255, 0.04)';
  const textColor = '#787b86';

  // Precision
  const isSmallPrice = symbol === 'XRPUSD';
  const precision = isSmallPrice ? 4 : (symbol === 'XAUUSD' ? 3 : 2);
  const minMove = isSmallPrice ? 0.0001 : (symbol === 'XAUUSD' ? 0.001 : 0.01);

  // 1. Khởi tạo Chart chính & Chart phụ
  useEffect(() => {
    if (!mainContainerRef.current || !subContainerRef.current) return;

    const mainContainer = mainContainerRef.current;
    const subContainer = subContainerRef.current;
    const initialWidth = mainContainer.clientWidth || 800;

    // --- KHỞI TẠO BIỂU ĐỒ CHÍNH ---
    const mainChart = createChart(mainContainer, {
      width: initialWidth,
      height: 400,
      layout: {
        background: { color: bgMain },
        textColor: textColor,
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: '#888E99', width: 1, style: 3, labelBackgroundColor: '#1E222D' },
        horzLine: { color: '#888E99', width: 1, style: 3, labelBackgroundColor: '#1E222D' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        autoScale: true,
        scaleMargins: { top: 0.08, bottom: 0.12 },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 12,
        barSpacing: 8,
        minBarSpacing: 2,
      },
      handleScale: { axisPressedMouseMove: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true },
    });
    mainChartRef.current = mainChart;

    // Candlestick Series CRAZII (Vàng #F5E027 / Đỏ #E03124 tuyệt đối)
    const candleSeries = mainChart.addSeries(CandlestickSeries, {
      upColor: '#F5E027',
      downColor: '#E03124',
      borderVisible: true,
      borderColor: '#F5E027',
      borderUpColor: '#F5E027',
      borderDownColor: '#E03124',
      wickUpColor: '#F5E027',
      wickDownColor: '#E03124',
      priceFormat: {
        type: 'price',
        precision: precision,
        minMove: minMove,
      },
    });
    candleSeriesRef.current = candleSeries;

    // Gắn Diamond Primitive
    const diamondPrimitive = new CraziiDiamondPrimitive();
    candleSeries.attachPrimitive(diamondPrimitive);
    diamondPrimitiveRef.current = diamondPrimitive;

    // --- KHỞI TẠO BIỂU ĐỒ PHỤ (KSI + KCX COMBO NỀN ĐEN MT4) ---
    const subChart = createChart(subContainer, {
      width: initialWidth,
      height: 190,
      layout: {
        background: { color: bgSub },
        textColor: '#C8C8C8',
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, sans-serif",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.03)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.03)' },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: '#888E99', width: 1, style: 3, labelBackgroundColor: '#000000' },
        horzLine: { color: '#888E99', width: 1, style: 3, labelBackgroundColor: '#000000' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        autoScale: false,
        scaleMargins: { top: 0.05, bottom: 0.05 },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 12,
        barSpacing: 8,
        minBarSpacing: 2,
      },
      handleScale: { axisPressedMouseMove: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true },
    });
    subChartRef.current = subChart;

    // Series 1: BOYS BUYING Histogram (dựng lên từ 0)
    const boysBuyingSeries = subChart.addSeries(HistogramSeries, {
      color: '#169C24',
      base: 0,
      priceFormat: { type: 'volume' },
    });
    boysBuyingSeriesRef.current = boysBuyingSeries;

    // Series 2: KCX Blue Histogram (đổ xuống từ 0 đến -300)
    const kcxBlueSeries = subChart.addSeries(HistogramSeries, {
      color: '#1E90FF',
      base: 0,
      priceFormat: { type: 'volume' },
    });
    kcxBlueSeriesRef.current = kcxBlueSeries;

    // Series 3: KCX Green Xtreme Histogram (đổ sâu dưới -300)
    const kcxGreenSeries = subChart.addSeries(HistogramSeries, {
      color: '#00C800',
      base: -300,
      priceFormat: { type: 'volume' },
    });
    kcxGreenSeriesRef.current = kcxGreenSeries;

    // Khóa trần đáy cho Subpane (+240 xuống -400)
    subChart.priceScale('right').applyOptions({
      autoScale: false,
    });

    // Đường 0.00 và Xtreme -300 trên subpane
    boysBuyingSeries.createPriceLine({
      price: 0,
      color: 'rgba(120, 120, 120, 0.6)',
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: '0.00',
    });

    boysBuyingSeries.createPriceLine({
      price: -300,
      color: 'rgba(158, 158, 158, 0.5)',
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      axisLabelVisible: true,
      title: 'Xtreme -300',
    });

    // --- ĐỒNG BỘ HAI BIỂU ĐỒ (SYNC TIME SCALE) ---
    const mainTimeScale = mainChart.timeScale();
    const subTimeScale = subChart.timeScale();

    const handleMainTimeChange = (range) => {
      if (isSyncingRef.current || !range) return;
      isSyncingRef.current = true;
      try {
        subTimeScale.setVisibleLogicalRange(range);
      } catch (_) {}
      isSyncingRef.current = false;
    };

    const handleSubTimeChange = (range) => {
      if (isSyncingRef.current || !range) return;
      isSyncingRef.current = true;
      try {
        mainTimeScale.setVisibleLogicalRange(range);
      } catch (_) {}
      isSyncingRef.current = false;
    };

    mainTimeScale.subscribeVisibleLogicalRangeChange(handleMainTimeChange);
    subTimeScale.subscribeVisibleLogicalRangeChange(handleSubTimeChange);

    // Đồng bộ Crosshair
    mainChart.subscribeCrosshairMove((param) => {
      if (onCrosshairMove) {
        if (!param || !param.time || !param.seriesData) {
          onCrosshairMove(null);
        } else {
          const candle = param.seriesData.get(candleSeries);
          onCrosshairMove({
            time: param.time,
            candle,
            point: param.point,
          });
        }
      }
    });

    // Resize Observer
    const handleResize = () => {
      if (mainContainerRef.current && mainChartRef.current) {
        const w = mainContainerRef.current.clientWidth;
        if (w > 0) {
          mainChartRef.current.applyOptions({ width: w });
          if (subChartRef.current) subChartRef.current.applyOptions({ width: w });
        }
      }
    };

    window.addEventListener('resize', handleResize);
    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const w = entries[0].contentRect.width;
      if (w > 0) {
        if (mainChartRef.current) mainChartRef.current.applyOptions({ width: w });
        if (subChartRef.current) subChartRef.current.applyOptions({ width: w });
      }
    });
    observer.observe(mainContainer);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleResize);
      mainChart.remove();
      subChart.remove();
      mainChartRef.current = null;
      subChartRef.current = null;
    };
  }, []);

  // 2. Cập nhật dữ liệu nến, Kim cương, Đường mức giá và Subpane
  const updateChartData = useCallback(() => {
    if (!mainChartRef.current || !candleSeriesRef.current || !bars || bars.length === 0) return;

    const {
      candles = [],
      levels = {},
      diamonds = { all: [] },
      subpane = {},
    } = craziiData;

    // 1. Candlestick Data: Làm sạch và đảm bảo UTCTimestamp tăng dần duy nhất
    const rawCandles = candles.length > 0 ? candles : bars.map(b => ({
      time: b.time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      color: b.close >= b.open ? '#F5E027' : '#E03124',
      borderColor: b.close >= b.open ? '#F5E027' : '#E03124',
      wickColor: b.close >= b.open ? '#F5E027' : '#E03124',
    }));

    const cleanCandles = [];
    const seenTimes = new Set();
    for (const c of rawCandles) {
      if (!c || isNaN(c.close)) continue;
      const t = ensureTimestamp(c.time);
      if (!isNaN(t) && !seenTimes.has(t)) {
        seenTimes.add(t);
        cleanCandles.push({ ...c, time: t });
      }
    }
    cleanCandles.sort((a, b) => a.time - b.time);
    candleSeriesRef.current.setData(cleanCandles);

    // 2. Diamond Markers
    if (diamondPrimitiveRef.current) {
      const cleanMarkers = (diamonds.all || []).map(m => ({
        ...m,
        time: ensureTimestamp(m.time),
      })).filter(m => !isNaN(m.time));
      diamondPrimitiveRef.current.setMarkers(cleanMarkers);
    }

    // 3. Đường mức giá toàn màn hình (Horizontal Levels)
    if (mainPriceLinesRef.current && mainPriceLinesRef.current.length > 0) {
      mainPriceLinesRef.current.forEach(pl => {
        try { candleSeriesRef.current.removePriceLine(pl); } catch (_) {}
      });
      mainPriceLinesRef.current = [];
    }

    const calculatedPills = [];

    if (levels) {
      // Danh sách các level cần hiển thị
      const levelConfigs = [
        levels.pivot01,
        levels.pivot02,
        levels.kcb01,
        levels.ktrP1,
        levels.ktrP2,
        levels.ktrP3,
        levels.ktrM1,
        levels.ktrM2,
        levels.ktrM3,
        levels.op,
        levels.mlp,
        levels.priceLine,
      ].filter(l => l && l.show && l.value);

      levelConfigs.forEach(lvl => {
        const lineStyle = lvl.style === 'dotted'
          ? LineStyle.Dotted
          : lvl.style === 'dashed'
          ? LineStyle.Dashed
          : LineStyle.Solid;

        const pLine = candleSeriesRef.current.createPriceLine({
          price: lvl.value,
          color: lvl.color,
          lineWidth: lvl.style === 'solid' ? 2 : 1,
          lineStyle: lineStyle,
          axisLabelVisible: true,
          title: lvl.tag,
        });
        mainPriceLinesRef.current.push(pLine);

        // Tính tọa độ Y của level trên biểu đồ để render pill badge mép trái
        try {
          const yCoord = candleSeriesRef.current.priceToCoordinate(lvl.value);
          if (yCoord !== null && yCoord >= 0 && yCoord <= 400) {
            calculatedPills.push({
              tag: lvl.tag,
              color: lvl.color,
              y: yCoord,
              value: lvl.value,
            });
          }
        } catch (_) {}
      });
    }

    setLevelPills(calculatedPills);

    // 4. Subpane Series Data (KSI BOYS BUYING + KCX BLUE + KCX GREEN)
    if (boysBuyingSeriesRef.current && subpane.boysBuying) {
      boysBuyingSeriesRef.current.setData(cleanAndSortSeries(subpane.boysBuying));
    }
    if (kcxBlueSeriesRef.current && subpane.kcxBlue) {
      kcxBlueSeriesRef.current.setData(cleanAndSortSeries(subpane.kcxBlue));
    }
    if (kcxGreenSeriesRef.current && subpane.kcxGreen) {
      kcxGreenSeriesRef.current.setData(cleanAndSortSeries(subpane.kcxGreen));
    }

    // 5. Fit & scale
    const totalBars = bars.length;
    if (totalBars > 0 && mainChartRef.current) {
      mainChartRef.current.priceScale('right').applyOptions({ autoScale: true });
      try {
        if (totalBars <= 80) {
          mainChartRef.current.timeScale().fitContent();
        } else {
          mainChartRef.current.timeScale().setVisibleLogicalRange({
            from: totalBars - 75,
            to: totalBars + 5,
          });
        }
      } catch (_) {}
    }
  }, [bars, craziiData]);

  // Cập nhật precision & format khi đổi symbol
  useEffect(() => {
    if (!candleSeriesRef.current) return;
    candleSeriesRef.current.applyOptions({
      priceFormat: {
        type: 'price',
        precision: precision,
        minMove: minMove,
      },
    });
    if (mainChartRef.current) {
      mainChartRef.current.priceScale('right').applyOptions({ autoScale: true });
    }
  }, [symbol, precision, minMove]);

  useEffect(() => {
    updateChartData();
  }, [updateChartData]);

  // Cập nhật lại pill badges khi cuộn hoặc zoom
  useEffect(() => {
    if (!mainChartRef.current || !candleSeriesRef.current) return;
    const updatePills = () => {
      const levels = craziiData.levels;
      if (!levels) return;
      const pills = [];
      const list = [
        levels.pivot01, levels.pivot02, levels.kcb01,
        levels.ktrP1, levels.ktrP2, levels.ktrP3,
        levels.ktrM1, levels.ktrM2, levels.ktrM3,
        levels.op, levels.mlp, levels.priceLine
      ].filter(l => l && l.show && l.value);

      for (const lvl of list) {
        try {
          const y = candleSeriesRef.current.priceToCoordinate(lvl.value);
          if (y !== null && y >= 10 && y <= 390) {
            pills.push({ tag: lvl.tag, color: lvl.color, y, value: lvl.value });
          }
        } catch (_) {}
      }
      setLevelPills(pills);
    };

    const ts = mainChartRef.current.timeScale();
    ts.subscribeVisibleLogicalRangeChange(updatePills);
    return () => {
      try { ts.unsubscribeVisibleLogicalRangeChange(updatePills); } catch (_) {}
    };
  }, [craziiData]);

  const hud = craziiData.hud;

  return (
    <div className="relative w-full flex flex-col bg-[#0B0E14] rounded-2xl overflow-hidden select-none border border-emerald-500/20 shadow-2xl">
      {/* ── BẢNG THÔNG TIN MINI DDKIEN HUD GÓC TRÊN BÊN PHẢI (CHỈ HIỆN KHI BẬT) ── */}
      {showHud && hud && (
        <div className="absolute top-3 right-16 z-30 pointer-events-none flex items-center gap-2 text-[10px] font-mono">
          <div className="px-2.5 py-1 rounded-lg border border-slate-700/80 bg-[#0F1622]/90 backdrop-blur-md shadow-lg flex items-center gap-2">
            <span className="text-slate-400 font-semibold">DDKIEN:</span>
            <span
              className="px-2 py-0.5 rounded font-black text-white text-[9px]"
              style={{ backgroundColor: hud.color }}
            >
              {hud.status}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">OP:</span>
            <span className="font-bold" style={{ color: hud.candleColor }}>
              {hud.isAboveOP ? '> OP' : '< OP'} {hud.isYellow ? 'YEL' : 'RED'}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">KSI:</span>
            <span className={`font-bold ${hud.ksiGreen ? 'text-emerald-400' : 'text-rose-400'}`}>
              {hud.ksiGreen ? 'GREEN' : 'RED'}
            </span>
            <span className="text-slate-400">KCX:</span>
            <span className="font-bold text-cyan-400">{hud.kcxVal?.toFixed(0)}</span>
          </div>
        </div>
      )}

      {/* ── KHUNG BIỂU ĐỒ CHÍNH (CRAZII WEB 1:1 CLEAN) ── */}
      <div className="relative w-full h-[410px]">
        {/* Layer Pill Badges Mép Trái Chuẩn 1:1 ảnh CRAZII */}
        <div className="absolute left-2 top-0 bottom-0 w-24 pointer-events-none z-20 overflow-hidden">
          {levelPills.map((pill, idx) => (
            <div
              key={`${pill.tag}-${idx}`}
              className="absolute left-0 -translate-y-1/2 px-2 py-0.5 rounded-md font-black text-[10px] tracking-wider shadow-md transition-transform duration-75"
              style={{
                top: `${pill.y}px`,
                backgroundColor: pill.color,
                color: pill.color === '#FFFFFF' || pill.color === '#E91E63' ? '#000000' : '#111111',
              }}
            >
              {pill.tag}
            </div>
          ))}
        </div>

        {/* Container biểu đồ nến Lightweight Charts */}
        <div ref={mainContainerRef} className="w-full h-full" />
      </div>

      {/* ── KHUNG BIỂU ĐỒ PHỤ (CRAZII KSI + KCX_3.0 COMBO) NỀN ĐEN MT4 ── */}
      <div className="relative w-full h-[190px] border-t border-slate-800 bg-[#000000]">
        {/* Chữ Xtreme đặt ngay trên đường chấm -300 */}
        <div className="absolute left-1/3 top-[65%] -translate-y-1/2 pointer-events-none z-10 text-[10px] font-mono text-[#9E9E9E] opacity-75">
          ························································· Xtreme
        </div>

        {/* Nhãn cố định góc phải trên: BOYS BUYING */}
        <div className="absolute top-2 right-14 pointer-events-none z-10 text-[10px] font-bold font-mono tracking-wider text-[#A0A0A0]">
          BOYS BUYING
        </div>

        {/* Nhãn cố định góc phải dưới: BULLISHNESS */}
        <div className="absolute bottom-2 right-14 pointer-events-none z-10 text-[10px] font-bold font-mono tracking-wider text-[#A0A0A0]">
          BULLISHNESS
        </div>

        {/* Giá trị thực góc trái */}
        <div className="absolute top-2 left-4 pointer-events-none z-10 flex items-center gap-3 text-[10px] font-mono">
          <span className="font-extrabold text-[#787b86]">KSI + KCX_Crazii_3.0:</span>
          {hud && (
            <>
              <span className={hud.ksiGreen ? 'text-[#169C24] font-bold' : 'text-[#D8231B] font-bold'}>
                BOYS: {hud.ksiGreen ? 'BUYING ▲' : 'SELLING ▼'}
              </span>
              <span className="text-[#1E90FF] font-bold">
                KCX: {hud.kcxVal?.toFixed(1)}
              </span>
            </>
          )}
        </div>

        {/* Container biểu đồ phụ */}
        <div ref={subContainerRef} className="w-full h-full" />
      </div>
    </div>
  );
}
