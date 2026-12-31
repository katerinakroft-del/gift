// node build.mjs
//   Открытка.html   — для просмотра с диска, сертификат внутри открыто (в git не попадает)
//   docs/index.html — для GitHub Pages: сертификат зашифрован, ключ живёт только в ссылке (#k=…)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { webcrypto as wc, randomBytes } from 'node:crypto';
const rd = f => readFileSync(new URL(f, import.meta.url)), b64 = b => Buffer.from(b).toString('base64');
const font = s => b64(rd(`./node_modules/@fontsource/forum/files/forum-${s}-400-normal.woff2`));
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'eof' })).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const css = rd('./src/style.css').toString().replace('__CYR__', font('cyrillic')).replace('__LAT__', font('latin'));
const page = cert => rd('./src/index.html').toString().replace('/*CSS*/', () => css).replace('/*CERT*/', () => JSON.stringify(cert)).replace('/*ASSETS*/', () => JSON.stringify(assets)).replace('/*JS*/', () => js);
const assets = { glb: b64(rd('./assets/archer.glb')), brush: 'data:image/webp;base64,' + b64(rd('./assets/brush.webp')) };
const img = rd('./private/cert.webp'), kf = new URL('./private/key.txt', import.meta.url);
if (!existsSync(kf)) writeFileSync(kf, randomBytes(16).toString('base64url'));
const key = await wc.subtle.importKey('raw', Buffer.from(readFileSync(kf, 'utf8').trim(), 'base64url'), 'AES-GCM', false, ['encrypt']), iv = randomBytes(12);
const data = await wc.subtle.encrypt({ name: 'AES-GCM', iv }, key, img);
mkdirSync('docs', { recursive: true }); writeFileSync('docs/.nojekyll', '');
const pub = page({ iv: b64(iv), data: b64(data) }), loc = page({ plain: 'data:image/webp;base64,' + b64(img) });
writeFileSync('docs/index.html', pub); writeFileSync('Открытка.html', loc);
console.log('js', js.length >> 10, 'КБ; docs/index.html', pub.length >> 10, 'КБ; Открытка.html', loc.length >> 10, 'КБ');
