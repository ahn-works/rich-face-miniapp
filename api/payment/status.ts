/* POST /api/payment/status  body: { orderNo } — 결제 상태 조회(내역 확인용) */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getPaymentStatus, TossApiError } from '../_lib/toss';
import { requireSession } from '../_lib/session';
import { kvGet, keys } from '../_lib/store';

const isTest = process.env.TOSS_PAY_TEST_MODE !== 'false';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  const userKey = requireSession(req, res);
  if (userKey === null) return;

  const { orderNo } = (req.body ?? {}) as { orderNo?: string };
  if (!orderNo) return res.status(400).json({ error: 'BAD_REQUEST' });

  const order = await kvGet<{ userKey: number }>(keys.order(orderNo));
  if (!order || order.userKey !== userKey) return res.status(404).json({ error: 'ORDER_NOT_FOUND' });

  try {
    const status = await getPaymentStatus({ orderNo, isTestPayment: isTest, userKey });
    return res.status(200).json(status);
  } catch (e) {
    const err = e as TossApiError;
    return res.status(502).json({ error: 'PAYMENT_STATUS_FAILED', message: err.reason });
  }
}
