"use client";

import { useEffect, useRef, useState } from "react";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface Props {
  asset: string;
  candles: Candle[];
  newCandle?: Candle | null;
}

export default function LiveChart({ asset, candles, newCandle }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<any>(null);
  const seriesRef = useRef<any>(null);
  const observerRef = useRef<ResizeObserver | null>(null);

  useEffect(() => {
    if (!containerRef.current || candles.length === 0) return;

    // Dynamic import to avoid SSR issues
    import("lightweight-charts").then(({ createChart, ColorType }) => {
      if (chartRef.current) {
        chartRef.current.remove();
      }

      const chart = createChart(containerRef.current!, {
        layout: {
          background: { type: ColorType.Solid, color: "transparent" },
          textColor: "#94a3b8",
        },
        grid: {
          vertLines: { color: "rgba(0,212,255,0.06)" },
          horzLines: { color: "rgba(0,212,255,0.06)" },
        },
        crosshair: {
          mode: 1,
          vertLine: { color: "rgba(0,212,255,0.5)", width: 1, style: 1 },
          horzLine: { color: "rgba(0,212,255,0.5)", width: 1, style: 1 },
        },
        rightPriceScale: {
          borderColor: "rgba(0,212,255,0.15)",
          textColor: "#94a3b8",
        },
        timeScale: {
          borderColor: "rgba(0,212,255,0.15)",
          timeVisible: true,
          secondsVisible: true,
        },
        width: containerRef.current!.clientWidth,
        height: 360,
      });

      const series = chart.addCandlestickSeries({
        upColor: "#00ff96",
        downColor: "#ff4d4d",
        borderUpColor: "#00ff96",
        borderDownColor: "#ff4d4d",
        wickUpColor: "rgba(0,255,150,0.6)",
        wickDownColor: "rgba(255,77,77,0.6)",
      });

      const sorted = [...candles].sort((a, b) => a.time - b.time);
      series.setData(sorted as any);
      chart.timeScale().fitContent();

      chartRef.current = chart;
      seriesRef.current = series;

      const ro = new ResizeObserver(() => {
        if (containerRef.current && chartRef.current) {
          try {
            chartRef.current.applyOptions({ width: containerRef.current.clientWidth });
          } catch (e) {}
        }
      });
      ro.observe(containerRef.current!);
      observerRef.current = ro;
    });

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [asset, candles]);

  // Update with new candle in real-time
  useEffect(() => {
    if (newCandle && seriesRef.current) {
      try {
        seriesRef.current.update(newCandle as any);
      } catch (err) {
        // Ignore "cannot update oldest data" errors that happen during timeframe transitions
      }
    }
  }, [newCandle]);

  return (
    <div className="w-full" style={{ minHeight: 360 }}>
      <div ref={containerRef} className="w-full" />
    </div>
  );
}
