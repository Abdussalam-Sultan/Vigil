interface ProgressRingProps {
  done: number;
  cap: number;
}

export function ProgressRing({ done, cap }: ProgressRingProps) {
  const safeCap = Math.max(1, cap);
  const pct = Math.min(100, (done / safeCap) * 100);
  const circumference = 2 * Math.PI * 28; // ~175.93
  const dashLength = (pct / 100) * circumference;

  return (
    <svg
      width="68"
      height="68"
      viewBox="0 0 68 68"
      className="shrink-0"
      aria-label={`${done} of ${cap} prepared today`}
    >
      <circle
        cx="34"
        cy="34"
        r="28"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="6"
      />
      <circle
        cx="34"
        cy="34"
        r="28"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${dashLength} ${circumference}`}
        transform="rotate(-90 34 34)"
        style={{
          transition: 'stroke-dasharray 500ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
      <text
        x="34"
        y="39"
        textAnchor="middle"
        fill="#fff"
        className="font-display tabular-nums text-[17px] font-bold"
      >
        {done}/{cap}
      </text>
    </svg>
  );
}
