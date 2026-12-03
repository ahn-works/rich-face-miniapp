import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  appName: 'richface',
  brand: {
    displayName: '포춘페이스 랩스',
    primaryColor: '#3182F6',
    icon: 'https://static.toss.im/icons/png/4x/icon-toss-logo.png',
  },
  // 외부 CDN(모델/wasm)·카메라를 쓰면 심사 시 여기에 권한을 선언해야 할 수 있습니다.
  // 운영에서는 모델/wasm을 public/models 로 번들링(아래 README 참고)하는 것을 권장합니다.
  permissions: [],
  web: {
    port: 5173,
    commands: {
      dev: 'vite',
      build: 'vite build',
    },
  },
});
