import type { AnalysisResult } from '../../lib/faceAnalysis';

interface Props {
  dataUrl: string;
  points: AnalysisResult['points'];
  parts: AnalysisResult['parts'];
}

/* 포커싱 정렬 핵심:
   - img 는 width:100% / height:auto 로 "자기 종횡비 그대로" 표시(크롭/왜곡 없음).
   - 마커는 left=x*100% / top=y*100% (x,y 는 같은 전처리 이미지의 정규화 좌표).
   => 기기 해상도와 무관하게 마커가 정확히 해당 부위에 붙는다.
   기존 레포는 컨테이너를 고정 종횡비로 두고 %를 찍어 어긋났다. */
export function FaceOverlay({ dataUrl, points, parts }: Props) {
  const scoreOf = (k: keyof AnalysisResult['points']) => parts.find((p) => p.key === k)?.score ?? 0;
  const dotColor = (s: number) => (s >= 72 ? 'var(--gold)' : s >= 52 ? 'var(--blue)' : 'var(--text-sub)');

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        borderRadius: 'var(--r-card)',
        overflow: 'hidden',
        background: 'var(--surface-3)',
      }}
    >
      <img src={dataUrl} alt="분석 이미지" style={{ width: '100%', height: 'auto', display: 'block' }} />
      {(Object.keys(points) as Array<keyof AnalysisResult['points']>).map((k) => {
        const pt = points[k];
        const s = scoreOf(k);
        return (
          <div
            key={k}
            style={{
              position: 'absolute',
              left: `${pt.x * 100}%`,
              top: `${pt.y * 100}%`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: dotColor(s),
                border: '2px solid #fff',
                boxShadow: '0 0 0 1px rgba(0,0,0,0.15)',
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
