/* /api/spending
   GET  → 저장된 소비 내역 + 분석 결과
   POST → { text? , entries? } 저장(텍스트면 서버에서 파싱). 반환: 분석 결과
   DELETE → 전체 삭제 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireSession } from '../_lib/session';
import { kvGet, kvSet, kvDel, keys } from '../_lib/store';
import { parseSpendingText, analyzeSpending, categorize } from '../../shared/spending';
import type { SpendingEntry } from '../../shared/spending';

const MAX_ENTRIES = 500;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userKey = requireSession(req, res);
  if (userKey === null) return;

  const key = keys.spending(userKey);

  if (req.method === 'GET') {
    const entries = (await kvGet<SpendingEntry[]>(key)) ?? [];
    const month = typeof req.query.month === 'string' ? req.query.month : undefined;
    return res.status(200).json({ entries, analysis: analyzeSpending(entries, month) });
  }

  if (req.method === 'DELETE') {
    await kvDel(key);
    return res.status(200).json({ ok: true, entries: [], analysis: analyzeSpending([]) });
  }

  if (req.method === 'POST') {
    const { text, entries: incoming } = (req.body ?? {}) as {
      text?: string;
      entries?: Array<Partial<SpendingEntry>>;
    };

    let parsed: SpendingEntry[] = [];
    if (typeof text === 'string' && text.trim()) {
      parsed = parseSpendingText(text);
    }
    if (Array.isArray(incoming)) {
      for (const e of incoming) {
        const amount = Number(e.amount);
        if (!e.date || !Number.isFinite(amount) || amount <= 0) continue;
        const merchant = (e.merchant ?? '미상').toString().slice(0, 60);
        parsed.push({
          id: Math.random().toString(36).slice(2, 10),
          date: String(e.date).slice(0, 10),
          merchant,
          amount: Math.round(amount),
          category: e.category ?? categorize(merchant),
        });
      }
    }

    if (parsed.length === 0) {
      return res.status(400).json({ error: 'NOTHING_PARSED', message: '소비 내역을 읽지 못했어요. 형식을 확인해 주세요.' });
    }

    const prev = (await kvGet<SpendingEntry[]>(key)) ?? [];
    const merged = [...prev, ...parsed].slice(-MAX_ENTRIES);
    await kvSet(key, merged);

    return res.status(200).json({ added: parsed.length, entries: merged, analysis: analyzeSpending(merged) });
  }

  return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
}
