import { defineConfig, type Plugin } from 'vite';

// Junta tudo em um único index.html, que abre com dois cliques, sem servidor.
const singleFile = (): Plugin => ({
  name: 'single-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const html = bundle['index.html'];
    if (!html || html.type !== 'asset') return;
    let page = String(html.source);
    for (const [file, item] of Object.entries(bundle)) {
      if (item.type === 'chunk') {
        const code = item.code.replace(/<\/script/gi, '<\\/script');
        page = page.replace(new RegExp(`<script[^>]*${file}[^>]*></script>`), '')
          .replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
        delete bundle[file];
      } else if (file.endsWith('.css')) {
        page = page.replace(new RegExp(`<link[^>]*${file}[^>]*>`), () => `<style>${String(item.source)}</style>`);
        delete bundle[file];
      }
    }
    html.source = page;
  },
});

export default defineConfig({
  base: './',
  plugins: [singleFile()],
  build: { target: 'es2022', modulePreload: false, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 2000 },
});
