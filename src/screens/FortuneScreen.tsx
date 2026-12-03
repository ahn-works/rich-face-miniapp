import { useState } from 'react';
import { Cookie, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { toast } from '../components/ui/Toast';

const ADVICE = [
  '충동 결제 버튼 앞에서 딱 10분만 참으면 오늘 운이 트여요.',
  '작은 돈이 오늘 들어와요. 커피 한 잔 아끼면 두 배가 돼요.',
  '지갑 정리하기 좋은 날. 안 쓰는 카드부터 치워보세요.',
  '오늘은 남에게 한턱내기보다 나에게 저축 한 번.',
  '구독 서비스 하나 점검하면 새는 돈이 보여요.',
  '현금보다 기분으로 쓰는 날이에요. 장바구니는 하루 재워두세요.',
];
const COLORS = ['골드', '네이비', '아이보리', '딥그린', '버건디'];
const FOODS = ['오렌지', '아몬드', '두부', '사과', '블랙커피'];

function dateSeed(): number {
  const s = new Date().toISOString().slice(0, 10);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export default function FortuneScreen() {
  const { openFortuneToday, hasOpenedFortuneToday, addCredits } = useAppStore();
  const openedToday = hasOpenedFortuneToday();
  const [revealed, setRevealed] = useState(openedToday);

  const seed = dateSeed();
  const advice = ADVICE[seed % ADVICE.length];
  const color = COLORS[(seed >> 3) % COLORS.length];
  const food = FOODS[(seed >> 5) % FOODS.length];
  const number = (seed % 9) + 1;

  const open = () => {
    const first = !openedToday;
    openFortuneToday();
    setRevealed(true);
    if (first) {
      addCredits(1);
      toast('포춘쿠키 오픈! 분석권 1개를 받았어요', 'success');
    }
  };

  return (
    <div className="scroll-page px" style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ paddingTop: 10 }}>
        <h1 className="t-title" style={{ margin: '0 0 6px' }}>
          오늘의 포춘쿠키
        </h1>
        <p className="t-sub" style={{ margin: 0 }}>
          하루 한 번, 오늘의 금전 조언과 행운 아이템을 받아요.
        </p>
      </div>

      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '32px 0' }}>
        {!revealed ? (
          <button onClick={open} style={{ display: 'grid', placeItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 128,
                height: 128,
                borderRadius: '50%',
                background: 'var(--gold-soft)',
                display: 'grid',
                placeItems: 'center',
                color: 'var(--gold)',
              }}
            >
              <Cookie size={64} strokeWidth={1.4} />
            </div>
            <span className="btn btn-primary" style={{ width: 'auto', padding: '0 24px' }}>
              쿠키 깨기
            </span>
          </button>
        ) : (
          <div className="card rise" style={{ width: '100%', textAlign: 'center' }}>
            <Sparkles size={22} color="var(--gold)" style={{ margin: '0 auto 10px' }} />
            <p className="t-body" style={{ margin: '0 0 18px', fontSize: 16, color: 'var(--text-strong)' }}>
              “{advice}”
            </p>
            <div className="divider" style={{ margin: '0 0 16px' }} />
            <div style={{ display: 'flex', justifyContent: 'space-around' }}>
              {[
                ['행운의 색', color],
                ['행운의 음식', food],
                ['행운의 숫자', String(number)],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="t-caption">{k}</div>
                  <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-strong)', marginTop: 4 }}>{v}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {revealed && (
        <p className="t-caption" style={{ textAlign: 'center', paddingBottom: 8 }}>
          {openedToday ? '오늘은 이미 열었어요. 내일 또 만나요!' : ''}
        </p>
      )}
    </div>
  );
}
