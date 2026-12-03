/* POST /api/auth/disconnect — 토스 연결 해제 + 미니앱이 보관한 사용자 데이터 전부 삭제.
   앱인토스 심사 기준: 연결 해제 후 미니앱에 사용자 데이터가 남아 있으면 안 됨. */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { disconnectByAccessToken } from '../_lib/toss';
import { readSession, clearSession } from '../_lib/session';
import { kvGet, kvDel, keys } from '../_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });

  const userKey = readSession(req);
  if (userKey === null) {
    clearSession(res);
    return res.status(200).json({ ok: true });
  }

  const tokens = await kvGet<{ accessToken: string }>(keys.tokens(userKey));
  if (tokens?.accessToken) {
    try {
      await disconnectByAccessToken(tokens.accessToken);
    } catch {
      // 토스 측 해제 실패해도 로컬 데이터는 지운다
    }
  }

  await Promise.all([
    kvDel(keys.tokens(userKey)),
    kvDel(keys.profile(userKey)),
    kvDel(keys.entitlement(userKey)),
    kvDel(keys.spending(userKey)),
  ]);

  clearSession(res);
  return res.status(200).json({ ok: true });
}
