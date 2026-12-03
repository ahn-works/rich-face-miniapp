/* GET /api/auth/me — 현재 세션의 사용자 정보 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { readSession } from '../_lib/session';
import { kvGet, keys } from '../_lib/store';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const userKey = readSession(req);
  if (userKey === null) return res.status(200).json({ user: null });

  const profile = await kvGet<{ userKey: number; nickname: string }>(keys.profile(userKey));
  const entitlement = await kvGet<{ unlocked: boolean }>(keys.entitlement(userKey));

  return res.status(200).json({
    user: profile ? { userId: String(profile.userKey), nickname: profile.nickname } : null,
    unlocked: Boolean(entitlement?.unlocked),
  });
}
