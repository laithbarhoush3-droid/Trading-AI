"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface HistoryItem {
  id: string;
  asset: string;
  action: "BUY" | "SELL";
  confidence: number;
  expiry: string;
  price: number;
  timestamp: number;
  outcome?: string;
}

interface Props {
  history: HistoryItem[];
}

export default function TradeHistory({ history }: Props) {
  const wins = history.filter((h) => h.outcome === "WIN").length;
  const total = history.filter((h) => h.outcome).length;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : null;

  return (
    <div className="glass-card p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">
          Signal History
        </h3>
        {winRate !== null && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Win rate</span>
            <span
              className="text-sm font-bold"
              style={{ color: winRate >= 60 ? "#00ff96" : winRate >= 50 ? "#fbbf24" : "#ff4d4d" }}
            >
              {winRate}%
            </span>
          </div>
        )}
      </div>

      {history.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6">No signals yet…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-500 border-b border-white/5">
                <th className="text-left pb-2 font-medium">Asset</th>
                <th className="text-left pb-2 font-medium">Signal</th>
                <th className="text-right pb-2 font-medium">Conf.</th>
                <th className="text-right pb-2 font-medium">Exp.</th>
                <th className="text-right pb-2 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 20).map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
                >
                  <td className="py-2 font-medium text-slate-300">{item.asset}</td>
                  <td className="py-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                        item.action === "BUY" ? "badge-buy" : "badge-sell"
                      }`}
                    >
                      {item.action === "BUY" ? (
                        <TrendingUp size={9} />
                      ) : (
                        <TrendingDown size={9} />
                      )}
                      {item.action}
                    </span>
                  </td>
                  <td className="py-2 text-right text-slate-300">{item.confidence}%</td>
                  <td className="py-2 text-right text-slate-400">{item.expiry}</td>
                  <td className="py-2 text-right">
                    {item.outcome ? (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.outcome === "WIN" ? "badge-buy" : "badge-sell"
                        }`}
                      >
                        {item.outcome}
                      </span>
                    ) : (
                      <span className="text-slate-600 flex items-center justify-end gap-1">
                        <Minus size={10} /> Pending
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
