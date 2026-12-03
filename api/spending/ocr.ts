/* POST /api/spending/ocr  body: { imageBase64, mimeType }
   영수증/소비내역 캡처 이미지를 Vision 모델로 파싱해 [{date, merchant, amount}] 로 반환.
   GEMINI_API_KEY 가 없으면 사용 불가 상태를 명확히 알려 준다(가짜 결과를 만들지 않음). */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireSession } from '../_lib/session';
import { categorize } from '../../shared/spending';

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const PROMPT = `이 이미지는 한국의 결제/소비 내역 또는 영수증이야.
보이는 결제 항목을 모두 추출해서 JSON 배열로만 답해. 설명 금지.
형식: [{"date":"YYYY-MM-DD","merchant":"가맹점명","amount":숫자}]
규칙:
- amount 는 콤마 없는 정수(원). 환불/취소 항목은 제외.
- 연도가 안 보이면 올해로 가정.
- 합계/잔액/포인트 줄은 제외하고 개별 결제만.
- 항목이 없으면 [] 만 반환.`;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  const userKey = requireSession(req, res);
  if (userKey === null) return;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'OCR_NOT_CONFIGURED',
      message: '이미지 인식이 아직 설정되지 않았어요. 내역을 텍스트로 붙여넣어 주세요.',
    });
  }

  const { imageBase64, mimeType } = (req.body ?? {}) as { imageBase64?: string; mimeType?: string };
  if (!imageBase64) return res.status(400).json({ error: 'BAD_REQUEST' });

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inline_data: { mime_type: mimeType || 'image/jpeg', data: imageBase64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0, responseMimeType: 'application/json' },
        }),
      },
    );

    if (!r.ok) {
      const detail = await r.text();
      return res.status(502).json({ error: 'OCR_FAILED', message: detail.slice(0, 200) });
    }

    const data = (await r.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]';

    let items: Array<{ date?: string; merchant?: string; amount?: number }> = [];
    try {
      items = JSON.parse(raw);
    } catch {
      const m = raw.match(/\[[\s\S]*\]/);
      items = m ? JSON.parse(m[0]) : [];
    }

    const entries = items
      .filter((i) => Number(i.amount) > 0)
      .map((i) => {
        const merchant = (i.merchant ?? '미상').toString().slice(0, 60);
        return {
          date: (i.date ?? new Date().toISOString().slice(0, 10)).slice(0, 10),
          merchant,
          amount: Math.round(Number(i.amount)),
          category: categorize(merchant),
        };
      });

    return res.status(200).json({ entries });
  } catch (e) {
    return res.status(502).json({ error: 'OCR_FAILED', message: (e as Error).message });
  }
}
