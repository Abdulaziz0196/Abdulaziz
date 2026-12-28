// client/ + shared/ -> bitta mustaqil dist/index.html
import { build } from 'esbuild';
import fs from 'node:fs';
const out = await build({ entryPoints: ['client/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, loader: { '.bin': 'binary', '.webp': 'dataurl' }, legalComments: 'none', charset: 'utf8' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('client/index.html', 'utf8').replace('/*CSS*/', () => fs.readFileSync('client/style.css', 'utf8')).replace('/*JS*/', () => `/* Manba: echobound/client. three.js: MIT, (c) three.js authors */${js}`);
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', html);
// GitHub Pages nusxasi (yolg'iz rejim)
const pages = '../docs/echobound'; fs.mkdirSync(pages, { recursive: true });
fs.writeFileSync(`${pages}/index.html`, html); for (const f of ['icon.svg', 'manifest.webmanifest']) fs.copyFileSync(`client/${f}`, `${pages}/${f}`);
console.log('dist/index.html', (html.length / 1024).toFixed(0), 'KB');
