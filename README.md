# 리치 페이스 (Rich Face) — 앱인토스 미니앱

AI 얼굴 관상 점수로 유입을 만들고, 소비 리포트(기회비용)·저축·운세로 재방문시키는 금융 엔터테인먼트 미니앱.
**앱인토스 WebView 규격 + Vercel 서버리스 백엔드**로 실제 배포 가능한 구성입니다.

---

## 먼저 알아야 할 것 — 토스 결제내역 자동 연동은 불가능합니다

앱인토스가 미니앱에 제공하는 파트너 API는 **토스 로그인 / 토스페이 / 인앱결제(IAP) / 인앱광고 / 토스 포인트 지급 / 메시지 발송**뿐입니다.
공식 문서에 **마이데이터·결제내역·거래내역·자산조회 API는 존재하지 않습니다.** 사업자등록이 있어도 열리지 않습니다
(사업자등록은 광고 집행·정산·토스페이 사용을 위한 요건이지, 사용자 금융데이터 접근 권한이 아닙니다).

그래서 소비 분석은 **사용자가 직접 제공하는 데이터**로만 동작하게 만들었습니다.

| 경로 | 구현 | 비고 |
| --- | --- | --- |
| 소비내역 텍스트 붙여넣기 | `shared/spending.ts` 파서 | 키 없이 바로 동작. 날짜 상속·합계줄 제외 처리 |
| 영수증/캡처 이미지 OCR | `POST /api/spending/ocr` | `GEMINI_API_KEY` 설정 시 동작. 없으면 안내 후 비활성 |

수집 후 **카테고리 분류 → 월 집계 → '줄일 수 있는 돈' 산출 → 10년 복리 기회비용**은 전부 로컬 수식으로 정확히 계산합니다
(LLM에 계산을 맡기지 않습니다).

---

## 구조

```
api/                      Vercel 서버리스 (Node)
  _lib/toss.ts            앱인토스 파트너 API 클라이언트 (mTLS)
  _lib/session.ts         HMAC 서명 세션 쿠키
  _lib/store.ts           Upstash Redis(REST) / 메모리 폴백
  auth/login|me|disconnect
  payment/create|execute|status
  spending/index|ocr
shared/spending.ts        소비 파싱·분류·분석 (클라이언트·서버 공용)
src/                      Vite + React WebView 앱
public/mediapipe/         얼굴 랜드마크 모델·wasm (동일 출처 번들)
```

### 토스 로그인 흐름
1. 클라이언트: SDK `appLogin()` → `authorizationCode`
2. 서버: `POST /user/oauth2/generate-token` → accessToken
3. 서버: `GET /user/oauth2/login-me` → `userKey` (+동의 약관)
4. 서버: 세션 쿠키 발급. **토큰·CI/DI·전화번호는 클라이언트로 내려보내지 않고 저장도 하지 않습니다.**
5. 연결 해제: `remove-by-access-token` 호출 + 미니앱이 보관한 사용자 데이터 전부 삭제

### 토스페이 결제 흐름 (1,200원 정밀 리포트)
1. 서버 `POST /pay/make-payment` → `payToken` (금액은 **서버 상품표**에서 결정, 클라이언트 값 불신)
2. 클라이언트 SDK `checkoutPayment({ params: { payToken } })` → 사용자 인증
3. 서버 `POST /pay/execute-payment` → `code === 0` 이면 권한 지급
4. `POST /pay/get-payment-status` 로 상태 조회

### 광고
`loadFullScreenAd`(프리로드) → `showFullScreenAd` → `userEarnedReward` 이벤트에서만 리워드 지급.

---

## 배포

### 1) Vercel
```bash
vercel link && vercel env pull   # 또는 대시보드에서 환경변수 입력
vercel --prod
```
- 환경변수는 `.env.example` 참고. **`TOSS_CLIENT_CERT` / `TOSS_CLIENT_KEY`(mTLS) 와 `SESSION_SECRET` 은 필수**입니다.
- 저장소는 Upstash Redis 연결을 권장합니다. 없으면 메모리라 서버리스 인스턴스마다 날아갑니다.
- mTLS 호출을 위해 앱인토스 측 방화벽/IP 허용 설정이 필요할 수 있습니다(서버 API 문서 참고).

### 2) 앱인토스
```bash
npm run build     # ait build
npm run deploy    # ait deploy
```
- `public/app.json` 의 `deploymentId` 는 기존 빌드와 연결된 값이라 유지했습니다.
- 콘솔에서 **로그인 약관 URL**, **광고 유닛(광고 그룹 ID)** 을 등록한 뒤 `api/` 와 `src/lib/toss.ts` 의 해당 지점에 반영하세요.

---

## 앱인토스 심사 기준 반영

- 테마 **라이트 모드**로 구현
- 탭바는 **플로팅 스타일 4개** (토스 메인 하단탭처럼 보이지 않게)
- 상단 네비게이션은 플랫폼 제공 — **커스텀 뒤로가기 없음**
- **진입 즉시 로그인/바텀시트 없음**. 로그인은 사용자가 버튼을 누를 때만 호출
- `alert`/`confirm` 미사용 → 바텀시트·토스트
- 해요체, 슬랭 없음, 아이콘 24~40px·한 번에 1개
- 로고 600×600 정사각·직각 (`public/logo-600.png`)
- 연결 해제 시 사용자 데이터 전삭제
- 얼굴 원본 이미지는 메모리에서만 처리하고 저장하지 않음

## 남은 작업

1. mTLS 인증서 발급 후 Vercel 환경변수 등록 → 실결제/실로그인 검증 (`TOSS_PAY_TEST_MODE=false` 전환)
2. 콘솔에서 광고 유닛 발급 후 `loadFullScreenAd`/`showFullScreenAd` `options` 주입
3. 토스페이 호스트 확정 — 문서상 `apps-in-toss-api.toss.im` 과 `pay-apps-in-toss-api.toss.im` 표기가 혼재하므로 `TOSS_PAY_API_HOST` 로 확인 후 고정
4. 전체 랭킹·친구 대결 실데이터(현재 대결은 초대코드 해시 기반 로컬 비교)
5. 기획서 Phase 3: 재물궁합, 월말 성적표, 리치 리추얼, AI 챗봇

> 재미로 보는 엔터테인먼트 콘텐츠이며 실제 운세·금융 조언이 아님을 각 화면에 고지합니다.
