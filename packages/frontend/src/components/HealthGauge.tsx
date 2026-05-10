"use client";
import { healthColor } from "@/lib/utils";

interface Props {
  value: number;
  threshold?: number;
  size?: number;
}

export default function HealthGauge({ value, threshold, size = 120 }: Props) {
  const clamped  = Math.min(Math.max(value, 0), 2.5);
  const fraction = clamped / 2.5;
  const R  = 44;
  const cx = size / 2;
  const cy = size / 2;
  const startAngle = -220;
  const endAngle   = 40;
  const sweep      = endAngle - startAngle;

  function polarToXY(angleDeg: number, r: number) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPath(startDeg: number, endDeg: number, r: number) {
    const s = polarToXY(startDeg, r);
    const e = polarToXY(endDeg, r);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  }

  const fillEnd = startAngle + sweep * fraction;
  const col     = healthColor(value);
  const thresholdAngle = threshold
    ? startAngle + sweep * Math.min(threshold / 2.5, 1)
    : null;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <path d={arcPath(startAngle, endAngle, R)} fill="none" stroke="#21262D" strokeWidth="8" strokeLinecap="round" />
      <path
        d={arcPath(startAngle, fillEnd, R)}
        fill="none"
        stroke={col}
        strokeWidth="8"
        strokeLinecap="round"
        style={{ transition: "all 0.6s cubic-bezier(0.4,0,0.2,1)", filter: `drop-shadow(0 0 6px ${col}88)` }}
      />
      {thresholdAngle !== null && (
        <path d={arcPath(thresholdAngle - 1, thresholdAngle + 1, R)} fill="none" stroke="#E8A020" strokeWidth="4" strokeLinecap="round" />
      )}
      <text x={cx} y={cy + 5} textAnchor="middle" dominantBaseline="middle" fill={col} fontSize="16" fontWeight="700" fontFamily="monospace" style={{ transition: "fill 0.6s" }}>
        {value.toFixed(2)}x
      </text>
      <text x={cx} y={cy + 20} textAnchor="middle" fill="#8B949E" fontSize="8" fontFamily="sans-serif">HEALTH</text>
    </svg>
  );
}
