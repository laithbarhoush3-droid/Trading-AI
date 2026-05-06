"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import SignalCard from "@/components/SignalCard";
import AIConfidenceMeter from "@/components/AIConfidenceMeter";
import TradeHistory from "@/components/TradeHistory";
import RiskWarning from "@/components/RiskWarning";
import {
  TrendingUp, TrendingDown, Activity, Zap,
  BarChart2, RefreshCw, Wifi, WifiOff
} from "lucide-react";

const LiveChart = dynamic(() => import("@/components/LiveChart"), { ssr: false });

const API = "http://localhost:8000";
const WS_URL = "ws://localhost:8000/ws";

interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number; }
interface Signal {
  id: string; asset: string; action: "BUY" | "SELL"; confidence: number;
  expiry: string; price: number; reasoning: string[]; indicators: any; timestamp: number; outcome?: string;
}
interface AssetInfo { symbol: string; base_price: number; }

const ASSETS_DEFAULT = [
  "EUR/USD","GBP/USD","USD/JPY","BTC/USD","ETH/USD","XAU/USD","EUR/GBP","USD/CAD",
  "EUR/USD OTC","GBP/USD OTC","USD/JPY OTC","BTC/USD OTC","AAPL OTC"
];

const TIMEFRAMES = [
  { label: "5s", value: 5 },
  { label: "10s", value: 10 },
  { label: "15s", value: 15 },
  { label: "30s", value: 30 },
  { label: "1m", value: 60 },
  { label: "5m", value: 300 },
];

