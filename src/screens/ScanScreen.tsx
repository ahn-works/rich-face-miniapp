import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScanFace, AlertCircle } from 'lucide-react';
import { loadFaceLandmarker, analyzeLandmarks, demoAnalysis } from '../lib/faceAnalysis';
import { useAppStore } from '../store/useAppStore';
import { toast } from '../components/ui/Toast';

const STEPS = ['AI 얼굴 모델 불러오는 중', '478개 얼굴 포인트 정밀 측정', '관상 데이터와 교차 분석'];

export default function ScanScreen() {
  const navigate = useNavigate();
  const photoDataUrl = useAppStore((s) => s.photoDataUrl);
  const setResult = useAppStore((s) => s.setResult);

  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!photoDataUrl) {
      navigate('/', { replace: true });
      return;
    }
    if (started.current) return;
    started.current = true;

    let alive = true;

    const run = async () => {
      try {
        // 이미지 로드 보장
        const img = imgRef.current!;
        if (!img.complete || img.naturalWidth === 0) {
          await new Promise<void>((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej(new Error('img load'));
          });
        }
        if (!alive) return;

        setStep(0);

        // 모델 로드/검출 시도. 네트워크(CSP) 등으로 막히면 데모 결과로 폴백해 UI를 계속 볼 수 있게 함.
        let result;
        try {
          const landmarker = await loadFaceLandmarker();
          if (!alive) return;
          setStep(1);
          const det = landmarker.detect(img);
          if (!det.faceLandmarks || det.faceLandmarks.length === 0) {
            setError('정면 얼굴을 찾지 못했어요. 얼굴이 또렷하게 나온 정면 사진으로 다시 해볼까요?');
            return;
          }
          setStep(2);
          result = analyzeLandmarks(det.faceLandmarks[0], img.naturalWidth, img.naturalHeight);
        } catch {
          if (!alive) return;
          setStep(2);
          result = demoAnalysis();
          toast('데모 모드로 표시해요 (AI 모델을 불러올 수 없는 환경)', 'warn');
        }
        if (!alive) return;

        setResult(result);
        setTimeout(() => {
          if (alive) navigate('/result', { replace: true });
        }, 450);
      } catch {
        if (alive) setError('분석 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
      }
    };

    run();
    return () => {
      alive = false;
    };
  }, [photoDataUrl, navigate, setResult]);

  if (error) {
    return (
      <div
        className="scroll-page px"
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}
      >
        <AlertCircle size={44} color="var(--red)" />
        <h2 className="t-section" style={{ margin: '16px 0 8px' }}>
          분석을 못 했어요
        </h2>
        <p className="t-sub" style={{ maxWidth: 300, marginBottom: 28 }}>
          {error}
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/', { replace: true })}>
          다른 사진으로 다시 하기
        </button>
      </div>
    );
  }

  return (
    <div
      className="scroll-page px"
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
    >
      {photoDataUrl && <img ref={imgRef} src={photoDataUrl} alt="" crossOrigin="anonymous" style={{ display: 'none' }} />}

      <div style={{ position: 'relative', width: 180, height: 180, marginBottom: 36 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 24,
            background:
              'linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              height: 3,
              background: 'var(--gold)',
              animation: 'scanline 1.8s infinite linear',
            }}
          />
        </div>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--gold)' }}>
          <ScanFace size={72} strokeWidth={1.2} />
        </div>
      </div>

      <h2 className="t-section" style={{ marginBottom: 20 }}>
        {STEPS[step]}…
      </h2>

      <div style={{ width: '70%', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: i <= step ? 'var(--gold)' : 'var(--surface-3)',
                transition: 'background 0.3s',
              }}
            />
            <span style={{ fontSize: 13, color: i <= step ? 'var(--text)' : 'var(--text-faint)' }}>{s}</span>
          </div>
        ))}
      </div>

      <style>{`@keyframes scanline { 0%{top:0;opacity:0} 10%{opacity:1} 90%{opacity:1} 100%{top:100%;opacity:0} }`}</style>
    </div>
  );
}
