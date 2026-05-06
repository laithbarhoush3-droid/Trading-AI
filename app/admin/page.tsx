"use client";

import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import {
  Shield, Activity, Brain, TrendingUp, TrendingDown,
  Wifi, Settings, BarChart2, Zap, RefreshCw, Users
} from "lucide-react";

const API = "http://localhost:8000";

const ASSETS_DEFAULT = [
  "EUR/USD","GBP/USD","USD/JPY","BTC/USD","ETH/USD","XAU/USD","EUR/GBP","USD/CAD",
  "EUR/USD OTC","GBP/USD OTC","USD/JPY OTC","BTC/USD OTC","AAPL OTC"
];

interface AdminStats {
  assets: number;
  active_connections: number;
  model: { accuracy: number; training_samples: number; model_ready: boolean };
  performance: { total_signals: number; wins: number; losses: number; win_rate: number; resolved: number };
}

interface Analysis {
  indicators: any;
  patterns: any;
}

export default function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [selectedAsset, setSelectedAsset] = useState("EUR/USD");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState(62);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`${API}/api/admin/stats`);
      const data = await res.json();
      setStats(data);
    } catch (_) {}
    finally { setRefreshing(false); }
  };

  const fetchAnalysis = async (asset: string) => {
    try {
      const res = await fetch(`${API}/api/analysis/${asset.replace("/", "-")}`);
      const data = await res.json();
      setAnalysis(data);
    } catch (_) {}
  };

  useEffect(() => {
    fetchStats();
    const iv = setInterval(fetchStats, 10000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    fetchAnalysis(selectedAsset);
    const iv = setInterval(() => fetchAnalysis(selectedAsset), 5000);
    return () => clearInterval(iv);
  }, [selectedAsset]);

  const ind = analysis?.indicators;
  const pat = analysis?.patterns;

  return (
    <div className="min-h-screen grid-bg" style={{ background: "radial-gradient(ellipse 80% 40% at 50% 0%, rgba(124,58,237,0.10) 0%, transparent 70%), #030712" }}>
      <Navbar />

      <div className="max-w-6xl mx-auto px-4 pt-20 pb-10">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-blue-700 flex items-center justify-center">
            <Shield size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Admin Panel</h1>
            <p className="text-xs text-slate-500">Platform management &amp; AI monitoring</p>
          </div>
          <button
            onClick={fetchStats}
            className={`ml-auto p-2 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white transition-all ${refreshing ? "animate-spin" : ""}`}
          >
            <RefreshCw size={14} />
          </button>
        </div>

        {/* Top stats grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <AdminStat label="Active Assets" value={stats ? `${stats.assets}` : "—"} icon={<BarChart2 size={14} />} color="#00d4ff" />
          <AdminStat label="WS Connections" value={stats ? `${stats.active_connections}` : "—"} icon={<Wifi size={14} />} color="#00ffcc" />
          <AdminStat label="Total Signals" value={stats ? `${stats.performance.total_signals}` : "—"} icon={<Zap size={14} />} color="#fbbf24" />
          <AdminStat
            label="Win Rate"
            value={stats ? `${stats.performance.win_rate}%` : "—"}
            icon={<TrendingUp size={14} />}
            color={stats && stats.performance.win_rate >= 60 ? "#00ff96" : "#ff4d4d"}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-5">
          {/* ── ML Model Status ── */}
          <div className="glass-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Brain size={15} className="text-violet-400" />
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">ML Model</h2>
              <div
                className="ml-auto w-2 h-2 rounded-full"
                style={{
                  background: stats?.model?.model_ready ? "#34d399" : "#fbbf24",
                  boxShadow: stats?.model?.model_ready ? "0 0 8px #34d399" : "0 0 8px #fbbf24",
                }}
              />
              <span className="text-[11px] text-slate-500">
                {stats?.model?.model_ready ? "Ready" : "Training…"}
              </span>
            </div>

            <div className="space-y-3">
              <ModelRow label="Algorithm" value="Random Forest Classifier" />
              <ModelRow label="Training Samples" value={stats?.model?.training_samples ? `${stats.model.training_samples.toLocaleString()}` : "—"} />
              <ModelRow label="Accuracy" value={stats?.model?.accuracy ? `${stats.model.accuracy}%` : "—"}
                valueColor={stats && stats.model.accuracy >= 60 ? "#00ff96" : "#fbbf24"} />
              <ModelRow label="Features" value="RSI, MACD, BB, MA align, Momentum, Vol, Trend" />
              <ModelRow label="Retraining" value="Every 1 hour (background)" />
            </div>
          </div>

          {/* ── Performance ── */}
          <div className="glass-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Activity size={15} className="text-cyan-400" />
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">Performance</h2>
            </div>

            <div className="space-y-3">
              <ModelRow label="Signals Resolved" value={stats ? `${stats.performance.resolved}` : "—"} />
              <ModelRow label="Wins" value={stats ? `${stats.performance.wins}` : "—"} valueColor="#00ff96" />
              <ModelRow label="Losses" value={stats ? `${stats.performance.losses}` : "—"} valueColor="#ff4d4d" />
              <ModelRow
                label="Win Rate"
                value={stats ? `${stats.performance.win_rate}%` : "—"}
                valueColor={stats && stats.performance.win_rate >= 60 ? "#00ff96" : "#ff4d4d"}
              />
            </div>

            {/* Win/Loss bar */}
            {stats && stats.performance.resolved > 0 && (
              <div className="mt-4">
                <div className="h-3 rounded-full overflow-hidden flex gap-0.5">
                  <div
                    className="h-full rounded-l-full"
                    style={{
                      width: `${stats.performance.win_rate}%`,
                      background: "linear-gradient(90deg, #00ff96aa, #00ff96)",
                    }}
                  />
                  <div
                    className="h-full rounded-r-full flex-1"
                    style={{ background: "rgba(255,77,77,0.4)" }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ── Risk Controls ── */}
          <div className="glass-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <Settings size={15} className="text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">Risk Controls</h2>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-xs text-slate-400">Confidence Threshold</label>
                  <span className="text-xs font-bold text-cyan-400">{confidenceThreshold}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={90}
                  value={confidenceThreshold}
                  onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
                <p className="text-[11px] text-slate-600 mt-1">
                  Only signals with confidence ≥ {confidenceThreshold}% will be emitted
                </p>
              </div>

              <ModelRow label="Signal cooldown" value="30s per asset" />
              <ModelRow label="Max signals in buffer" value="500" />
              <ModelRow label="Volatility filter" value="Active" valueColor="#00ff96" />
            </div>
          </div>

          {/* ── Live Indicator Readout ── */}
          <div className="glass-card p-5">
            <div className="flex items-center gap-2 mb-4">
              <BarChart2 size={15} className="text-green-400" />
              <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">Indicator Readout</h2>
              <select
                value={selectedAsset}
                onChange={(e) => setSelectedAsset(e.target.value)}
                className="ml-auto bg-white/5 border border-white/10 text-slate-300 text-xs rounded-lg px-2 py-1"
              >
                {ASSETS_DEFAULT.map((a) => (
                  <option key={a} value={a} style={{ background: "#0a0f1e" }}>{a}</option>
                ))}
              </select>
            </div>

            {ind ? (
              <div className="space-y-2">
                <ModelRow label="RSI (14)" value={ind.rsi ?? "—"}
                  valueColor={ind.rsi < 30 ? "#00ff96" : ind.rsi > 70 ? "#ff4d4d" : "#94a3b8"} />
                <ModelRow label="MACD Histogram" value={ind.macd?.histogram != null ? ind.macd.histogram.toFixed(6) : "—"}
                  valueColor={ind.macd?.histogram > 0 ? "#00ff96" : "#ff4d4d"} />
                <ModelRow label="MACD Crossover" value={ind.macd?.crossover ?? "—"} />
                <ModelRow label="BB Position" value={ind.bb?.position?.replace(/_/g, " ") ?? "—"} />
                <ModelRow label="MA Alignment" value={ind.ma?.ma_alignment ?? "—"}
                  valueColor={ind.ma?.ma_alignment === "bullish" ? "#00ff96" : ind.ma?.ma_alignment === "bearish" ? "#ff4d4d" : "#94a3b8"} />
                <ModelRow label="Trend" value={pat?.trend ?? "—"} />
                <ModelRow label="Volatility" value={ind.vol?.level ?? "—"} />
                <ModelRow label="Momentum" value={ind.mom?.direction ?? "—"} />
                {pat?.patterns?.length > 0 && (
                  <ModelRow label="Patterns" value={pat.patterns.join(", ")} />
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Loading indicators…</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminStat({ label, value, icon, color }: { label: string; value: string; icon: React.ReactNode; color: string }) {
  return (
    <div className="glass-card px-4 py-3">
      <div className="flex items-center gap-1.5 text-slate-500 text-[11px] uppercase tracking-wider mb-1.5">
        {icon} {label}
      </div>
      <div className="text-2xl font-bold" style={{ color, textShadow: `0 0 20px ${color}44` }}>{value}</div>
    </div>
  );
}

function ModelRow({ label, value, valueColor }: { label: string; value: string | number; valueColor?: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-white/[0.04]">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-xs font-medium" style={{ color: valueColor || "#e2e8f0" }}>{value}</span>
    </div>
  );
}
