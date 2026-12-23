// Bundle src/scene3d.js (with Three.js + OrbitControls) into public/js/scene3d.js
// Zero external CDN dependencies; lazy-loaded only when entering 3D mode.
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = await build({
  entryPoints: [path.join(ROOT, 'src', 'scene3d.js')],
  outfile: path.join(ROOT, 'public', 'js', 'scene3d.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: '__Scene3DBundle',
  platform: 'browser',
  target: 'es2020',
  legalComments: 'none',
  metafile: true,
});
const out = Object.entries(res.metafile.outputs)[0];
console.log(`Built ${out[0]} (${(out[1].bytes / 1024).toFixed(1)} KB)`);
