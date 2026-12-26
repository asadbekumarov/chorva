import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

/** Splits the heavy third-party libraries into cacheable chunks below Vite's size warning. */
function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) {
    return undefined;
  }
  if (id.includes('/@telegram-apps/')) {
    return 'telegram';
  }
  if (id.includes('/@tanstack/')) {
    return 'query';
  }
  if (id.includes('/react-hook-form/') || id.includes('/@hookform/') || id.includes('/zod/')) {
    return 'forms';
  }
  if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) {
    return 'react';
  }
  return 'vendor';
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget =
    process.env.VITE_API_PROXY_TARGET ?? env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000';

  return {
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          manualChunks,
        },
        onwarn(warning, warn) {
          // Zod 4 ships comments Rollup treats as invalid annotations; they are removed
          // harmlessly from third-party code and are not actionable in this workspace.
          if (
            warning.code === 'INVALID_ANNOTATION' &&
            warning.id?.replace(/\\/g, '/').includes('/node_modules/') === true
          ) {
            return;
          }
          warn(warning);
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
