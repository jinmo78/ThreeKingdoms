import { createHash } from 'node:crypto';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * 배포본에만 콘텐츠 보안 정책(CSP)을 넣는다. GitHub Pages는 응답 헤더를 바꿀 수 없어 meta 태그로 둔다.
 * 새 외부 주소를 쓰게 되면 여기에도 추가해야 배포본에서 막히지 않는다.
 */
function csp(authDomain: string | undefined): Plugin {
  return {
    name: 'oath-banner-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
          .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
        const policy = [
          "default-src 'self'",
          // apis.google.com: 구글 로그인 팝업이 쓰는 스크립트
          `script-src 'self' ${inline.join(' ')} https://apis.google.com`,
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com",
          "img-src 'self' data:",
          // data: Howler가 소리를 풀 때 쓰는 빈 음원
          "media-src 'self' data:",
          "connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://apis.google.com",
          `frame-src ${authDomain ? `https://${authDomain}` : "'none'"}`,
          "worker-src 'self'",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; ');
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
      },
    },
  };
}

// GitHub Pages는 https://<user>.github.io/ThreeKingdoms/ 경로로 서비스되므로 빌드 시 base 경로 지정
export default defineConfig(({ command, mode }) => ({
  base: command === 'build' ? '/ThreeKingdoms/' : '/',
  plugins: [
    react(),
    tailwindcss(),
    csp(loadEnv(mode, process.cwd(), 'VITE_').VITE_FIREBASE_AUTH_DOMAIN),
    VitePWA({
      registerType: 'autoUpdate',
      // GitHub Pages는 .webmanifest를 JSON이 아닌 타입으로 주는 경우가 있어 설치 기준이 깨진다.
      manifestFilename: 'manifest.json',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'og.png', 'audio/bgm_lobby.mp3', 'audio/bgm_battle.mp3'],
      manifest: {
        name: '삼국지: 무장편성록',
        short_name: '무장편성록',
        description: '삼국지: 무장편성록 (武將編成錄)',
        lang: 'ko',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'any',
        background_color: '#140e0c',
        theme_color: '#f3eadb',
        categories: ['games', 'entertainment'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 장수 초상·타이틀 아트 포함. Firebase/폰트는 런타임 캐시.
        // BGM mp3(~5MB) precache. 기본 2MiB보다 크게.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,svg,png,webp,woff2,mp3}'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // 게임만 고쳐 배포했을 때 라이브러리는 브라우저 캐시를 그대로 쓰게 나눈다
        manualChunks: {
          react: ['react', 'react-dom', 'zustand'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore/lite'],
        },
      },
    },
  },
}));
