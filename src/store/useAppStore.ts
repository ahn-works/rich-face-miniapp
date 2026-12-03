import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AnalysisResult } from '../lib/faceAnalysis';
import type { TossUser } from '../lib/toss';

function makeReferralCode(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `RF-${n}`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

interface AppState {
  // 영속 (개인정보/얼굴원본 제외)
  user: TossUser | null;
  credits: number;
  virtualSavings: number;
  bestScore: number;
  fortuneDate: string | null;
  referralCode: string;

  // 메모리 전용 (새로고침 시 소멸 = 얼굴 원본 미저장 원칙)
  photoDataUrl: string | null;
  lastResult: AnalysisResult | null;
  unlockedDetail: boolean;

  setUser: (u: TossUser) => void;
  clearUser: () => void;
  setUnlocked: (v: boolean) => void;
  addCredits: (n: number) => void;
  useCredit: () => boolean;
  addSavings: (won: number) => void;
  openFortuneToday: () => void;
  hasOpenedFortuneToday: () => boolean;

  setPhoto: (dataUrl: string | null) => void;
  setResult: (r: AnalysisResult) => void;
  unlockDetail: () => void;
  resetAnalysis: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      credits: 1, // 최초 1회 무료 분석권
      virtualSavings: 0,
      bestScore: 0,
      fortuneDate: null,
      referralCode: makeReferralCode(),

      photoDataUrl: null,
      lastResult: null,
      unlockedDetail: false,

      setUser: (u) => set({ user: u }),
      clearUser: () => set({ user: null, unlockedDetail: false, virtualSavings: 0, bestScore: 0 }),
      setUnlocked: (v) => set({ unlockedDetail: v }),
      addCredits: (n) => set((s) => ({ credits: s.credits + n })),
      useCredit: () => {
        if (get().credits > 0) {
          set((s) => ({ credits: s.credits - 1 }));
          return true;
        }
        return false;
      },
      addSavings: (won) => set((s) => ({ virtualSavings: s.virtualSavings + won })),
      openFortuneToday: () => set({ fortuneDate: today() }),
      hasOpenedFortuneToday: () => get().fortuneDate === today(),

      setPhoto: (dataUrl) => set({ photoDataUrl: dataUrl }),
      setResult: (r) =>
        set((s) => ({
          lastResult: r,
          unlockedDetail: false,
          bestScore: Math.max(s.bestScore, r.totalScore),
        })),
      unlockDetail: () => set({ unlockedDetail: true }),
      resetAnalysis: () => set({ photoDataUrl: null, lastResult: null, unlockedDetail: false }),
    }),
    {
      name: 'richface-store',
      storage: createJSONStorage(() => localStorage),
      // 얼굴 원본/결과 좌표는 저장하지 않음
      partialize: (s) => ({
        user: s.user,
        credits: s.credits,
        virtualSavings: s.virtualSavings,
        bestScore: s.bestScore,
        fortuneDate: s.fortuneDate,
        referralCode: s.referralCode,
      }),
    },
  ),
);
