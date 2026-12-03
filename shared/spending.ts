/* =========================================================================
   소비 분석 공용 모듈 (클라이언트·서버 공용)

   ⚠️ 중요: 앱인토스 미니앱에는 사용자의 토스 결제내역/거래내역을 읽는 API가 없습니다
   (공식 문서에 마이데이터·결제내역·거래내역·자산조회 API가 존재하지 않음).
   따라서 소비 데이터는 사용자가 직접 제공하는 두 경로로만 수집합니다.
     1) 소비내역 텍스트 붙여넣기 → parseSpendingText()
     2) 영수증/소비내역 캡처 이미지 → /api/spending/ocr (Vision 모델 파싱)
   수집 후 분석(카테고리 분류·월 집계·기회비용)은 전부 로컬 수식으로 정확히 계산합니다.
   ========================================================================= */

export type CategoryKey =
  | 'delivery'
  | 'cafe'
  | 'subscription'
  | 'taxi'
  | 'shopping'
  | 'mart'
  | 'fixed'
  | 'etc';

export interface Category {
  key: CategoryKey;
  label: string;
  /** 줄이면 바로 저축으로 바뀌는 '새는 돈' 후보인지 */
  discretionary: boolean;
  keywords: string[];
}

export const CATEGORIES: Category[] = [
  {
    key: 'delivery',
    label: '배달·외식',
    discretionary: true,
    keywords: ['배달의민족', '배민', '쿠팡이츠', '요기요', '치킨', '피자', '마라탕', '떡볶이', '족발', '보쌈', '야식', '버거', '맥도날드', '롯데리아', '버거킹', '김밥', '분식', '중국집', '초밥', '곱창', '포차', '술집', '호프'],
  },
  {
    key: 'cafe',
    label: '카페·간식',
    discretionary: true,
    keywords: ['스타벅스', '투썸', '이디야', '메가커피', '컴포즈', '빽다방', '커피', '카페', '공차', '버블티', '베이커리', '파리바게뜨', '뚜레쥬르', '도넛', '아이스크림', '배스킨', '디저트', '케이크'],
  },
  {
    key: 'subscription',
    label: '구독',
    discretionary: true,
    keywords: ['넷플릭스', 'netflix', '유튜브', 'youtube', '왓챠', '티빙', '웨이브', '쿠팡플레이', '멜론', '스포티파이', 'spotify', '지니뮤직', '밀리의서재', '구독', 'chatgpt', 'openai', 'apple.com', '애플', 'icloud', '디즈니'],
  },
  {
    key: 'taxi',
    label: '택시·이동',
    discretionary: true,
    keywords: ['카카오택시', '카카오 T', '카카오t', '택시', 'uber', '우버', '타다', '킥보드', '따릉이', '쏘카', '그린카'],
  },
  {
    key: 'shopping',
    label: '쇼핑',
    discretionary: true,
    keywords: ['쿠팡', '무신사', '지그재그', '에이블리', '올리브영', '다이소', '알리', '테무', '네이버페이', '11번가', 'g마켓', '지마켓', '옥션', '위메프', '티몬', '백화점', '아울렛', 'ssg', '브랜디'],
  },
  {
    key: 'mart',
    label: '마트·편의점',
    discretionary: false,
    keywords: ['이마트', '홈플러스', '롯데마트', '코스트코', 'gs25', 'cu', '씨유', '세븐일레븐', '이마트24', '편의점', '마트', '農협', '하나로'],
  },
  {
    key: 'fixed',
    label: '고정비',
    discretionary: false,
    keywords: ['관리비', '월세', '전기', '가스', '수도', '통신', 'skt', 'kt', 'lg유플러스', '보험', '대출', '이자', '학원', '헬스', '병원', '약국', '교통카드', '지하철', '버스'],
  },
  { key: 'etc', label: '기타', discretionary: false, keywords: [] },
];

const CATEGORY_BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));

export function categoryLabel(key: CategoryKey): string {
  return CATEGORY_BY_KEY.get(key)?.label ?? '기타';
}
export function isDiscretionary(key: CategoryKey): boolean {
  return CATEGORY_BY_KEY.get(key)?.discretionary ?? false;
}

