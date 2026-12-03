/* =========================================================================
   얼굴 분석 — 결정론적 관상 엔진
   - 기존 레포: MediaPipe 랜드마크를 뽑아놓고 버린 뒤 Math.random() 으로 점수.
     => 같은 얼굴도 매번 점수가 달라짐.
   - 신규: 랜드마크에서 실제 기하 비율(삼정/눈/코/입/턱/대칭)을 측정하고
     타깃 밴드 기반 규칙으로 채점(70%) + 비율을 해시한 결정론적 인상 보정(30%).
     => 같은 얼굴 = 항상 같은 점수.
   ========================================================================= */
import {
  FaceLandmarker,
  FilesetResolver,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

// 모델/wasm 을 앱에 동일 출처로 번들링(public/mediapipe). CDN fetch 차단 환경(호스팅 CSP)·
// WebView 안정성 모두 해결. document.baseURI 기준으로 절대 URL 을 만들어 경로 깨짐 방지.
const WASM_BASE = new URL('mediapipe/wasm', document.baseURI).href;
// 파일명이 .wasm 인 이유: 정적 호스팅이 .task 확장자를 서빙하지 않아서임(바이트는 원본 모델 그대로).
// MediaPipe 는 확장자와 무관하게 바이트만 읽으므로 동작에 문제 없음. 로컬 경로 교체 시 .task 그대로 사용 가능.
const MODEL_URL = new URL('mediapipe/models/face_landmarker.bin.wasm', document.baseURI).href;

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

async function createLandmarker(delegate: 'GPU' | 'CPU'): Promise<FaceLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'IMAGE',
    numFaces: 1,
    minFaceDetectionConfidence: 0.4,
    minFacePresenceConfidence: 0.4,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: false,
  });
}

/** 싱글톤 로더 — GPU 실패 시 CPU 폴백(기존엔 폴백 없어 일부 기기에서 전면 실패) */
export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = createLandmarker('GPU').catch(() => createLandmarker('CPU'));
  }
  return landmarkerPromise;
}

/* ---------------------- 기하 피처 추출 ---------------------- */

// MediaPipe FaceMesh 핵심 인덱스
const IDX = {
  foreheadTop: 10,
  chin: 152,
  glabella: 9, // 눈썹 사이
  nasion: 168, // 코뿌리
  noseTip: 1,
  subnasale: 2, // 코 밑
  faceR: 234,
  faceL: 454,
  eyeR_out: 33,
  eyeR_in: 133,
  eyeR_top: 159,
  eyeR_bot: 145,
  eyeL_in: 362,
  eyeL_out: 263,
  eyeL_top: 386,
  eyeL_bot: 374,
  alaR: 48,
  alaL: 278,
  mouthR: 61,
  mouthL: 291,
  lipTop: 13,
  lipBot: 14,
} as const;

export interface FaceMetrics {
  upperRatio: number; // 상정 비율
  middleRatio: number; // 중정 비율
  lowerRatio: number; // 하정 비율
  eyeAspect: number; // 눈 세로/가로
  noseWidthRatio: number; // 콧볼/얼굴폭
  noseLengthRatio: number; // 코길이/얼굴높이
  mouthWidthRatio: number; // 입폭/얼굴폭
  mouthCurve: number; // 입꼬리 올라감(+) / 처짐(-)
  symmetry: number; // 0~1
}

export interface PartScore {
  key: 'forehead' | 'eyes' | 'nose' | 'mouth' | 'jaw';
  label: string;
  score: number; // 0~100
}

export interface AnalysisResult {
  totalScore: number; // 0~100
  metrics: FaceMetrics;
  parts: PartScore[];
  /** EXIF 보정된 좌표계 기준 정규화 포인트(0~1) — 오버레이용 */
  points: Record<PartScore['key'], { x: number; y: number }>;
}

type PxPoint = { x: number; y: number };

