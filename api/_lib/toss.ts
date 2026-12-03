/* =========================================================================
   앱인토스 파트너 서버 API 클라이언트 (mTLS)
   - 모든 파트너 API 는 mTLS(클라이언트 인증서) 필수. 인증서 CN 으로 미니앱을 식별.
   - 응답 봉투: { resultType: 'SUCCESS', success: {...} }
                | { resultType: 'FAIL', error: { errorCode, reason, ... } }
     → HTTP 200 이어도 resultType 이 SUCCESS 가 아니면 실패로 처리해야 함.
   ========================================================================= */
import https from 'node:https';

/** 인증/로그인·IAP 등 공통 API 호스트 */
export const AUTH_HOST = process.env.TOSS_API_HOST || 'apps-in-toss-api.toss.im';
/** 토스페이 전용 호스트. 문서상 표기가 갈려서 env 로 교체 가능하게 둠(README 참고). */
export const PAY_HOST = process.env.TOSS_PAY_API_HOST || 'pay-apps-in-toss-api.toss.im';

export class TossApiError extends Error {
  constructor(
    public errorCode: string | number | undefined,
    public reason: string | undefined,
    public status: number,
    public raw: unknown,
  ) {
    super(`[toss ${status}] ${errorCode ?? '-'} ${reason ?? ''}`.trim());
    this.name = 'TossApiError';
  }
}

function pem(value: string | undefined): string | undefined {
  if (!value) return undefined;
  // Vercel 환경변수에 한 줄로 넣는 경우 \n 이스케이프를 복원
  return value.includes('\\n') ? value.replace(/\\n/g, '\n') : value;
}

export function hasCredentials(): boolean {
  return Boolean(process.env.TOSS_CLIENT_CERT && process.env.TOSS_CLIENT_KEY);
}

interface CallOptions {
  host: string;
  path: string;
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
}

/** mTLS 로 파트너 API 호출 후 success 페이로드만 반환. 실패면 TossApiError. */
export function tossCall<T = unknown>(opts: CallOptions): Promise<T> {
  const { host, path, method = 'POST', body, headers = {} } = opts;

  if (!hasCredentials()) {
    return Promise.reject(
      new TossApiError(
        'NO_MTLS_CERT',
        'TOSS_CLIENT_CERT / TOSS_CLIENT_KEY 환경변수가 없어요. 앱인토스 콘솔에서 발급받은 mTLS 인증서를 설정하세요.',
        0,
        null,
      ),
    );
  }

  const payload = body === undefined ? undefined : JSON.stringify(body);

  return new Promise<T>((resolve, reject) => {
    const req = https.request(
      {
        host,
        path,
        method,
        cert: pem(process.env.TOSS_CLIENT_CERT),
        key: pem(process.env.TOSS_CLIENT_KEY),
        ca: pem(process.env.TOSS_SERVER_CA), // 선택
        headers: {
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers,
        },
        timeout: 15000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c as Buffer));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json: any;
          try {
            json = text ? JSON.parse(text) : {};
          } catch {
            reject(new TossApiError('INVALID_JSON', text.slice(0, 200), res.statusCode ?? 0, text));
            return;
          }
          if (json?.resultType === 'SUCCESS') {
            resolve(json.success as T);
          } else {
            reject(
              new TossApiError(
                json?.error?.errorCode,
                json?.error?.reason ?? json?.error?.title,
                res.statusCode ?? 0,
                json,
              ),
            );
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('toss api timeout')));
    req.on('error', (e) => reject(new TossApiError('NETWORK', e.message, 0, e)));
    if (payload) req.write(payload);
    req.end();
  });
}

/* ------------------------------ 토스 로그인 ------------------------------ */
export interface TossTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope?: string;
  tokenType?: string;
}
export interface TossUserInfo {
  userKey: number;
  agreedTerms: string[];
  name?: string | null;
  email?: string | null;
  gender?: 'M' | 'F';
  birthday?: string;
  phone?: string;
  ci?: string;
  di?: string;
  nationality?: string;
  callingCode?: string;
  scope?: string;
}

const AUTH_BASE = '/api-partner/v1/apps-in-toss/user/oauth2';

export function generateToken(authorizationCode: string, referrer: string) {
  return tossCall<TossTokens>({
    host: AUTH_HOST,
    path: `${AUTH_BASE}/generate-token`,
    body: { authorizationCode, referrer },
  });
}

export function loginMe(accessToken: string) {
  return tossCall<TossUserInfo>({
    host: AUTH_HOST,
    path: `${AUTH_BASE}/login-me`,
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export function refreshToken(token: string) {
  return tossCall<TossTokens>({
    host: AUTH_HOST,
    path: `${AUTH_BASE}/refresh-token`,
    body: { refreshToken: token },
  });
}

export function disconnectByAccessToken(accessToken: string) {
  return tossCall<{ userKey: number }>({
    host: AUTH_HOST,
    path: `${AUTH_BASE}/access/remove-by-access-token`,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

/* ------------------------------- 토스페이 ------------------------------- */
const PAY_BASE = '/api-partner/v1/apps-in-toss/pay';

export interface MakePaymentInput {
  amount: number;
  amountTaxFree: number;
  orderNo: string;
  productDesc: string;
  isTestPayment: boolean;
  userKey?: number;
}

export function makePayment(input: MakePaymentInput) {
  const { userKey, ...body } = input;
  return tossCall<{ payToken: string }>({
    host: PAY_HOST,
    path: `${PAY_BASE}/make-payment`,
    body,
    headers: userKey ? { 'x-toss-user-key': String(userKey) } : {},
  });
}

export interface ExecutePaymentResult {
  code: number; // 0 성공, -1 실패
  payToken: string;
  orderNo: string;
  transactionId: string;
  amount: number;
  paidAmount: number;
  discountedAmount: number;
  approvalTime: string;
  payMethod: 'CARD' | 'TOSS_MONEY';
  mode: 'NORMAL' | 'TEST';
  stateMsg: string;
  errorCode?: string;
  msg?: string;
}

export function executePayment(payToken: string, isTestPayment: boolean, orderNo?: string, userKey?: number) {
  return tossCall<ExecutePaymentResult>({
    host: PAY_HOST,
    path: `${PAY_BASE}/execute-payment`,
    body: { payToken, isTestPayment, ...(orderNo ? { orderNo } : {}) },
    headers: userKey ? { 'x-toss-user-key': String(userKey) } : {},
  });
}

export function getPaymentStatus(args: { payToken?: string; orderNo?: string; isTestPayment: boolean; userKey?: number }) {
  const { userKey, ...body } = args;
  return tossCall<{ payStatus: string; orderNo: string; payToken: string; paidAmount: number }>({
    host: PAY_HOST,
    path: `${PAY_BASE}/get-payment-status`,
    body,
    headers: userKey ? { 'x-toss-user-key': String(userKey) } : {},
  });
}
