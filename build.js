// Bundles the client (three.js included) into one HTML page.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const at = p => fileURLToPath(new URL(p, import.meta.url));
export async function buildPage(offlineOnly) {
  const out = await esbuild.build({ entryPoints: [at('./client/main.js')], bundle: true, minify: !process.env.DEBUG, write: false, format: 'iife' });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const flag = offlineOnly ? 'window.OFFLINE_ONLY=true;' : '';
  return fs.readFileSync(at('./client/index.html'), 'utf8').replace('<!--SCRIPT-->', () => `<script>${flag}${js}</script>`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(at('./dist'), { recursive: true });
  fs.writeFileSync(at('./dist/practice.html'), await buildPage(true));
  console.log('wrote dist/practice.html');
}
