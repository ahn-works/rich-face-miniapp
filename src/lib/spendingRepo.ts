/* 소비 내역 저장소: 로그인 + 서버가 있으면 서버, 아니면 로컬(localStorage).
   분석 수식은 서버·로컬 모두 shared/spending.ts 를 그대로 쓴다. */
import { apiFetch, ApiError } from './api';
import {
  analyzeSpending,
  parseSpendingText,
  categorize,
  type SpendingAnalysis,
  type SpendingEntry,
} from '../../shared/spending';

const LS_KEY = 'rf_spending_entries';

export type Mode = 'server' | 'local';

export interface SpendingState {
  mode: Mode;
  entries: SpendingEntry[];
  analysis: SpendingAnalysis;
}

function readLocal(): SpendingEntry[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as SpendingEntry[]) : [];
  } catch {
    return [];
  }
}
function writeLocal(entries: SpendingEntry[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(entries.slice(-500)));
  } catch {
    /* 저장 실패는 무시 */
  }
}
function localState(entries: SpendingEntry[]): SpendingState {
  return { mode: 'local', entries, analysis: analyzeSpending(entries) };
}

/** 서버를 못 쓰는 상황(미배포/미로그인)인지 */
function isLocalFallback(e: unknown): boolean {
  return e instanceof ApiError && (e.code === 'NO_API' || e.code === 'NETWORK' || e.status === 401);
}

export async function loadSpending(): Promise<SpendingState> {
  try {
    const r = await apiFetch<{ entries: SpendingEntry[]; analysis: SpendingAnalysis }>('/api/spending');
    return { mode: 'server', ...r };
  } catch (e) {
    if (isLocalFallback(e)) return localState(readLocal());
    throw e;
  }
}

export async function addSpendingText(text: string): Promise<SpendingState> {
  try {
    const r = await apiFetch<{ entries: SpendingEntry[]; analysis: SpendingAnalysis }>('/api/spending', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    return { mode: 'server', ...r };
  } catch (e) {
    if (!isLocalFallback(e)) throw e;
    const parsed = parseSpendingText(text);
    if (parsed.length === 0) throw new ApiError(400, 'NOTHING_PARSED', '소비 내역을 읽지 못했어요.');
    const merged = [...readLocal(), ...parsed];
    writeLocal(merged);
    return localState(merged);
  }
}

export async function addSpendingEntries(entries: Array<Partial<SpendingEntry>>): Promise<SpendingState> {
  try {
    const r = await apiFetch<{ entries: SpendingEntry[]; analysis: SpendingAnalysis }>('/api/spending', {
      method: 'POST',
      body: JSON.stringify({ entries }),
    });
    return { mode: 'server', ...r };
  } catch (e) {
    if (!isLocalFallback(e)) throw e;
    const normalized: SpendingEntry[] = entries
      .filter((x) => Number(x.amount) > 0 && x.date)
      .map((x) => {
        const merchant = (x.merchant ?? '미상').slice(0, 60);
        return {
          id: Math.random().toString(36).slice(2, 10),
          date: String(x.date).slice(0, 10),
          merchant,
          amount: Math.round(Number(x.amount)),
          category: x.category ?? categorize(merchant),
        };
      });
    const merged = [...readLocal(), ...normalized];
    writeLocal(merged);
    return localState(merged);
  }
}

export async function clearSpending(): Promise<SpendingState> {
  try {
    const r = await apiFetch<{ entries: SpendingEntry[]; analysis: SpendingAnalysis }>('/api/spending', {
      method: 'DELETE',
    });
    return { mode: 'server', ...r };
  } catch (e) {
    if (!isLocalFallback(e)) throw e;
    writeLocal([]);
    return localState([]);
  }
}

/** 영수증/캡처 이미지 OCR → 파싱된 항목 (서버 + GEMINI_API_KEY 필요) */
export async function ocrImage(file: File): Promise<Array<Partial<SpendingEntry>>> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] ?? '');
    fr.onerror = () => reject(new Error('read failed'));
    fr.readAsDataURL(file);
  });
  const r = await apiFetch<{ entries: Array<Partial<SpendingEntry>> }>('/api/spending/ocr', {
    method: 'POST',
    body: JSON.stringify({ imageBase64: base64, mimeType: file.type }),
  });
  return r.entries;
}
