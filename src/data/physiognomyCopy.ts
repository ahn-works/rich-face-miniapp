/* =========================================================================
   관상 해석 문구 — 점수 구간(good/mid/weak)에 맞춰 결정론적으로 선택
   (기존 레포의 문구 자산을 정리해 재사용. 랜덤 선택이 아니라 측정값 연동.)
   엔터테인먼트용 재미 콘텐츠이며 실제 운세가 아님을 결과 화면에 고지.
   ========================================================================= */
import type { AnalysisResult, FaceMetrics, PartScore } from '../lib/faceAnalysis';

type Bucket = 'good' | 'mid' | 'weak';
function bucket(score: number): Bucket {
  if (score >= 72) return 'good';
  if (score >= 52) return 'mid';
  return 'weak';
}

const PART_COPY: Record<PartScore['key'], Record<Bucket, string>> = {
  forehead: {
    good: '이마 가장자리가 꽉 차 초년운과 명예가 트인 상정. 기회를 일찍 잡는 타입.',
    mid: '무난하게 평평한 이마. 초년에 크게 흔들리지 않는 안정형.',
    weak: '상정이 다소 좁아 초반 자리 잡는 데 시간이 걸리는 편. 조급함만 줄이면 됨.',
  },
  eyes: {
    good: '또렷하고 균형 잡힌 눈매. 기회를 빠르게 포착하는 안목이 돋보임.',
    mid: '차분한 눈매. 큰 욕심보다 꾸준함으로 모으는 스타일.',
    weak: '눈매에 힘이 덜 실린 상. 충동 판단만 조심하면 손해를 크게 줄임.',
  },
  nose: {
    good: '콧대와 콧볼 균형이 좋아 재물 창고가 탄탄한 상. 돈이 쉽게 새지 않음.',
    mid: '평범하게 안정적인 재물 창고. 들어오는 만큼 지키는 타입.',
    weak: '재물 창고가 다소 얄팍한 상. 새는 지출만 막아도 체감이 큼.',
  },
  mouth: {
    good: '입꼬리가 자연스럽게 올라가 복이 들어오는 복문. 말년 안정형.',
    mid: '균형 잡힌 입매. 무난하게 복이 흐르는 상.',
    weak: '입꼬리가 내려가기 쉬운 상. 표정 습관만 바꿔도 인상이 확 올라감.',
  },
  jaw: {
    good: '단단하고 균형 잡힌 하관. 말년에 자산이 모이는 안정적인 턱.',
    mid: '무난한 하관. 꾸준히 지키면 말년이 평탄함.',
    weak: '하관에 힘이 덜 실린 상. 추진력을 한 번 더 밀어붙이면 달라짐.',
  },
};

export interface Interpretation {
  grade: string;
  archetype: string;
  peakAge: string;
  oneLiner: string;
  luckyRitual: string;
  parts: Array<{ key: PartScore['key']; label: string; score: number; comment: string }>;
}

function grade(total: number): string {
  if (total >= 88) return '예비 건물주상';
  if (total >= 75) return '자수성가 CEO상';
  if (total >= 62) return '성실 재테크상';
  if (total >= 48) return '평범한 월급상';
  return '지갑 방어 요주의상';
}

function archetype(m: FaceMetrics): string {
  if (m.noseWidthRatio >= 0.3 && m.symmetry >= 0.6) return '재물 창고 수성형';
  if (m.mouthCurve > 0.01) return '인복 끌어모으기형';
  if (m.upperRatio > m.lowerRatio) return '초년 기회 포착형';
  return '뚝심 자수성가형';
}

/** 가장 강한 삼정 구간으로 전성기 추정 */
function peakAge(m: FaceMetrics): string {
  const max = Math.max(m.upperRatio, m.middleRatio, m.lowerRatio);
  if (max === m.upperRatio) return '28세 ~ 36세';
  if (max === m.middleRatio) return '37세 ~ 46세';
  return '48세 이후 (말년 대기만성)';
}

const RITUALS = [
  '아침 오렌지 1개 + 지갑 속 영수증 정리',
  '기상 직후 이불 정리 10초 + 따뜻한 물 한 잔',
  '점심 전 아몬드 한 줌, 저녁 충동결제 10분 참기',
  '자기 전 오늘 쓴 돈 1줄 기록하기',
];

export function interpret(result: AnalysisResult): Interpretation {
  const total = result.totalScore;
  return {
    grade: grade(total),
    archetype: archetype(result.metrics),
    peakAge: peakAge(result.metrics),
    oneLiner:
      total >= 70
        ? '관상은 이미 자산가 쪽. 새는 지출만 잡으면 진짜 됩니다.'
        : total >= 50
          ? '잠재력은 충분한 상. 소비 습관 하나만 바꾸면 등급이 올라갑니다.'
          : '관상보다 지갑이 먼저. 오늘부터 새는 돈만 막아도 반은 갑니다.',
    luckyRitual: RITUALS[total % RITUALS.length],
    parts: result.parts.map((p) => ({
      key: p.key,
      label: p.label,
      score: p.score,
      comment: PART_COPY[p.key][bucket(p.score)],
    })),
  };
}
