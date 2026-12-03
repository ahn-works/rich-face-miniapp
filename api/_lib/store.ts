/* 저장소: Upstash Redis(REST) 가 설정돼 있으면 사용, 없으면 메모리(개발용).
   메모리는 서버리스 인스턴스마다 분리되고 사라지므로 운영에선 반드시 KV 를 설정하세요. */

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

export function hasPersistentStore(): boolean {
  return Boolean(URL_ && TOKEN);
}

const mem = new Map<string, string>();

async function upstash(command: unknown[]): Promise<any> {
  const res = await fetch(URL_!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`upstash ${res.status}`);
  const json = (await res.json()) as { result?: unknown };
  return json?.result;
}

export async function kvGet<T>(key: string): Promise<T | null> {
  const raw = hasPersistentStore() ? await upstash(['GET', key]) : (mem.get(key) ?? null);
  if (raw == null) return null;
  try {
    return JSON.parse(raw as string) as T;
  } catch {
    return null;
  }
}

export async function kvSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
  const raw = JSON.stringify(value);
  if (hasPersistentStore()) {
    await upstash(ttlSeconds ? ['SET', key, raw, 'EX', ttlSeconds] : ['SET', key, raw]);
  } else {
    mem.set(key, raw);
  }
}

export async function kvDel(key: string): Promise<void> {
  if (hasPersistentStore()) await upstash(['DEL', key]);
  else mem.delete(key);
}

/* ------------------------------ 도메인 키 ------------------------------ */
export const keys = {
  tokens: (userKey: number) => `rf:tokens:${userKey}`,
  profile: (userKey: number) => `rf:profile:${userKey}`,
  entitlement: (userKey: number) => `rf:entitlement:${userKey}`,
  order: (orderNo: string) => `rf:order:${orderNo}`,
  spending: (userKey: number) => `rf:spending:${userKey}`,
};
