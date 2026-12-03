/* =========================================================================
   토스(앱인토스) 브릿지 — 실 SDK + 서버 API 연동
     로그인 : SDK appLogin() → 서버가 generate-token/login-me 로 검증 후 세션 발급
     결제   : 서버 make-payment(payToken) → SDK checkoutPayment 인증 → 서버 execute-payment
     광고   : SDK loadFullScreenAd → showFullScreenAd → userEarnedReward
   토스 환경이 아니거나 서버가 없으면 자동으로 Mock 으로 떨어져 앱이 끊기지 않는다.
   ========================================================================= */
import { apiFetch, ApiError } from './api';

export interface TossUser {
  userId: string;
  nickname: string;
}
export type ProductId = 'detail_report' | 'credit_pack_3' | 'credit_pack_10';

export interface TossBridge {
  isTossEnv(): boolean;
  login(): Promise<TossUser>;
  me(): Promise<{ user: TossUser | null; unlocked: boolean }>;
  disconnect(): Promise<void>;
  requestPayment(productId: ProductId): Promise<{ success: boolean; message?: string }>;
  showRewardedAd(): Promise<{ rewarded: boolean }>;
  share(payload: { title: string; text?: string; url: string }): Promise<{ shared: boolean }>;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

/** 토스 앱(WebView) 환경 감지 */
export function isTossEnv(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return /toss/i.test(navigator.userAgent) || 'AppsInToss' in w || '__APPS_IN_TOSS__' in w || '__GRANITE__' in w;
}

let sdkPromise: Promise<typeof import('@apps-in-toss/web-framework')> | null = null;
function getSdk() {
  if (!sdkPromise) sdkPromise = import('@apps-in-toss/web-framework');
  return sdkPromise;
}

/* ------------------------------ Mock(로컬) ------------------------------ */
function mockNickname(): string {
  const a = ['든든한', '야무진', '똑부러진', '성실한'];
  const b = ['리치', '부자', '곰손', '다람쥐'];
  return `${a[Math.floor(Math.random() * a.length)]} ${b[Math.floor(Math.random() * b.length)]}${Math.floor(Math.random() * 90 + 10)}`;
}
async function mockLogin(): Promise<TossUser> {
  await delay(200);
  const saved = localStorage.getItem('rf_mock_user');
  if (saved) return JSON.parse(saved) as TossUser;
  const user: TossUser = { userId: `local_${Date.now()}`, nickname: mockNickname() };
  localStorage.setItem('rf_mock_user', JSON.stringify(user));
  return user;
}

/* ------------------------------- 구현체 ------------------------------- */
class RichFaceBridge implements TossBridge {
  isTossEnv() {
    return isTossEnv();
  }

  async login(): Promise<TossUser> {
    if (!isTossEnv()) return mockLogin();
    try {
      const { appLogin } = await getSdk();
      const { authorizationCode, referrer } = await withTimeout(appLogin(), 120000);
      return await apiFetch<TossUser>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ authorizationCode, referrer }),
      });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_API') return mockLogin();
      throw e;
    }
  }

  async me() {
    try {
      return await apiFetch<{ user: TossUser | null; unlocked: boolean }>('/api/auth/me');
    } catch {
      const saved = localStorage.getItem('rf_mock_user');
      return { user: saved ? (JSON.parse(saved) as TossUser) : null, unlocked: false };
    }
  }

  async disconnect() {
    try {
      await apiFetch('/api/auth/disconnect', { method: 'POST' });
    } catch {
      /* 무시 */
    }
    localStorage.removeItem('rf_mock_user');
  }

  async requestPayment(productId: ProductId) {
    // 서버 없음 / 비토스 → Mock 결제
    if (!isTossEnv()) {
      await delay(600);
      return { success: true };
    }
    try {
      const { payToken, orderNo } = await apiFetch<{ payToken: string; orderNo: string }>(
        '/api/payment/create',
        { method: 'POST', body: JSON.stringify({ productId }) },
      );

      const { checkoutPayment } = await getSdk();
      const auth = await checkoutPayment({ params: { payToken } });
      if (!auth.success) return { success: false, message: auth.reason ?? '결제가 취소됐어요.' };

      const done = await apiFetch<{ success: boolean; message?: string }>('/api/payment/execute', {
        method: 'POST',
        body: JSON.stringify({ orderNo }),
      });
      return done;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_API') {
        await delay(600);
        return { success: true };
      }
      return { success: false, message: (e as Error).message };
    }
  }

  async showRewardedAd(): Promise<{ rewarded: boolean }> {
    if (!isTossEnv()) {
      await delay(1000);
      return { rewarded: true };
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (rewarded: boolean) => {
        if (!settled) {
          settled = true;
          resolve({ rewarded });
        }
      };
      const guard = setTimeout(() => finish(false), 20000);

      getSdk()
        .then(({ loadFullScreenAd, showFullScreenAd }) => {
          loadFullScreenAd({
            onError: () => {
              clearTimeout(guard);
              finish(false);
            },
            onEvent: (e) => {
              if (e.type !== 'loaded') return;
              showFullScreenAd({
                onError: () => finish(false),
                onEvent: (se) => {
                  if (se.type === 'userEarnedReward') {
                    clearTimeout(guard);
                    finish(true);
                  } else if (se.type === 'dismissed' || se.type === 'failedToShow') {
                    clearTimeout(guard);
                    finish(false);
                  }
                },
              });
            },
          });
        })
        .catch(() => {
          clearTimeout(guard);
          finish(false);
        });
    });
  }

  async share(payload: { title: string; text?: string; url: string }) {
    try {
      if (navigator.share) {
        await navigator.share(payload);
        return { shared: true };
      }
      await navigator.clipboard.writeText(payload.url);
      return { shared: true };
    } catch {
      return { shared: false };
    }
  }
}

let bridge: TossBridge | null = null;
export function getToss(): TossBridge {
  if (!bridge) bridge = new RichFaceBridge();
  return bridge;
}
