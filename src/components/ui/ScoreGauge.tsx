interface Props {
  score: number; // 0~100
  size?: number;
  label?: string;
}

/** 원형 점수 게이지 (SVG, 솔리드 컬러) */
export function ScoreGauge({ score, size = 168, label = '부자 관상 점수' }: Props) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(Math.max(score, 0), 100) / 100;
  const color = score >= 72 ? 'var(--gold)' : score >= 52 ? 'var(--blue)' : 'var(--text-sub)';

  return (
    <div style={{ width: size, height: size, position: 'relative', margin: '0 auto' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.22,1,0.36,1)' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: '-0.03em', color: 'var(--text-strong)' }}>
          {score}
        </span>
        <span className="t-caption" style={{ marginTop: 2 }}>
          {label}
        </span>
      </div>
    </div>
  );
}
