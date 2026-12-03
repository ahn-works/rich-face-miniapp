/* 서명 쿠키 기반 세션. 토스 토큰은 클라이언트에 내려보내지 않고 서버 스토리지에만 둔다. */
import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const COOKIE = 'rf_session';
const MAX_AGE = 60 * 60 * 24 * 14; // 14일 (refresh token 수명과 맞춤)

function secret(): string {
  return process.env.SESSION_SECRET || 'dev-insecure-secret-change-me';
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function issueSession(res: VercelResponse, userKey: number): void {
  const payload = `${userKey}.${Date.now()}`;
  const token = `${Buffer.from(payload).toString('base64url')}.${sign(payload)}`;
  const parts = [
    `${COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${MAX_AGE}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSession(res: VercelResponse): void {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

/** 유효한 세션이면 userKey, 아니면 null */
export function readSession(req: VercelRequest): number | null {
  const raw = req.headers.cookie
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!raw) return null;

  const [b64, sig] = raw.split('.');
  if (!b64 || !sig) return null;
  const payload = Buffer.from(b64, 'base64url').toString('utf8');

  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  const [userKeyStr, issuedStr] = payload.split('.');
  const issued = Number(issuedStr);
  if (!userKeyStr || !Number.isFinite(issued)) return null;
  if (Date.now() - issued > MAX_AGE * 1000) return null;

  const userKey = Number(userKeyStr);
  return Number.isFinite(userKey) ? userKey : null;
}

export function requireSession(req: VercelRequest, res: VercelResponse): number | null {
  const userKey = readSession(req);
  if (userKey === null) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: '로그인이 필요해요.' });
    return null;
  }
  return userKey;
}
