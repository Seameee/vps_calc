import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

function getBackgroundConfig(value = '') {
  const url = value.trim();
  if (!url) return { url: '', origin: '' };

  const parsed = URL.canParse(url) ? new URL(url) : null;
  // CSP host-sources accept DNS names and IPv4 addresses, not arbitrary URL characters.
  if (parsed && (parsed.protocol === 'https:' || parsed.protocol === 'http:')
      && !parsed.username && !parsed.password && /^[a-z0-9.-]+$/i.test(parsed.hostname)) {
    return { url: parsed.href, origin: parsed.origin };
  }

  throw new Error('VITE_BG_API_URL 必须是有效的 HTTP(S) 图片 URL，不可包含账号或密码。');
}

export default defineConfig(({ mode }) => {
  const root = __dirname;
  const { url, origin } = getBackgroundConfig(loadEnv(mode, root, 'VITE_BG_API_URL').VITE_BG_API_URL);

  return {
    plugins: [
      react(),
      {
        name: 'background-image-source',
        transformIndexHtml(html) {
          return origin ? html.replace("img-src 'self'", `img-src 'self' ${origin}`) : html;
        },
      },
    ],
    define: { 'import.meta.env.VITE_BG_API_URL': JSON.stringify(url) },
    resolve: {
      alias: {
        '@': path.resolve(root, './src'),
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('html2canvas')) return 'html2canvas';
            if (id.includes('node_modules')) return 'vendor';
          },
        },
      },
    },
  };
});
