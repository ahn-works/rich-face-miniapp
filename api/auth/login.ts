/* POST /api/auth/login
   body: { authorizationCode, referrer }
   앱인토스 SDK 의 appLogin() 이 준 인가 코드를 서버에서 토큰으로 교환하고,
   사용자 정보를 조회해 세션을 만든다. 토큰·민감정보는 클라이언트로 내려보내지 않는다. */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateToken, loginMe, TossApiError } from '../_lib/toss';
import { issueSession } from '../_lib/session';
import { kvSet, keys } from '../_lib/store';

function displayName(name: string | null | undefined, userKey: number): string {
  if (name && name.trim()) return name.trim();
  const a = ['든든한', '야무진', '똑부러진', '성실한', '느긋한'];
  const b = ['리치', '부자', '곰손', '다람쥐'];
  return `${a[userKey % a.length]} ${b[(userKey >> 3) % b.length]}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });

  const { authorizationCode, referrer } = (req.body ?? {}) as {
    authorizationCode?: string;
    referrer?: string;
  };
  if (!authorizationCode) {
    return res.status(400).json({ error: 'BAD_REQUEST', message: 'authorizationCode 가 필요해요.' });
  }

  try {
    const tokens = await generateToken(authorizationCode, referrer || 'DEFAULT');
    const me = await loginMe(tokens.accessToken);

    await kvSet(
      keys.tokens(me.userKey),
      {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: Date.now() + tokens.expiresIn * 1000,
      },
      60 * 60 * 24 * 14,
    );

    // 화면 표시에 필요한 최소 정보만 보관 (ci/di/phone 등은 저장하지 않음)
    const profile = {
      userKey: me.userKey,
      nickname: displayName(me.name, me.userKey),
      agreedTerms: me.agreedTerms ?? [],
    };
    await kvSet(keys.profile(me.userKey), profile);

    issueSession(res, me.userKey);
    return res.status(200).json({ userId: String(me.userKey), nickname: profile.nickname });
  } catch (e) {
    const err = e as TossApiError;
    const status = err.errorCode === 'NO_MTLS_CERT' ? 503 : 502;
    return res.status(status).json({
      error: 'TOSS_LOGIN_FAILED',
      errorCode: err.errorCode,
      message: err.reason ?? '토스 로그인에 실패했어요.',
    });
  }
}
