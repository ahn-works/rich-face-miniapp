import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' — 앱인토스 WebView는 루트가 아닌 경로에서 서빙될 수 있어
// 상대 경로 번들이 안전합니다(기존 레포가 놓쳤던 부분).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
  },
});
