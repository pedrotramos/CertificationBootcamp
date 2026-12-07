import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function apiConnectSource(apiUrl?: string): string {
  if (!apiUrl) return 'https:';
  try {
    const url = new URL(apiUrl);
    if (url.username || url.password) return 'https:';
    if (url.protocol === 'https:') return url.origin;
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)) return url.origin;
  } catch {
    // An invalid or relative API URL keeps the safe HTTPS fallback.
  }
  return 'https:';
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const apiOrigin = apiConnectSource(env.VITE_API_URL);
  return {
    base: env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/',
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      {
        name: 'api-origin-csp',
        transformIndexHtml(html) {
          return html.replace("connect-src 'self' https:", `connect-src 'self' ${apiOrigin}`);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
