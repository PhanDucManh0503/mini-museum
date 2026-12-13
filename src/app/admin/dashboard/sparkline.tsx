import { SERIES } from "@/lib/admin/stats/thresholds";

/** A small line of the period, the last point marked: the shape, not the numbers (those are in the card). */
export function Sparkline({ values, width = 160, height = 32 }: { values: number[]; width?: number; height?: number }) {
  const max = Math.max(1, ...values);
  const step = width / Math.max(1, values.length - 1);
  const y = (v: number) => height - 3 - (v / max) * (height - 6);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;
  return (
    <svg aria-hidden viewBox={`0 0 ${width} ${height}`} className="h-8 w-full max-w-40" preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke={SERIES.main}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last * step} cy={y(values[last])} r={2.5} fill={SERIES.main} stroke="white" strokeWidth={1.5} />
    </svg>
  );
}
