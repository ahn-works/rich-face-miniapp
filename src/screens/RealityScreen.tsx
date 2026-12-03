import { useEffect, useRef, useState } from 'react';
import { ClipboardPaste, ImageUp, PiggyBank, RotateCcw, TrendingDown } from 'lucide-react';
import {
  loadSpending,
  addSpendingText,
  addSpendingEntries,
  clearSpending,
  ocrImage,
  type SpendingState,
} from '../lib/spendingRepo';
import { formatKRW, formatKRWShort } from '../../shared/spending';
import { useAppStore } from '../store/useAppStore';
import { toast } from '../components/ui/Toast';
import { BottomSheet } from '../components/ui/BottomSheet';

const SAVINGS_GOAL = 44100000;

const SAMPLE = `11/28 배달의민족 23,000원
11/27 스타벅스 5,600원
11/26 쿠팡 32,900원
11/25 카카오택시 12,400원`;

export default function RealityScreen() {
  const { virtualSavings, addSavings } = useAppStore();
  const [state, setState] = useState<SpendingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadSpending()
      .then(setState)
      .catch(() => toast('내역을 불러오지 못했어요', 'warn'))
      .finally(() => setLoading(false));
  }, []);

  const submitText = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const next = await addSpendingText(text);
      setState(next);
      setText('');
      setSheet(false);
      toast('소비 내역을 반영했어요', 'success');
    } catch (e) {
      toast((e as Error).message || '내역을 읽지 못했어요', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const submitImage = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const entries = await ocrImage(file);
      if (entries.length === 0) {
        toast('이미지에서 결제 항목을 찾지 못했어요', 'warn');
        return;
      }
      setState(await addSpendingEntries(entries));
      toast(`${entries.length}건을 읽었어요`, 'success');
    } catch (e) {
      toast((e as Error).message || '이미지 인식에 실패했어요', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      setState(await clearSpending());
      toast('내역을 지웠어요');
    } finally {
      setBusy(false);
    }
  };

  const a = state?.analysis;
  const hasData = Boolean(a && a.entryCount > 0);
  const daily = a && a.leak > 0 ? Math.max(1000, Math.round(a.leak / 30)) : 0;
  const goalPct = Math.min((virtualSavings / SAVINGS_GOAL) * 100, 100);

  return (
    <div className="scroll-page px">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => submitImage(e.target.files?.[0])}
      />

      <div style={{ paddingTop: 10 }}>
        <h1 className="t-title" style={{ margin: '0 0 6px' }}>
          소비 리포트
        </h1>
        <p className="t-sub" style={{ margin: 0 }}>
          {hasData ? `${a!.month.replace('-', '년 ')}월 · 내역 ${a!.entryCount}건` : '내 소비를 넣으면 새는 돈을 계산해요.'}
        </p>
      </div>

      <div style={{ height: 18 }} />

      {loading && (
        <>
          <div className="skeleton" style={{ height: 96, marginBottom: 10 }} />
          <div className="skeleton" style={{ height: 160 }} />
        </>
      )}

      {!loading && !hasData && (
        <div className="card">
          <TrendingDown size={22} color="var(--gold)" />
          <h2 className="t-section" style={{ margin: '12px 0 6px' }}>
            소비 내역을 넣어 주세요
          </h2>
          <p className="t-sub" style={{ margin: '0 0 16px', fontWeight: 400 }}>
            토스 결제내역을 자동으로 가져오는 기능은 제공되지 않아요. 대신 내역을 복사해 붙여넣거나 캡처를 올리면
            카테고리별로 분석해 드려요.
          </p>
          <button className="btn btn-primary" onClick={() => setSheet(true)}>
            <ClipboardPaste size={18} /> 내역 붙여넣기
          </button>
          <div style={{ height: 10 }} />
          <button className="btn btn-ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
            <ImageUp size={18} /> 캡처·영수증 올리기
          </button>
          <p className="t-caption" style={{ marginTop: 14, lineHeight: 1.6, whiteSpace: 'pre-line' }}>
            이런 형식이면 돼요{'\n'}
            {SAMPLE}
          </p>
        </div>
      )}

      {!loading && hasData && a && (
        <>
          <div style={{ display: 'flex', gap: 10 }}>
            <div className="card" style={{ flex: 1, padding: 16 }}>
              <div className="t-caption">이번 달 총 지출</div>
              <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--text-strong)', marginTop: 4 }}>
                {formatKRWShort(a.total)}
              </div>
            </div>
            <div className="card" style={{ flex: 1, padding: 16, background: 'var(--gold-soft)' }}>
              <div className="t-caption" style={{ color: 'var(--gold-ink)' }}>
                줄일 수 있는 돈
              </div>
              <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--gold-ink)', marginTop: 4 }}>
                {formatKRWShort(a.leak)}
              </div>
            </div>
          </div>

          <div style={{ height: 14 }} />

          <h2 className="t-section" style={{ marginBottom: 10 }}>
            어디에 썼나
          </h2>
          <div className="card" style={{ padding: 16 }}>
            {a.byCategory.map((c, i) => (
              <div key={c.key} style={{ marginTop: i === 0 ? 0 : 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-strong)' }}>
                    {c.label}
                    {c.discretionary && (
                      <span className="badge badge-gold" style={{ marginLeft: 6, padding: '2px 6px', fontSize: 11 }}>
                        줄이기 가능
                      </span>
                    )}
                  </span>
                  <span className="t-sub">{formatKRW(c.amount)}</span>
                </div>
                <div style={{ height: 8, background: 'var(--surface-3)', borderRadius: 4, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.round(c.share * 100)}%`,
                      height: '100%',
                      background: c.discretionary ? 'var(--gold)' : 'var(--text-faint)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {a.topMerchants.length > 0 && (
            <>
              <div style={{ height: 20 }} />
              <h2 className="t-section" style={{ marginBottom: 10 }}>
                많이 쓴 곳
              </h2>
              <div className="card" style={{ padding: 8 }}>
                {a.topMerchants.map((m, i) => (
                  <div
                    key={m.merchant}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 10px',
                      borderTop: i === 0 ? 'none' : '1px solid var(--line)',
                    }}
                  >
                    <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-strong)' }} className="clamp-1">
                      {m.merchant}
                    </span>
                    <span className="t-sub" style={{ flexShrink: 0, marginLeft: 12 }}>
                      {formatKRW(m.amount)} · {m.count}회
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {a.leak > 0 && (
            <>
              <div style={{ height: 20 }} />
              <div className="card" style={{ background: 'var(--gold-soft)' }}>
                <div className="t-caption" style={{ color: 'var(--gold-ink)' }}>
                  이 돈 10년 모았다면 (연 4% 복리)
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--gold-ink)', margin: '4px 0 8px' }}>
                  {formatKRWShort(a.year10Compound)}
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-strong)' }}>= {a.tier}</div>
              </div>
              <div style={{ height: 12 }} />
              <p
                className="t-body"
                style={{ background: 'var(--surface-2)', borderRadius: 'var(--r-card)', padding: 16, margin: 0 }}
              >
                {a.comment}
              </p>
            </>
          )}

          <div style={{ height: 22 }} />
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <PiggyBank size={20} color="var(--gold)" />
              <span className="t-section">가상 부자 저금통</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="t-sub">{formatKRW(virtualSavings)}</span>
              <span className="t-caption">목표 {formatKRWShort(SAVINGS_GOAL)}</span>
            </div>
            <div style={{ height: 10, background: 'var(--surface-3)', borderRadius: 6, overflow: 'hidden' }}>
              <div style={{ width: `${goalPct}%`, height: '100%', background: 'var(--gold)', transition: 'width 0.5s' }} />
            </div>
            {daily > 0 && (
              <>
                <div style={{ height: 16 }} />
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    addSavings(daily);
                    toast(`${formatKRW(daily)} 저축했어요`, 'success');
                  }}
                >
                  오늘 하루 참기 · {formatKRW(daily)} 저축
                </button>
              </>
            )}
          </div>

          <div style={{ height: 16 }} />
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-ghost" onClick={() => setSheet(true)}>
              <ClipboardPaste size={18} /> 내역 추가
            </button>
            <button className="btn btn-ghost" disabled={busy} onClick={reset} style={{ maxWidth: 110 }}>
              <RotateCcw size={17} /> 초기화
            </button>
          </div>

          <p className="t-caption" style={{ marginTop: 16, lineHeight: 1.5 }}>
            {state?.mode === 'local'
              ? '지금은 이 기기에만 저장돼요. 토스로 로그인하면 서버에 안전하게 보관돼요.'
              : '내 계정에 안전하게 보관돼요. 연결을 해제하면 함께 삭제돼요.'}
          </p>
        </>
      )}

      <p className="t-caption" style={{ marginTop: 16, lineHeight: 1.5 }}>
        단순 저축 기회비용 시뮬레이터예요. 특정 금융상품 추천이나 수익 보장이 아니며, 실제 수익률은 다를 수 있어요.
      </p>

      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="소비 내역 붙여넣기">
        <p className="t-sub" style={{ marginTop: 0, marginBottom: 10 }}>
          한 줄에 한 건씩 넣어 주세요. 날짜가 없으면 오늘로 봐요.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={SAMPLE}
          rows={7}
          style={{
            width: '100%',
            border: 'none',
            background: 'var(--surface-2)',
            borderRadius: 12,
            padding: 14,
            fontSize: 15,
            lineHeight: 1.6,
            color: 'var(--text-strong)',
            resize: 'none',
          }}
        />
        <div style={{ height: 12 }} />
        <button className="btn btn-primary" disabled={busy || !text.trim()} onClick={submitText}>
          분석하기
        </button>
      </BottomSheet>
    </div>
  );
}
