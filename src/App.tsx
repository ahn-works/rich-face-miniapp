import { useEffect } from 'react';
import {
  HashRouter as Router,
  Routes,
  Route,
  NavLink,
  useLocation,
} from 'react-router-dom';
import { Home, Receipt, Cookie, Users } from 'lucide-react';

import HomeScreen from './screens/HomeScreen';
import ScanScreen from './screens/ScanScreen';
import ResultScreen from './screens/ResultScreen';
import RealityScreen from './screens/RealityScreen';
import FortuneScreen from './screens/FortuneScreen';
import BattleScreen from './screens/BattleScreen';
import { Toaster } from './components/ui/Toast';
import { getToss } from './lib/toss';
import { useAppStore } from './store/useAppStore';

// 탭바: 2~5개, 토스 플로팅 스타일. 토스 메인 하단탭처럼 보이지 않게 함.
const NAV = [
  { to: '/', label: '홈', Icon: Home },
  { to: '/reality', label: '소비', Icon: Receipt },
  { to: '/fortune', label: '운세', Icon: Cookie },
  { to: '/battle', label: '대결', Icon: Users },
];

// 상단 토스 네비게이션은 플랫폼이 제공하므로 커스텀 뒤로가기를 만들지 않음.
// 분석 화면은 탭바를 숨김.
const HIDE_NAV = ['/scan'];

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** 플로팅 탭바 (토스 플로팅 스타일, 하단 꽉찬 바가 아님) */
function FloatingTabBar() {
  return (
    <nav
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)',
        width: 'calc(100% - 32px)',
        maxWidth: 'calc(var(--maxw) - 32px)',
        height: 'var(--tabbar-h)',
        background: 'var(--surface)',
        borderRadius: 999,
        boxShadow: 'var(--shadow-float)',
        display: 'flex',
        padding: '0 6px',
        zIndex: 200,
      }}
    >
      {NAV.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          style={({ isActive }) => ({
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            textDecoration: 'none',
            color: isActive ? 'var(--gold-ink)' : 'var(--text-faint)',
          })}
        >
          {({ isActive }) => (
            <>
              <Icon size={22} strokeWidth={isActive ? 2.4 : 1.8} />
              <span style={{ fontSize: 11, fontWeight: isActive ? 700 : 500 }}>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function Shell() {
  const location = useLocation();
  const hideNav = HIDE_NAV.includes(location.pathname);
  const setUser = useAppStore((s) => s.setUser);
  const setUnlocked = useAppStore((s) => s.setUnlocked);

  // 기존 세션만 조용히 복원한다(로그인 창을 띄우지 않음 — 진입 즉시 바텀시트 금지 기준).
  useEffect(() => {
    getToss()
      .me()
      .then(({ user, unlocked }) => {
        if (user) setUser(user);
        if (unlocked) setUnlocked(true);
      })
      .catch(() => {});
  }, [setUser, setUnlocked]);

  return (
    <>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/scan" element={<ScanScreen />} />
        <Route path="/result" element={<ResultScreen />} />
        <Route path="/reality" element={<RealityScreen />} />
        <Route path="/fortune" element={<FortuneScreen />} />
        <Route path="/battle" element={<BattleScreen />} />
      </Routes>
      {!hideNav && <FloatingTabBar />}
      <Toaster />
    </>
  );
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <Shell />
    </Router>
  );
}
