"use client";

import { AlertTriangle } from "lucide-react";

export default function RiskWarning() {
  return (
    <div className="flex items-start gap-3 px-4 py-3 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-400/80">
      <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
      <p className="text-xs leading-relaxed">
        <span className="font-semibold">Risk Disclaimer:</span> Binary options trading involves substantial risk of
        loss. This platform provides AI-powered analysis for informational and educational purposes only.
        It is NOT financial advice. Never trade with money you cannot afford to lose. Past performance does
        not guarantee future results. Always consult a qualified financial advisor.
      </p>
    </div>
  );
}
