import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../portable/.build/', import.meta.url));
const destination = resolve(process.argv[2] || 'portable/Wings-of-Steel.html');
const read = (name) => readFileSync(join(root, name), 'utf8');
function embed(file) {
  const type = {
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.mp3': 'audio/mpeg',
    '.bin': 'application/octet-stream',
  }[extname(file)];
  assert.ok(type, 'Unknown asset ' + file);
  return 'data:' + type + ';base64,' + readFileSync(join(root, file)).toString('base64');
}

let html = read('index.html');
const files = { 'sky.webp': embed('sky.webp'), 'light/halvard-r170.bin': embed('light/halvard-r170.bin') };
for (const [dir, type] of [
  ['audio', '.mp3'],
  ['folio', '.webp'],
]) {
  for (const file of readdirSync(join(root, dir))) {
    if (file.endsWith(type)) files[dir + '/' + file] = embed(dir + '/' + file);
  }
}
const code = html.match(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/);
assert.ok(code, 'A Vite production build is required');
const js = read(code[1]).replace(/<\/script/gi, '<\\/script');
html = html.replace(code[0], '');
html = html.replace(/<link [^>]*href="([^"]+\.css)"[^>]*>/g, (_, file) => {
  const css = read(file).replace(/url\(["']?([^)"']+)["']?\)/g, (original, path) => {
    if (path.startsWith('data:')) return original;
    if (path.endsWith('citadel.webp')) return 'var(--citadel-image)';
    return 'url("' + embed(join(dirname(file), path)) + '")';
  });
  return '<style>:root{--citadel-image:url("' + embed('citadel.webp') + '")}\n' + css + '</style>';
});
html = html.replace(/<link rel="preload"[^>]+>/g, '').replace(/<meta property="og:image"[^>]+>/g, '');
html = html.replaceAll('./crest.svg', embed('crest.svg'));
const notices = read('third-party-notices.txt').replaceAll('--', '- -');
html = html.replace(
  '</body>',
  () =>
    `<!--\n${notices}\n-->\n<script type="module">\nglobalThis.__HALVARD_FILES__=${JSON.stringify(files)};\n${js}\n</script>\n</body>`,
);
assert.equal((html.match(/<script type="module"/g) || []).length, 1);
assert.ok(!html.includes('src="./assets/') && !html.includes('href="./assets/'));
mkdirSync(dirname(destination), { recursive: true });
writeFileSync(destination, html);
console.log('Portable edition written to', destination, Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
