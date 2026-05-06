"use client";

import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, Clock, Zap, ChevronRight } from "lucide-react";

interface Signal {
  id: string;
  asset: string;
  action: "BUY" | "SELL";
  confidence: number;
  expiry: string;
  price: number;
  reasoning: string[];
  indicators: {
    rsi?: number;
    macd?: number;
    bb_pos?: string;
    ma_align?: string;
    trend?: string;
    patterns?: string[];
  };
  timestamp: number;
  outcome?: string;
}

interface Props {
  signals: Signal[];
}

export default function SignalCard({ signals }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);

  if (signals.length === 0) {
    return (
      <div className="glass-card p-6 flex flex-col items-center justify-center gap-3 min-h-[200px]">
        <Zap size={32} className="text-blue-400 opacity-40 pulse" />
        <p className="text-slate-400 text-sm">Analysing market conditions…</p>
        <p className="text-slate-600 text-xs">Signals appear when confidence ≥ 62%</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {signals.map((sig) => {
        const isBuy = sig.action === "BUY";
        const isOpen = expanded === sig.id;
        const conf = sig.confidence;
        const confColor =
          conf >= 80 ? "#00ff96" : conf >= 70 ? "#00d4ff" : conf >= 62 ? "#fbbf24" : "#ff4d4d";

        return (
          <div
            key={sig.id}
            className={`glass-card overflow-hidden transition-all duration-300 slide-in ${
              isBuy ? "glow-green" : "glow-red"
            }`}
          >
            {/* Header row */}
            <div
              className="flex items-center gap-3 p-4 cursor-pointer"
              onClick={() => setExpanded(isOpen ? null : sig.id)}
            >
              {/* Action badge */}
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold ${
                  isBuy ? "badge-buy" : "badge-sell"
                }`}
              >
                {isBuy ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {sig.action}
              </div>

              {/* Asset + price */}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold text-white">{sig.asset}</span>
                  <span className="text-xs text-slate-400">@ {sig.price}</span>
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock size={10} /> {sig.expiry}
                  </span>
                  {sig.indicators.trend && (
                    <span className="text-xs text-slate-500">{sig.indicators.trend}</span>
                  )}
                </div>
              </div>

              {/* Confidence */}
              <div className="text-right flex-shrink-0">
                <div className="text-lg font-bold" style={{ color: confColor }}>
                  {conf}%
                </div>
                <div className="text-xs text-slate-500">confidence</div>
              </div>

              <ChevronRight
                size={14}
                className="text-slate-500 transition-transform duration-200"
                style={{ transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}
              />
            </div>

            {/* Confidence bar */}
            <div className="confidence-bar mx-4 mb-3">
              <div
                className="confidence-fill"
                style={{
                  width: `${conf}%`,
                  background: `linear-gradient(90deg, ${confColor}66, ${confColor})`,
                }}
              />
            </div>

            {/* Expanded detail */}
            {isOpen && (
              <div className="px-4 pb-4 border-t border-white/5">
                {/* Indicator pills */}
                <div className="flex flex-wrap gap-2 mt-3 mb-3">
                  {sig.indicators.rsi != null && (
                    <Pill label="RSI" value={`${sig.indicators.rsi}`} />
                  )}
                  {sig.indicators.macd != null && (
                    <Pill
                      label="MACD Hist"
                      value={sig.indicators.macd > 0 ? `+${sig.indicators.macd.toFixed(5)}` : `${sig.indicators.macd.toFixed(5)}`}
                    />
                  )}
                  {sig.indicators.ma_align && (
                    <Pill label="MA" value={sig.indicators.ma_align} />
                  )}
                  {sig.indicators.bb_pos && (
                    <Pill label="BB" value={sig.indicators.bb_pos.replace("_", " ")} />
                  )}
                  {sig.indicators.patterns?.map((p) => (
                    <Pill key={p} label="Pattern" value={p.replace(/_/g, " ")} />
                  ))}
                </div>

                {/* Reasoning */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    AI Reasoning
                  </p>
                  {sig.reasoning.slice(0, 6).map((r, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                      <span className="text-blue-400 mt-0.5">▹</span>
                      <span>{r}</span>
                    </div>
                  ))}
                </div>

                {/* Outcome badge if recorded */}
                {sig.outcome && (
                  <div
                    className={`mt-3 inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold ${
                      sig.outcome === "WIN" ? "badge-buy" : "badge-sell"
                    }`}
                  >
                    {sig.outcome}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Pill({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2 py-1 rounded text-xs bg-white/5 border border-white/10">
      <span className="text-slate-500">{label}: </span>
      <span className="text-slate-200">{value}</span>
    </div>
  );
}