function toPx(lm: NormalizedLandmark, w: number, h: number): PxPoint {
  return { x: lm.x * w, y: lm.y * h };
}
function dist(a: PxPoint, b: PxPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/** 타깃 밴드: idealLo~idealHi 에서 1, 바깥으로 lo/hi 까지 선형 감소 */
function band(v: number, lo: number, idealLo: number, idealHi: number, hi: number): number {
  if (v <= lo || v >= hi) return 0;
  if (v < idealLo) return (v - lo) / (idealLo - lo);
  if (v > idealHi) return (hi - v) / (hi - idealHi);
  return 1;
}

export function extractMetrics(
  landmarks: NormalizedLandmark[],
  w: number,
  h: number,
): FaceMetrics {
  const p = (i: number) => toPx(landmarks[i], w, h);

  const foreheadTop = p(IDX.foreheadTop);
  const chin = p(IDX.chin);
  const glabella = p(IDX.glabella);
  const subnasale = p(IDX.subnasale);
  const nasion = p(IDX.nasion);
  const faceWidth = dist(p(IDX.faceR), p(IDX.faceL));
  const faceHeight = Math.max(chin.y - foreheadTop.y, 1);

  // 삼정
  const upper = Math.max(glabella.y - foreheadTop.y, 0);
  const middle = Math.max(subnasale.y - glabella.y, 0);
  const lower = Math.max(chin.y - subnasale.y, 0);
  const sum = Math.max(upper + middle + lower, 1);

  // 눈매 (양안 평균 EAR)
  const earR = dist(p(IDX.eyeR_top), p(IDX.eyeR_bot)) / Math.max(dist(p(IDX.eyeR_out), p(IDX.eyeR_in)), 1);
  const earL = dist(p(IDX.eyeL_top), p(IDX.eyeL_bot)) / Math.max(dist(p(IDX.eyeL_out), p(IDX.eyeL_in)), 1);
  const eyeAspect = (earR + earL) / 2;

  // 코
  const noseWidthRatio = dist(p(IDX.alaR), p(IDX.alaL)) / Math.max(faceWidth, 1);
  const noseLengthRatio = Math.max(subnasale.y - nasion.y, 0) / faceHeight;

  // 입
  const mouthR = p(IDX.mouthR);
  const mouthL = p(IDX.mouthL);
  const lipTop = p(IDX.lipTop);
  const lipBot = p(IDX.lipBot);
  const mouthWidthRatio = dist(mouthR, mouthL) / Math.max(faceWidth, 1);
  const lipCenterY = (lipTop.y + lipBot.y) / 2;
  const cornerY = (mouthR.y + mouthL.y) / 2;
  // 입꼬리가 입술 중심보다 위면(+): 얼굴높이로 정규화
  const mouthCurve = (lipCenterY - cornerY) / faceHeight;

  // 대칭도 — 코 중앙선 기준 좌우 거리 비교
  const midX = (nasion.x + p(IDX.noseTip).x + chin.x) / 3;
  const pairs: Array<[number, number]> = [
    [IDX.eyeR_out, IDX.eyeL_out],
    [IDX.eyeR_in, IDX.eyeL_in],
    [IDX.mouthR, IDX.mouthL],
    [IDX.alaR, IDX.alaL],
    [IDX.faceR, IDX.faceL],
  ];
  let asym = 0;
  for (const [r, l] of pairs) {
    const dr = Math.abs(p(r).x - midX);
    const dl = Math.abs(p(l).x - midX);
    asym += Math.abs(dr - dl) / Math.max(faceWidth, 1);
  }
  const symmetry = clamp(1 - asym / pairs.length / 0.18, 0, 1);

  return {
    upperRatio: upper / sum,
    middleRatio: middle / sum,
    lowerRatio: lower / sum,
    eyeAspect,
    noseWidthRatio,
    noseLengthRatio,
    mouthWidthRatio,
    mouthCurve,
    symmetry,
  };
}

/** 비율을 해시해서 ±폭의 결정론적 보정값 생성(같은 얼굴 = 같은 값) */
function seededAdjust(m: FaceMetrics, spread: number): number {
  const key = [
    m.upperRatio, m.middleRatio, m.lowerRatio, m.eyeAspect,
    m.noseWidthRatio, m.noseLengthRatio, m.mouthWidthRatio, m.mouthCurve, m.symmetry,
  ]
    .map((x) => Math.round(x * 1000))
    .join(',');
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unit = ((hash >>> 0) % 1000) / 1000; // 0~1
  return (unit - 0.5) * 2 * spread; // -spread ~ +spread
}

function scorePart(k: PartScore['key'], m: FaceMetrics): number {
  switch (k) {
    case 'forehead': {
      // 상정이 1/3 근처 + 너무 좁지 않게
      const bal = band(m.upperRatio, 0.22, 0.3, 0.37, 0.45);
      return Math.round(45 + bal * 50 + m.symmetry * 5);
    }
    case 'eyes': {
      const ear = band(m.eyeAspect, 0.18, 0.26, 0.36, 0.45);
      return Math.round(45 + ear * 45 + m.symmetry * 10);
    }
    case 'nose': {
      const widthOk = band(m.noseWidthRatio, 0.18, 0.24, 0.32, 0.4);
      const lenOk = band(m.noseLengthRatio, 0.2, 0.26, 0.34, 0.42);
      return Math.round(45 + widthOk * 28 + lenOk * 27);
    }
    case 'mouth': {
      const widthOk = band(m.mouthWidthRatio, 0.36, 0.44, 0.52, 0.6);
      // 입꼬리 올라감 가산 (-0.02 ~ +0.03 범위를 0~1로)
      const curve = clamp((m.mouthCurve + 0.02) / 0.05, 0, 1);
      return Math.round(45 + widthOk * 30 + curve * 25);
    }
    case 'jaw': {
      const bal = band(m.lowerRatio, 0.24, 0.3, 0.37, 0.45);
      return Math.round(45 + bal * 40 + m.symmetry * 15);
    }
  }
}

const PART_META: Array<{ key: PartScore['key']; label: string; idx: number }> = [
  { key: 'forehead', label: '이마 · 상정', idx: IDX.foreheadTop },
  { key: 'eyes', label: '눈 · 안목', idx: IDX.eyeR_top },
  { key: 'nose', label: '코 · 재물창고', idx: IDX.noseTip },
  { key: 'mouth', label: '입 · 복문', idx: IDX.lipTop },
  { key: 'jaw', label: '턱 · 하관', idx: IDX.chin },
];

const PART_WEIGHT: Record<PartScore['key'], number> = {
  forehead: 0.2,
  eyes: 0.22,
  nose: 0.26,
  mouth: 0.16,
  jaw: 0.16,
};

/** 데모/폴백용 결과 — 모델 로드가 막힌 환경(호스팅 프리뷰 등)에서 UI 확인용.
 *  실제 측정이 아니라 대략적인 얼굴 비례 좌표를 씀. */
export function demoAnalysis(): AnalysisResult {
  const metrics: FaceMetrics = {
    upperRatio: 0.32,
    middleRatio: 0.34,
    lowerRatio: 0.34,
    eyeAspect: 0.3,
    noseWidthRatio: 0.27,
    noseLengthRatio: 0.3,
    mouthWidthRatio: 0.47,
    mouthCurve: 0.012,
    symmetry: 0.82,
  };
  const parts: PartScore[] = PART_META.map(({ key, label }) => ({
    key,
    label,
    score: clamp(scorePart(key, metrics), 0, 100),
  }));
  const geo = parts.reduce((acc, prt) => acc + prt.score * PART_WEIGHT[prt.key], 0);
  const total = clamp(Math.round(geo * 0.7 + (geo + seededAdjust(metrics, 18)) * 0.3), 1, 99);
  const points: AnalysisResult['points'] = {
    forehead: { x: 0.5, y: 0.2 },
    eyes: { x: 0.42, y: 0.43 },
    nose: { x: 0.5, y: 0.56 },
    mouth: { x: 0.5, y: 0.72 },
    jaw: { x: 0.5, y: 0.9 },
  };
  return { totalScore: total, metrics, parts, points };
}

export function analyzeLandmarks(
  landmarks: NormalizedLandmark[],
  w: number,
  h: number,
): AnalysisResult {
  const metrics = extractMetrics(landmarks, w, h);

  const parts: PartScore[] = PART_META.map(({ key, label }) => ({
    key,
    label,
    score: clamp(scorePart(key, metrics), 0, 100),
  }));

  const geo = parts.reduce((acc, prt) => acc + prt.score * PART_WEIGHT[prt.key], 0);
  const total = clamp(Math.round(geo * 0.7 + (geo + seededAdjust(metrics, 18)) * 0.3), 1, 99);

  const points = PART_META.reduce(
    (acc, { key, idx }) => {
      acc[key] = { x: landmarks[idx].x, y: landmarks[idx].y };
      return acc;
    },
    {} as AnalysisResult['points'],
  );

  return { totalScore: total, metrics, parts, points };
}
