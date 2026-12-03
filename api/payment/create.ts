/* POST /api/payment/create  body: { productId }
   토스페이 결제 생성 → payToken 발급. 금액은 서버 상품표에서 결정(클라이언트 값 불신). */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { makePayment, TossApiError } from '../_lib/toss';
import { requireSession } from '../_lib/session';
import { kvSet, keys } from '../_lib/store';

const PRODUCTS: Record<string, { amount: number; desc: string }> = {
  detail_report: { amount: 1200, desc: '리치 페이스 정밀 리포트' },
  credit_pack_3: { amount: 2900, desc: '분석권 3회 팩' },
  credit_pack_10: { amount: 7900, desc: '분석권 10회 팩' },
};

const isTest = process.env.TOSS_PAY_TEST_MODE !== 'false';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  const userKey = requireSession(req, res);
  if (userKey === null) return;

  const { productId } = (req.body ?? {}) as { productId?: string };
  const product = productId ? PRODUCTS[productId] : undefined;
  if (!product) return res.status(400).json({ error: 'UNKNOWN_PRODUCT' });

  const orderNo = `rf-${userKey}-${Date.now().toString(36)}`;

  try {
    const { payToken } = await makePayment({
      amount: product.amount,
      amountTaxFree: 0,
      orderNo,
      productDesc: product.desc,
      isTestPayment: isTest,
      userKey,
    });

    await kvSet(
      keys.order(orderNo),
      { userKey, productId, amount: product.amount, payToken, status: 'CREATED', createdAt: Date.now() },
      60 * 60,
    );

    return res.status(200).json({ payToken, orderNo, amount: product.amount });
  } catch (e) {
    const err = e as TossApiError;
    return res.status(err.errorCode === 'NO_MTLS_CERT' ? 503 : 502).json({
      error: 'PAYMENT_CREATE_FAILED',
      errorCode: err.errorCode,
      message: err.reason ?? '결제를 시작하지 못했어요.',
    });
  }
}
