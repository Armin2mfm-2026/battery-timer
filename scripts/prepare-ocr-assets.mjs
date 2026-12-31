import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicOcr = path.join(root, 'public', 'ocr');
const source = (...parts) => path.join(root, 'node_modules', ...parts);
const target = (...parts) => path.join(publicOcr, ...parts);
const nativeBuild = process.argv.includes('--native');

const assets = [
  { from: ['tesseract.js', 'dist', 'worker.min.js'], to: ['worker.min.js'] },
  { from: ['tesseract.js', 'dist', 'worker.min.js.LICENSE.txt'], to: ['worker.min.js.LICENSE.txt'] },
  { from: ['tesseract.js', 'LICENSE.md'], to: ['licenses', 'tesseract.js-LICENSE.md'] },
  { from: ['tesseract.js-core', 'LICENSE'], to: ['licenses', 'tesseract.js-core-LICENSE'] },
  { from: ['tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'], to: ['core', 'tesseract-core-simd-lstm.wasm.js'] },
  { from: ['tesseract.js-core', 'tesseract-core-simd-lstm.wasm'], to: ['core', 'tesseract-core-simd-lstm.wasm'] },
  { from: ['tesseract.js-core', 'tesseract-core-lstm.wasm.js'], to: ['core', 'tesseract-core-lstm.wasm.js'] },
  { from: ['tesseract.js-core', 'tesseract-core-lstm.wasm'], to: ['core', 'tesseract-core-lstm.wasm'] },
  { from: ['@tesseract.js-data', 'eng', '4.0.0', 'eng.traineddata.gz'], to: null }
];

for (const { from, to } of assets) {
  const sourcePath = source(...from);
  if (!to) continue;
  const destinationPath = target(...to);
  mkdirSync(path.dirname(destinationPath), { recursive: true });
  copyFileSync(sourcePath, destinationPath);
}

const modelSource = source('@tesseract.js-data', 'eng', '4.0.0', 'eng.traineddata.gz');
const modelDirectory = target('lang-data', '4.0.0');
const compressedModel = path.join(modelDirectory, 'eng.traineddata.gz');
const uncompressedModel = path.join(modelDirectory, 'eng.traineddata');
mkdirSync(modelDirectory, { recursive: true });
rmSync(nativeBuild ? compressedModel : uncompressedModel, { force: true });
if (nativeBuild) {
  writeFileSync(uncompressedModel, gunzipSync(readFileSync(modelSource)));
} else {
  copyFileSync(modelSource, compressedModel);
}

console.log(`Prepared ${assets.length} local OCR runtime assets and ${nativeBuild ? 'uncompressed' : 'compressed'} English model in public/ocr.`);
