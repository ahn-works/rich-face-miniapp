/* POST /api/payment/execute  body: { orderNo }
   클라이언트가 checkoutPayment 로 인증을 마친 뒤 호출. 서버가 실제 결제를 실행하고 권한을 지급. */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { executePayment, TossApiError } from '../_lib/toss';
import { requireSession } from '../_lib/session';
import { kvGet, kvSet, keys } from '../_lib/store';

const isTest = process.env.TOSS_PAY_TEST_MODE !== 'false';

interface Order {
  userKey: number;
  productId: string;
  amount: number;
  payToken: string;
  status: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  const userKey = requireSession(req, res);
  if (userKey === null) return;

  const { orderNo } = (req.body ?? {}) as { orderNo?: string };
  if (!orderNo) return res.status(400).json({ error: 'BAD_REQUEST' });

  const order = await kvGet<Order>(keys.order(orderNo));
  if (!order || order.userKey !== userKey) return res.status(404).json({ error: 'ORDER_NOT_FOUND' });
  if (order.status === 'DONE') return res.status(200).json({ success: true, alreadyDone: true });

  try {
    const result = await executePayment(order.payToken, isTest, orderNo, userKey);

    if (result.code !== 0) {
      await kvSet(keys.order(orderNo), { ...order, status: 'FAILED' }, 60 * 60);
      return res.status(200).json({ success: false, message: result.msg ?? result.stateMsg ?? '결제가 완료되지 않았어요.' });
    }

    await kvSet(keys.order(orderNo), { ...order, status: 'DONE', transactionId: result.transactionId }, 60 * 60 * 24);

    // 상품별 권한 지급
    if (order.productId === 'detail_report') {
      await kvSet(keys.entitlement(userKey), { unlocked: true, grantedAt: Date.now() });
    } else {
      const prev = (await kvGet<{ credits?: number }>(keys.entitlement(userKey))) ?? {};
      const add = order.productId === 'credit_pack_10' ? 10 : 3;
      await kvSet(keys.entitlement(userKey), { ...prev, credits: (prev.credits ?? 0) + add });
    }

    return res.status(200).json({ success: true, paidAmount: result.paidAmount, transactionId: result.transactionId });
  } catch (e) {
    const err = e as TossApiError;
    return res.status(err.errorCode === 'NO_MTLS_CERT' ? 503 : 502).json({
      error: 'PAYMENT_EXECUTE_FAILED',
      errorCode: err.errorCode,
      message: err.reason ?? '결제 처리에 실패했어요.',
    });
  }
}