/** 가맹점명으로 카테고리 추정 */
export function categorize(merchant: string): CategoryKey {
  const m = merchant.toLowerCase().replace(/\s+/g, '');
  for (const c of CATEGORIES) {
    for (const kw of c.keywords) {
      if (m.includes(kw.toLowerCase().replace(/\s+/g, ''))) return c.key;
    }
  }
  return 'etc';
}

export interface SpendingEntry {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  merchant: string;
  amount: number;
  category: CategoryKey;
}

function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 다양한 날짜 표기를 YYYY-MM-DD 로. 연도가 없으면 기준연도 사용. */
function normalizeDate(raw: string | null, refYear: number): string | null {
  if (!raw) return null;
  let m = raw.match(/(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = raw.match(/(\d{1,2})[.\-/월\s]+(\d{1,2})/);
  if (m) return `${refYear}-${pad(+m[1])}-${pad(+m[2])}`;
  return null;
}

/**
 * 붙여넣은 소비내역 텍스트를 파싱.
 * 지원 예: "11/28 배달의민족 23,000원" / "2026.11.28 스타벅스 5,600"
 *          "스타벅스 5600" / "11월 28일 쿠팡 32,900원" / "- 쿠팡 32,900"
 */
const SUMMARY_LINE = /(합계|총액|총\s*지출|총\s*결제|잔액|적립|포인트|사용가능|이번\s*달\s*총)/;

export function parseSpendingText(text: string, refYear = new Date().getFullYear()): SpendingEntry[] {
  const out: SpendingEntry[] = [];
  let lastDate: string | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-•*]\s*/, '');
    if (!line) continue;
    if (SUMMARY_LINE.test(line)) continue; // 합계/잔액 등 요약 줄 제외

    // 금액: 마지막에 등장하는 1,000 이상 숫자(콤마 허용, 뒤에 '원' 선택)
    const amounts = [...line.matchAll(/(\d{1,3}(?:,\d{3})+|\d{3,})\s*원?/g)];
    if (amounts.length === 0) continue;
    const last = amounts[amounts.length - 1];
    const amount = Number(last[1].replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;

    // 날짜: 줄 앞부분에서 추출
    const dateMatch = line.match(
      /^\s*(\d{4}[.\-/년\s]+\d{1,2}[.\-/월\s]+\d{1,2}\s*일?|\d{1,2}[.\-/월\s]+\d{1,2}\s*일?)/,
    );
    // 날짜가 없는 줄은 바로 앞 항목의 날짜를 잇는다(명세서 붙여넣기에서 흔함)
    const date: string =
      normalizeDate(dateMatch ? dateMatch[1] : null, refYear) ??
      lastDate ??
      new Date().toISOString().slice(0, 10);
    lastDate = date;

    // 가맹점: 날짜와 금액을 제거한 나머지
    let merchant = line;
    if (dateMatch) merchant = merchant.slice(dateMatch[0].length);
    merchant = merchant.slice(0, merchant.lastIndexOf(last[0]) >= 0 ? merchant.lastIndexOf(last[0]) : merchant.length);
    merchant = merchant.replace(/[|,\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    merchant = merchant.replace(/^(결제|승인|출금|카드)\s*/, '').trim();
    if (!merchant) merchant = '미상';

    out.push({ id: makeId(), date, merchant, amount, category: categorize(merchant) });
  }

  return out;
}

/* ----------------------------- 분석 ----------------------------- */

const MONTHLY_RATE = 0.04 / 12;
const MONTHS_10Y = 120;

export interface CategoryTotal {
  key: CategoryKey;
  label: string;
  amount: number;
  count: number;
  discretionary: boolean;
  share: number; // 0~1
}

export interface SpendingAnalysis {
  month: string; // YYYY-MM
  total: number;
  leak: number; // 줄일 수 있는 소비 합계
  entryCount: number;
  byCategory: CategoryTotal[];
  topMerchants: Array<{ merchant: string; amount: number; count: number }>;
  /** leak 기준 기회비용 */
  year1: number;
  year10Compound: number;
  tier: string;
  comment: string;
}

export function futureValue(monthly: number): number {
  return Math.round(monthly * ((Math.pow(1 + MONTHLY_RATE, MONTHS_10Y) - 1) / MONTHLY_RATE));
}

const TIERS: Array<{ min: number; tier: string; comment: string }> = [
  { min: 1000000, tier: '포르쉐 911 / 수도권 오피스텔 종잣돈', comment: '줄일 수 있는 돈이 월 100만 원대예요. 10년이면 집 계약금이 통장 대신 허공으로 갑니다.' },
  { min: 500000, tier: '제네시스 GV80 / 수도권 신축 아파트 계약금', comment: '월 50만 원이면 10년 뒤 외제차 한 대. 지금 통장은 그걸 안 사기로 결정한 셈이에요.' },
  { min: 300000, tier: '그랜저 하이브리드 / 아반떼 풀옵션', comment: '배달·구독 월 30만 원. 10년 모으면 새 차 한 대가 조용히 지나가는 중이에요.' },
  { min: 100000, tier: '샤넬 클래식백 / 롤렉스 엔트리 / 경차(캐스퍼)', comment: '카페·간식 월 10만 원. 커피가 명품백을 한 개씩 마시고 있어요.' },
  { min: 1, tier: '제주 왕복 항공권 몇 번 / 최신 스마트폰', comment: '작아 보여도 10년이면 목돈이에요. 구멍은 크기보다 지속이 무섭습니다.' },
  { min: 0, tier: '-', comment: '줄일 만한 소비가 거의 없네요. 이대로만 유지해도 좋아요.' },
];

/** month 가 없으면 가장 최근 달 기준 */
export function analyzeSpending(entries: SpendingEntry[], month?: string): SpendingAnalysis {
  const target = month ?? (entries.length ? entries.map((e) => e.date.slice(0, 7)).sort().reverse()[0] : new Date().toISOString().slice(0, 7));
  const scoped = entries.filter((e) => e.date.startsWith(target));

  const total = scoped.reduce((s, e) => s + e.amount, 0);

  const buckets = new Map<CategoryKey, { amount: number; count: number }>();
  for (const e of scoped) {
    const b = buckets.get(e.category) ?? { amount: 0, count: 0 };
    b.amount += e.amount;
    b.count += 1;
    buckets.set(e.category, b);
  }

  const byCategory: CategoryTotal[] = [...buckets.entries()]
    .map(([key, b]) => ({
      key,
      label: categoryLabel(key),
      amount: b.amount,
      count: b.count,
      discretionary: isDiscretionary(key),
      share: total > 0 ? b.amount / total : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const leak = byCategory.filter((c) => c.discretionary).reduce((s, c) => s + c.amount, 0);

  const merchants = new Map<string, { amount: number; count: number }>();
  for (const e of scoped) {
    const m = merchants.get(e.merchant) ?? { amount: 0, count: 0 };
    m.amount += e.amount;
    m.count += 1;
    merchants.set(e.merchant, m);
  }
  const topMerchants = [...merchants.entries()]
    .map(([merchant, v]) => ({ merchant, ...v }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const tier = TIERS.find((t) => leak >= t.min) ?? TIERS[TIERS.length - 1];

  return {
    month: target,
    total,
    leak,
    entryCount: scoped.length,
    byCategory,
    topMerchants,
    year1: leak * 12,
    year10Compound: futureValue(leak),
    tier: tier.tier,
    comment: tier.comment,
  };
}

/* ----------------------------- 표기 ----------------------------- */
export function formatKRW(won: number): string {
  return `${Math.round(won).toLocaleString()}원`;
}
export function formatKRWShort(won: number): string {
  if (won >= 100000000) return `약 ${(Math.round((won / 100000000) * 100) / 100).toLocaleString()}억 원`;
  if (won >= 10000) return `약 ${Math.round(won / 10000).toLocaleString()}만 원`;
  return `${Math.round(won).toLocaleString()}원`;
}
