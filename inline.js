const fs = require('fs');
const path = require('path');

const distDir = path.join(__dirname, 'dist/IMEItoQR/browser'); // <-- adjust
const indexPath = path.join(distDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// Inline <script src="...">
html = html.replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g, (m, src) => {
  if (/^https?:\/\//.test(src)) return m;
  const code = fs.readFileSync(path.join(distDir, src.split('?')[0]), 'utf8');
  return `<script>${code}</script>`;
});

// Inline <link rel="stylesheet" href="...">, and base64-embed anything the CSS references (fonts/images)
html = html.replace(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (m, href) => {
  if (/^https?:\/\//.test(href)) return m;
  let css = fs.readFileSync(path.join(distDir, href.split('?')[0]), 'utf8');
  css = css.replace(/url\(["']?([^"')]+)["']?\)/g, (m2, url) => {
    if (/^(data:|https?:)/.test(url)) return m2;
    const assetPath = path.join(distDir, url.split('?')[0]);
    if (!fs.existsSync(assetPath)) return m2;
    const ext = path.extname(assetPath).slice(1);
    const mime = { woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf',
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' }[ext]
      || 'application/octet-stream';
    return `url("data:${mime};base64,${fs.readFileSync(assetPath).toString('base64')}")`;
  });
  return `<style>${css}</style>`;
});

fs.writeFileSync(path.join(__dirname, 'dist/single.html'), html);
console.log('Wrote dist/single.html');