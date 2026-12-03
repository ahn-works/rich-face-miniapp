import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Share2, Sparkles, PlayCircle, CreditCard } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { interpret } from '../data/physiognomyCopy';
import { ScoreGauge } from '../components/ui/ScoreGauge';
import { FaceOverlay } from '../components/ui/FaceOverlay';
import { BottomSheet } from '../components/ui/BottomSheet';
import { toast } from '../components/ui/Toast';
import { getToss } from '../lib/toss';

export default function ResultScreen() {
  const navigate = useNavigate();
  const { lastResult, photoDataUrl, unlockedDetail, unlockDetail, referralCode, user, setUser } =
    useAppStore();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  const interp = useMemo(() => (lastResult ? interpret(lastResult) : null), [lastResult]);

  if (!lastResult || !interp || !photoDataUrl) {
    return (
      <div className="scroll-page px" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <p className="t-sub" style={{ marginBottom: 20 }}>
            분석 결과가 없어요. 먼저 얼굴을 분석해 주세요.
          </p>
          <button className="btn btn-primary" onClick={() => navigate('/')}>
            분석하러 가기
          </button>
        </div>
      </div>
    );
  }

  const unlockByAd = async () => {
    setBusy(true);
    const { rewarded } = await getToss().showRewardedAd();
    setBusy(false);
    if (rewarded) {
      unlockDetail();
      setSheet(false);
      toast('상세 분석이 열렸어요', 'success');
    } else {
      toast('광고가 완료되지 않았어요', 'warn');
    }
  };

  const unlockByPay = async () => {
    setBusy(true);
    if (!user) {
      try {
        setUser(await getToss().login());
      } catch {
        /* 로그인 실패해도 결제 흐름은 서버에서 처리 */
      }
    }
    const { success, message } = await getToss().requestPayment('detail_report');
    setBusy(false);
    if (success) {
      unlockDetail();
      setSheet(false);
      toast('결제 완료! 정밀 리포트가 열렸어요', 'success');
    } else {
      toast(message || '결제가 취소됐어요', 'warn');
    }
  };

  const share = async () => {
    const url = `https://richface.app/?ref=${referralCode}`;
    const { shared } = await getToss().share({
      title: '리치 페이스 · 부자 관상',
      text: `내 부자 관상 ${lastResult.totalScore}점, ${interp.grade}! 너도 한번 찍어봐요`,
      url,
    });
    toast(shared ? '공유 링크를 준비했어요' : '링크를 복사했어요');
  };

  return (
    <div className="scroll-page px">
      <div className="rise" style={{ textAlign: 'center', paddingTop: 8 }}>
        <ScoreGauge score={lastResult.totalScore} />
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 14, flexWrap: 'wrap' }}>
          <span className="badge badge-gold">{interp.grade}</span>
          <span className="badge badge-blue">{interp.archetype}</span>
        </div>
        <p className="t-body" style={{ margin: '14px auto 0', maxWidth: 320 }}>
          {interp.oneLiner}
        </p>
      </div>

      <div style={{ height: 20 }} />
      <FaceOverlay dataUrl={photoDataUrl} points={lastResult.points} parts={lastResult.parts} />

      <div style={{ height: 24 }} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 className="t-section">부위별 정밀 분석</h2>
        {!unlockedDetail && (
          <span className="badge" style={{ background: 'var(--surface-3)', color: 'var(--text-sub)' }}>
            <Lock size={12} /> 잠김
          </span>
        )}
      </div>

      <div style={{ position: 'relative' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            filter: unlockedDetail ? 'none' : 'blur(7px)',
            userSelect: unlockedDetail ? 'auto' : 'none',
            pointerEvents: unlockedDetail ? 'auto' : 'none',
            transition: 'filter 0.3s',
          }}
        >
          {interp.parts.map((p) => (
            <div key={p.key} className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-strong)' }}>{p.label}</span>
                <span style={{ fontWeight: 700, color: 'var(--gold-ink)' }}>{p.score}점</span>
              </div>
              <p className="t-sub" style={{ margin: 0, fontWeight: 400, color: 'var(--text-sub)' }}>
                {p.comment}
              </p>
            </div>
          ))}
          <div className="card" style={{ padding: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
            <Sparkles size={18} color="var(--gold)" />
            <div>
              <div className="t-caption">전성기 · 오늘의 리추얼</div>
              <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-strong)' }}>
                {interp.peakAge} · {interp.luckyRitual}
              </div>
            </div>
          </div>
        </div>

        {!unlockedDetail && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
            <button className="btn btn-primary" style={{ width: 'auto', padding: '0 22px' }} onClick={() => setSheet(true)}>
              <Lock size={18} /> 상세 분석 열기
            </button>
          </div>
        )}
      </div>

      <div style={{ height: 22 }} />
      <button className="btn btn-ghost" onClick={share}>
        <Share2 size={18} /> 친구에게 결과 공유
      </button>
      <div style={{ height: 10 }} />
      <button className="btn btn-toss" onClick={() => navigate('/reality')}>
        이 돈 모았으면? 소비 리포트 보기
      </button>

      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="상세 분석 열기">
        <p className="t-sub" style={{ marginTop: 0, marginBottom: 16 }}>
          부위별 정밀 해석 · 전성기 나이 · 맞춤 리추얼을 한 번에 봐요.
        </p>
        <button className="btn btn-ghost" disabled={busy} onClick={unlockByAd} style={{ marginBottom: 10 }}>
          <PlayCircle size={18} /> 광고 보고 무료로 열기
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={unlockByPay}>
          <CreditCard size={18} /> 1,200원 결제로 바로 열기
        </button>
      </BottomSheet>
    </div>
  );
}