export default function Dashboard() {
  const [activeAsset, setActiveAsset] = useState("EUR/USD");
  const [activeTf, setActiveTf] = useState(60);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [newCandle, setNewCandle] = useState<Candle | null>(null);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [history, setHistory] = useState<Signal[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [latestPrice, setLatestPrice] = useState<number | null>(null);
  const [priceChange, setPriceChange] = useState(0);
  const [performance, setPerformance] = useState<any>(null);
  const [liveCandles, setLiveCandles] = useState<Record<string, Candle>>({});
  const wsRef = useRef<WebSocket | null>(null);
  const prevPrice = useRef<number | null>(null);

  // Refs for websocket callback
  const assetRef = useRef(activeAsset);
  const tfRef = useRef(activeTf);

  useEffect(() => { assetRef.current = activeAsset; }, [activeAsset]);
  useEffect(() => { tfRef.current = activeTf; }, [activeTf]);

  // Fetch initial candle history for selected asset
  const fetchCandles = useCallback(async (asset: string, tf: number) => {
    try {
      const res = await fetch(`${API}/api/candles/${asset.replace("/", "-")}?tf=${tf}`);
      const data = await res.json();
      setCandles(data.candles || []);
      const last = data.candles?.at(-1);
      if (last) { setLatestPrice(last.close); prevPrice.current = last.close; }
    } catch (_) {}
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const [histRes, perfRes] = await Promise.all([
        fetch(`${API}/api/history`),
        fetch(`${API}/api/performance`),
      ]);
      const hist = await histRes.json();
      const perf = await perfRes.json();
      setHistory(hist.history || []);
      setPerformance(perf);
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchCandles(activeAsset, activeTf);
    fetchHistory();
  }, [activeAsset, activeTf, fetchCandles, fetchHistory]);

  // WebSocket
  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    function connect() {
      ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        reconnectTimer = setTimeout(connect, 3000);
      };
      ws.onerror = () => ws.close();

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);

          if (msg.type === "candles") {
            setLiveCandles(msg.data);
            const ast = assetRef.current;
            const tf = tfRef.current;
            const c = msg.data[ast];
            if (c) {
              const prevPr = prevPrice.current;
              const currPr = c.close;
              setPriceChange(prevPr ? currPr - prevPr : 0);
              prevPrice.current = currPr;
              setLatestPrice(currPr);

              // Aggregate tick into the current candle
              const snappedTime = Math.floor(c.time / tf) * tf;
              setNewCandle(prevCandle => {
                if (!prevCandle || prevCandle.time !== snappedTime) {
                  // New timeframe candle boundary crossed
                  return {
                    time: snappedTime,
                    open: c.close, // Or use previous close realistically, but we use the tick
                    high: c.close,
                    low: c.close,
                    close: c.close,
                    volume: c.volume
                  };
                }
                return {
                  time: snappedTime,
                  open: prevCandle.open,
                  high: Math.max(prevCandle.high, c.close),
                  low: Math.min(prevCandle.low, c.close),
                  close: c.close,
                  volume: prevCandle.volume + c.volume
                };
              });
            }
          }

          if (msg.type === "signals") {
            setSignals((prev) => {
              const incoming: Signal[] = msg.data;
              const newIncoming = incoming.filter((inc) => !prev.some((p) => p.id === inc.id));
              const merged = [...newIncoming, ...prev];
              return merged.slice(0, 30);
            });
            fetchHistory();
          }
        } catch (_) {}
      };
    }

    connect();
    return () => {
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [fetchHistory]);

  // Latest signal for active asset
  const latestSignal = signals.find((s) => s.asset === activeAsset) || null;

  const priceUp = priceChange >= 0;

  return (
    <div className="min-h-screen grid-bg radial-glow-top">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 pt-20 pb-10">
        {/* ── Top risk warning ── */}
        <div className="mb-6">
          <RiskWarning />
        </div>

        {/* ── Stats bar ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <StatCard
            label="Live Price"
            value={latestPrice ? latestPrice.toString() : "—"}
            sub={latestPrice ? `${priceUp ? "▲" : "▼"} ${Math.abs(priceChange).toFixed(5)}` : "—"}
            subColor={priceUp ? "#00ff96" : "#ff4d4d"}
            icon={<Activity size={14} />}
          />
          <StatCard
            label="Signals Today"
            value={signals.length.toString()}
            sub={`${signals.filter((s) => s.action === "BUY").length} BUY · ${signals.filter((s) => s.action === "SELL").length} SELL`}
            icon={<Zap size={14} />}
          />
          <StatCard
            label="Win Rate"
            value={performance?.signals?.win_rate != null ? `${performance.signals.win_rate}%` : "—"}
            sub={`${performance?.signals?.wins ?? 0}W / ${performance?.signals?.losses ?? 0}L`}
            icon={<BarChart2 size={14} />}
          />
          <StatCard
            label="Model Accuracy"
            value={performance?.model?.accuracy ? `${performance.model.accuracy}%` : "Training…"}
            sub={performance?.model?.training_samples ? `${performance.model.training_samples} samples` : "Please wait"}
            icon={<TrendingUp size={14} />}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6">
          {/* ── Left column ── */}
          <div className="flex flex-col gap-5">
            {/* Chart card */}
            <div className="glass-card p-5">
              {/* Header */}
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <div className="flex items-center gap-2 flex-1">
                  <BarChart2 size={16} className="text-cyan-400" />
                  <h2 className="font-semibold text-white text-sm">Live Chart</h2>
                  <div
                    className="w-1.5 h-1.5 rounded-full ml-1"
                    style={{
                      background: wsConnected ? "#34d399" : "#ef4444",
                      boxShadow: wsConnected ? "0 0 8px #34d399" : "0 0 8px #ef4444",
                    }}
                  />
                  {wsConnected ? (
                    <Wifi size={11} className="text-emerald-400" />
                  ) : (
                    <WifiOff size={11} className="text-red-400" />
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {ASSETS_DEFAULT.map((a) => {
                      const isActive = a === activeAsset;
                      return (
                        <button
                          key={a}
                          onClick={() => setActiveAsset(a)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                            isActive
                              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                              : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
                          }`}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                  
                  <div className="flex flex-wrap gap-1">
                    {TIMEFRAMES.map((t) => {
                      const isActive = t.value === activeTf;
                      return (
                        <button
                          key={t.value}
                          onClick={() => setActiveTf(t.value)}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium transition-all ${
                            isActive
                              ? "bg-violet-500/20 text-violet-300 border border-violet-500/30"
                              : "text-slate-500 hover:text-slate-300 hover:bg-white/5 border border-transparent"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <LiveChart asset={activeAsset} candles={candles} newCandle={newCandle} />
            </div>

            {/* Trade history */}
            <TradeHistory history={history} />
          </div>

          {/* ── Right column ── */}
          <div className="flex flex-col gap-5">
            {/* AI confidence meter */}
            <div className="glass-card p-5 flex flex-col items-center gap-4">
              <div className="flex items-center gap-2 self-start">
                <Zap size={14} className="text-cyan-400" />
                <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">
                  AI Signal Engine
                </h3>
              </div>

              <AIConfidenceMeter
                confidence={latestSignal?.confidence ?? 0}
                action={latestSignal?.action ?? "HOLD"}
              />

              {latestSignal && (
                <div className="w-full space-y-2 text-xs text-slate-400">
                  <div className="flex justify-between">
                    <span>Asset</span>
                    <span className="text-white font-medium">{latestSignal.asset}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Expiry</span>
                    <span className="text-white font-medium">{latestSignal.expiry}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Trend</span>
                    <span className="text-white font-medium capitalize">{latestSignal.indicators?.trend || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>RSI</span>
                    <span className="text-white font-medium">{latestSignal.indicators?.rsi ?? "—"}</span>
                  </div>
                </div>
              )}

              {!latestSignal && (
                <p className="text-xs text-slate-500 text-center">
                  Awaiting signal for {activeAsset}…
                </p>
              )}
            </div>

            {/* Signals feed */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Zap size={13} className="text-cyan-400" /> Live Signals
                </h3>
                <button
                  onClick={() => fetchHistory()}
                  className="p-1.5 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white transition-all"
                >
                  <RefreshCw size={12} />
                </button>
              </div>
              <SignalCard signals={signals.slice(0, 8)} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Stat Card ─────────────────────────────────────────────────────────────────
function StatCard({
  label, value, sub, subColor, icon,
}: {
  label: string; value: string; sub?: string; subColor?: string; icon?: React.ReactNode;
}) {
  return (
    <div className="glass-card px-4 py-3 flex flex-col gap-1">
      <div className="flex items-center gap-1.5 text-slate-500 text-[11px] uppercase tracking-wider">
        {icon}
        {label}
      </div>
      <div className="text-xl font-bold text-white leading-none">{value}</div>
      {sub && (
        <div className="text-[11px]" style={{ color: subColor || "#64748b" }}>
          {sub}
        </div>
      )}
    </div>
  );
}
