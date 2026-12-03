import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ImageUp, TrendingUp } from 'lucide-react';
import { preprocessImage } from '../lib/imagePreprocess';
import { useAppStore } from '../store/useAppStore';
import { toast } from '../components/ui/Toast';
import { getToss } from '../lib/toss';

export default function HomeScreen() {
  const navigate = useNavigate();
  const { credits, bestScore, setPhoto, resetAnalysis, user, setUser, clearUser } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('이미지 파일만 올릴 수 있어요', 'warn');
      return;
    }
    setPreparing(true);
    try {
      resetAnalysis();
      // 로그인은 진입 시 자동이 아니라, 사용자가 분석을 시작하는 이 시점에 호출(심사 기준).
      if (!user) getToss().login().then(setUser).catch(() => {});
      const { dataUrl } = await preprocessImage(file); // EXIF 보정 + 1024 리사이즈
      setPhoto(dataUrl);
      navigate('/scan');
    } catch {
      toast('사진을 불러오지 못했어요. 다른 사진으로 해볼까요?', 'warn');
    } finally {
      setPreparing(false);
    }
  };

  return (
    <div className="scroll-page px">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="user"
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <section className="rise" style={{ paddingTop: 12 }}>
        <span className="badge badge-gold" style={{ marginBottom: 14 }}>
          AI 관상 · 무료 1회
        </span>
        <h1 className="t-title" style={{ fontSize: 26, lineHeight: 1.28, margin: '0 0 10px' }}>
          당신 얼굴의
          <br />
          부자 관상 점수는?
        </h1>
        <p className="t-sub" style={{ margin: 0 }}>
          478개 얼굴 포인트를 실제로 측정해 재물 관상을 분석해요. 같은 얼굴은 항상 같은 점수가 나와요.
        </p>
      </section>

      <div style={{ height: 24 }} />

      <button className="btn btn-primary" disabled={preparing} onClick={() => cameraRef.current?.click()}>
        <Camera size={20} />
        {preparing ? '사진 준비 중…' : '지금 촬영해서 분석'}
      </button>
      <div style={{ height: 10 }} />
      <button className="btn btn-ghost" disabled={preparing} onClick={() => fileRef.current?.click()}>
        <ImageUp size={20} />
        앨범에서 사진 올리기
      </button>

      <div style={{ height: 28 }} />

      <div className="card" style={{ display: 'flex', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <div className="t-caption">보유 분석권</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-strong)' }}>{credits}회</div>
        </div>
        <div style={{ width: 1, background: 'var(--line)' }} />
        <div style={{ flex: 1 }}>
          <div className="t-caption">내 최고 점수</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-strong)' }}>
            {bestScore > 0 ? `${bestScore}점` : '—'}
          </div>
        </div>
      </div>

      <div style={{ height: 14 }} />

      {user ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 4px',
          }}
        >
          <span className="t-sub">{user.nickname}님으로 이용 중</span>
          <button
            className="t-caption"
            style={{ textDecoration: 'underline' }}
            onClick={async () => {
              await getToss().disconnect();
              clearUser();
              toast('토스 연결을 해제했어요');
            }}
          >
            연결 해제
          </button>
        </div>
      ) : (
        <div className="card" style={{ background: 'var(--blue-soft)' }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-strong)', marginBottom: 6 }}>
            토스로 시작하면
          </div>
          <p className="t-sub" style={{ margin: '0 0 14px', fontWeight: 400 }}>
            분석 결과와 소비 리포트를 안전하게 보관하고, 기기를 바꿔도 이어서 볼 수 있어요.
          </p>
          <button
            className="btn btn-toss"
            disabled={signingIn}
            onClick={async () => {
              setSigningIn(true);
              try {
                setUser(await getToss().login());
                toast('토스 로그인 완료', 'success');
              } catch {
                toast('로그인하지 못했어요', 'warn');
              } finally {
                setSigningIn(false);
              }
            }}
          >
            토스로 시작하기
          </button>
        </div>
      )}

      <div style={{ height: 20 }} />

      <button
        onClick={() => navigate('/reality')}
        style={{
          width: '100%',
          textAlign: 'left',
          background: 'var(--blue-soft)',
          borderRadius: 'var(--r-card)',
          padding: 18,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: 'var(--blue)',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <TrendingUp size={20} color="#fff" />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-strong)' }}>이 돈 모았으면?</div>
          <div className="t-sub clamp-1">새는 돈을 10년 모으면 뭐가 될지 계산해요</div>
        </div>
      </button>

      <p className="t-caption" style={{ marginTop: 22, lineHeight: 1.5 }}>
        재미로 보는 엔터테인먼트 콘텐츠예요. 실제 운세나 금융 조언이 아니며, 얼굴 사진은 분석 직후 폐기돼요.
      </p>
    </div>
  );
}
