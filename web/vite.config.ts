import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The app shell is built into ../docs/app and build.py stamps one HTML page per route from it,
// so the daily Python pipeline never needs Node. See DESIGN.md §Front end.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), {
    name: 'local-lesson-data',
    apply: 'serve',
    configureServer(server) {
      // Feed the dev app the same static payloads as Pages, without serving production JS.
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (path === '/dictionary.json') {
          res.setHeader('content-type', 'application/json');
          res.end(readFileSync(new URL('../docs/dictionary.json', import.meta.url)));
          return;
        }
        next();
      });
    },
    transformIndexHtml(html, context) {
      const route = context.originalUrl?.split('?')[0] || '/';
      const file = route === '/' ? '/index.html' : route;
      if (!/^\/[a-z0-9-]+\.html$/.test(file)) return html;
      const path = new URL('../docs' + file, import.meta.url);
      if (!existsSync(path)) return html;
      const data = readFileSync(path, 'utf8').match(/<script id="dd-data"[^>]*>.*?<\/script>/s);
      return data ? html.replace('<!--dd:data-->', () => data[0]) : html;
    },
  }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: '../docs/app',
    emptyOutDir: true,
    assetsDir: 'assets',
    target: 'es2020',
    cssCodeSplit: false,
    chunkSizeWarningLimit: 700,
  },
  server: { port: 5173 },
});
