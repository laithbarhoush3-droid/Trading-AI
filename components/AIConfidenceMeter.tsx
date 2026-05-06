"use client";

interface Props {
  confidence: number; // 0–100
  action: "BUY" | "SELL" | "HOLD";
}

export default function AIConfidenceMeter({ confidence, action }: Props) {
  const radius = 58;
  const stroke = 8;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  // Arc: 270° sweep (from 135° to 405°)
  const arc = (3 / 4) * circumference;
  const offset = arc - (confidence / 100) * arc;

  const color =
    action === "BUY"
      ? "#00ff96"
      : action === "SELL"
      ? "#ff4d4d"
      : "#00d4ff";

  const label =
    confidence >= 80
      ? "STRONG"
      : confidence >= 70
      ? "GOOD"
      : confidence >= 62
      ? "MODERATE"
      : "WEAK";

  return (
    <div className="flex flex-col items-center gap-2">
      <svg
        width={radius * 2}
        height={radius * 2}
        viewBox={`0 0 ${radius * 2} ${radius * 2}`}
        style={{ transform: "rotate(135deg)" }}
      >
        {/* Background arc */}
        <circle
          cx={radius}
          cy={radius}
          r={normalizedRadius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={stroke}
          strokeDasharray={`${arc} ${circumference}`}
          strokeLinecap="round"
        />
        {/* Foreground arc */}
        <circle
          cx={radius}
          cy={radius}
          r={normalizedRadius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={`${arc} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{
            transition: "stroke-dashoffset 1s ease, stroke 0.4s ease",
            filter: `drop-shadow(0 0 8px ${color}88)`,
          }}
        />
      </svg>

      {/* Centre readout — overlaid */}
      <div className="relative -mt-[72px] flex flex-col items-center">
        <span
          className="text-2xl font-bold leading-none"
          style={{ color, textShadow: `0 0 20px ${color}66` }}
        >
          {confidence}%
        </span>
        <span className="text-[10px] tracking-widest text-slate-500 mt-1 uppercase">
          {label}
        </span>
        <span
          className="mt-2 text-xs font-semibold px-2 py-0.5 rounded"
          style={{
            background: `${color}22`,
            border: `1px solid ${color}44`,
            color,
          }}
        >
          {action}
        </span>
      </div>
    </div>
  );
}
