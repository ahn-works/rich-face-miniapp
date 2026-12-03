import { useState } from 'react';
import { Copy, Swords } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { toast } from '../components/ui/Toast';
import { getToss } from '../lib/toss';

/** 친구 코드 → 결정론적 점수(0~99). 같은 코드는 항상 같은 점수. */
function scoreFromCode(code: string): number {
  let h = 2166136261;
  const norm = code.trim().toUpperCase();
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 99) + 1;
}

export default function BattleScreen() {
  const { referralCode, bestScore } = useAppStore();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ me: number; friend: number } | null>(null);

  const shareLink = `https://richface.app/?ref=${referralCode}`;

  const copy = async () => {
    const { shared } = await getToss().share({
      title: '리치 페이스 관상 대결',
      text: '내 부자 관상 점수랑 비교해봐요',
      url: shareLink,
    });
    toast(shared ? '초대 링크를 공유했어요' : '링크를 복사했어요');
  };

  const battle = () => {
    if (bestScore === 0) {
      toast('먼저 내 얼굴을 분석해 주세요', 'warn');
      return;
    }
    if (code.trim().length < 3) {
      toast('친구 코드를 입력해 주세요', 'warn');
      return;
    }
    setResult({ me: bestScore, friend: scoreFromCode(code) });
  };

  const win = result && result.me >= result.friend;

  return (
    <div className="scroll-page px">
      <div style={{ paddingTop: 10 }}>
        <h1 className="t-title" style={{ margin: '0 0 6px' }}>
          관상 대결
        </h1>
        <p className="t-sub" style={{ margin: 0 }}>
          친구 코드로 부자 관상 점수를 1:1로 비교해요.
        </p>
      </div>

      <div style={{ height: 18 }} />

      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div className="t-caption">내 초대 코드</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-strong)', letterSpacing: '0.04em' }}>
            {referralCode}
          </div>
        </div>
        <button className="btn btn-sm btn-ghost" onClick={copy}>
          <Copy size={15} /> 공유
        </button>
      </div>

      <div style={{ height: 14 }} />

      <div className="card">
        <label className="t-caption" style={{ display: 'block', marginBottom: 8 }}>
          친구 코드 입력
        </label>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="RF-0000"
          style={{
            width: '100%',
            height: 50,
            border: 'none',
            background: 'var(--surface)',
            borderRadius: 10,
            padding: '0 14px',
            fontSize: 16,
            fontWeight: 600,
            color: 'var(--text-strong)',
            textTransform: 'uppercase',
          }}
        />
        <div style={{ height: 12 }} />
        <button className="btn btn-primary" onClick={battle}>
          <Swords size={18} /> 점수 비교하기
        </button>
      </div>

      {result && (
        <div className="card rise" style={{ marginTop: 16, textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: win ? 'var(--gold-ink)' : 'var(--text-sub)', marginBottom: 16 }}>
            {win ? '내 관상 승리 🏆' : '이번엔 친구 승'}
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20, justifyContent: 'center', height: 140 }}>
            {[
              ['나', result.me, 'var(--gold)'],
              ['친구', result.friend, 'var(--blue)'],
            ].map(([label, score, color]) => (
              <div key={label as string} style={{ flex: 1, maxWidth: 90 }}>
                <div
                  style={{
                    height: `${(score as number) * 1.1 + 10}px`,
                    background: color as string,
                    borderRadius: 10,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'center',
                    paddingTop: 8,
                    color: '#fff',
                    fontWeight: 700,
                    transition: 'height 0.6s cubic-bezier(0.22,1,0.36,1)',
                  }}
                >
                  {score as number}
                </div>
                <div className="t-sub" style={{ marginTop: 8 }}>
                  {label as string}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="t-caption" style={{ marginTop: 20, lineHeight: 1.5 }}>
        친구 점수는 초대 코드 기반의 비공개 단방향 비교예요. 상대의 개인정보는 공유되지 않아요.
      </p>
    </div>
  );
}
