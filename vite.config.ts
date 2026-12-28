import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/poker-tournament-app/' : '/',
  plugins: [
    react(),
    {
      name: 'fresh-entry',
      enforce: 'post',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const html = bundle['index.html'];
          if (html?.type === 'asset')
            this.emitFile({ type: 'asset', fileName: 'aktuell.html', source: html.source });
        },
      },
    },
  ],
});
