/* 같은 오리진(/api)의 서버리스 API 클라이언트.
   Vercel 배포본에서는 실제 서버가 붙고, 서버가 없는 환경(정적 프리뷰 등)에서는
   apiAvailable=false 로 떨어져 로컬 모드로 동작한다. */

let available: boolean | null = null;

export function apiKnownUnavailable(): boolean {
  return available === false;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      ...init,
    });
  } catch (e) {
    available = false;
    throw new ApiError(0, 'NETWORK', (e as Error).message);
  }

  // 정적 호스팅은 /api 요청에 HTML(404 페이지)을 돌려주기도 한다
  const ctype = res.headers.get('content-type') ?? '';
  if (!ctype.includes('application/json')) {
    available = false;
    throw new ApiError(res.status, 'NO_API', '서버 API를 사용할 수 없어요.');
  }

  available = true;
  const data = await res.json();
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? 'ERROR', data?.message ?? '요청에 실패했어요.');
  }
  return data as T;
}
