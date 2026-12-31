import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const destination = path.join(root, 'Mobile app', 'pwa');

if (!existsSync(path.join(dist, 'index.html'))) {
  throw new Error('Build the root-base PWA before syncing Mobile app/pwa.');
}

mkdirSync(destination, { recursive: true });
const destinationAssets = path.join(destination, 'assets');
if (existsSync(destinationAssets)) {
  for (const name of readdirSync(destinationAssets)) {
    if (/^(?:index-|web-).+\.(?:js|css)$/.test(name)) {
      rmSync(path.join(destinationAssets, name), { force: true });
    }
  }
}

cpSync(dist, destination, { recursive: true, force: true });
console.log('Synced the root-base production PWA into Mobile app/pwa.');
