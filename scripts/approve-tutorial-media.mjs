#!/usr/bin/env node
/**
 * Human-in-the-Loop tutorial media approval CLI.
 *
 * Usage:
 *   node scripts/approve-tutorial-media.mjs --list
 *   node scripts/approve-tutorial-media.mjs --approve <id> --by "Reviewer Name"
 *   node scripts/approve-tutorial-media.mjs --reject <id> --by "Reviewer Name" [--reason "why"]
 *   node scripts/approve-tutorial-media.mjs --sync
 *   node scripts/approve-tutorial-media.mjs --verify [--release]
 *
 * Approving records approved_by + approved_at, moves the asset from pending/ to
 * approved/, copies it into public/tutorial/ with its manifest sha256, and
 * regenerates the app's approved-media map. Rejecting moves it to rejected/ and
 * removes any shipped copy.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  STAGING_DIR,
  MANIFEST_PATH,
  PUBLIC_TUTORIAL_DIR,
  readManifest,
  writeManifest,
  validateManifest,
  sha256File,
  syncTutorialPublicFiles,
  verifyTutorialMedia,
} from './tutorial-media-lib.mjs';

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const getOption = (name) => {
  const idx = args.indexOf(name);
  if (idx === -1) return null;
  const value = args[idx + 1];
  return value && !value.startsWith('--') ? value : null;
};

const fail = (message) => {
  console.error(`[tutorial-media] ERROR: ${message}`);
  process.exit(1);
};

const printList = () => {
  const manifest = readManifest();
  console.log(`Tutorial media manifest v${manifest.tutorialVersion} (schema ${manifest.schemaVersion})`);
  console.log(`Staging directory: ${path.relative(process.cwd(), STAGING_DIR)}`);
  console.log('');
  for (const asset of manifest.assets) {
    console.log(`${asset.id}`);
    console.log(`  status:   ${asset.status}`);
    console.log(`  step:     ${asset.step}${asset.phase ? ` / phase ${asset.phase}` : ''}`);
    console.log(`  file:     assets/media_staging/${asset.path}`);
    console.log(`  preview:  assets/media_staging/${asset.preview}`);
    console.log(`  format:   ${asset.format} ${asset.width}x${asset.height} (${asset.bytes} bytes)`);
    console.log(`  sha256:   ${asset.sha256}`);
    console.log(`  approved: ${asset.approved_by || '-'} ${asset.approved_at || ''}`.trim());
    if (asset.rejection_reason) console.log(`  rejected: ${asset.rejection_reason}`);
    console.log('');
  }
};

const moveAssetFile = (asset, targetDir) => {
  const sourceRel = asset.path.replace(/\\/g, '/');
  const sourceAbs = path.join(STAGING_DIR, sourceRel);
  if (!fs.existsSync(sourceAbs)) {
    fail(`Staged file is missing: assets/media_staging/${sourceRel}`);
  }
  const filename = path.basename(sourceRel);
  const targetRel = `${targetDir}/${filename}`;
  const targetAbs = path.join(STAGING_DIR, targetRel);
  fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
  if (path.resolve(sourceAbs) !== path.resolve(targetAbs)) {
    fs.rmSync(targetAbs, { force: true });
    fs.renameSync(sourceAbs, targetAbs);
  }
  asset.path = targetRel;
  asset.preview = targetRel;
};

const manifest = readManifest();
const validationErrors = validateManifest(manifest);
if (validationErrors.length > 0) {
  fail(`Manifest validation failed:\n- ${validationErrors.join('\n- ')}`);
}

if (hasFlag('--list') || args.length === 0) {
  printList();
  process.exit(0);
}

if (hasFlag('--verify')) {
  const result = verifyTutorialMedia({ release: hasFlag('--release') });
  if (result.errors.length > 0) {
    for (const error of result.errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log('[tutorial-media] Verification passed.');
  process.exit(0);
}

if (hasFlag('--sync')) {
  syncTutorialPublicFiles(manifest);
  console.log('[tutorial-media] Synced approved assets into public/tutorial and src/generated/tutorialMedia.json.');
  process.exit(0);
}

const approveId = getOption('--approve');
const rejectId = getOption('--reject');

if (!approveId && !rejectId) {
  fail('Specify --list, --approve <id>, --reject <id>, --sync, or --verify.');
}
if (approveId && rejectId) {
  fail('Specify only one of --approve or --reject.');
}

const id = approveId || rejectId;
const asset = manifest.assets.find((candidate) => candidate.id === id);
if (!asset) {
  fail(`Unknown asset id: ${id}. Run --list to see available assets.`);
}

const reviewer = getOption('--by');
if (!reviewer || reviewer.trim().length === 0) {
  fail('--by "Reviewer Name" is required so approval/rejection is attributable.');
}

const stagedPath = path.join(STAGING_DIR, asset.path.replace(/\\/g, '/'));
if (!fs.existsSync(stagedPath)) {
  fail(`Asset file is missing: assets/media_staging/${asset.path}`);
}
const actualHash = sha256File(stagedPath);
if (actualHash !== asset.sha256) {
  fail(
    `Hash mismatch for ${asset.id}: manifest ${asset.sha256}, actual ${actualHash}. Refusing to approve a modified asset.`
  );
}

if (approveId) {
  if (asset.status === 'approved') {
    console.log(`[tutorial-media] ${asset.id} is already approved by ${asset.approved_by} at ${asset.approved_at}.`);
    printList();
    process.exit(0);
  }
  moveAssetFile(asset, 'approved');
  asset.status = 'approved';
  asset.approved_by = reviewer.trim();
  asset.approved_at = new Date().toISOString();
  asset.rejection_reason = null;
  writeManifest(manifest);
  syncTutorialPublicFiles(manifest);
  console.log(
    `[tutorial-media] APPROVED ${asset.id} by ${asset.approved_by} at ${asset.approved_at}; sha256=${asset.sha256}`
  );
} else {
  moveAssetFile(asset, 'rejected');
  asset.status = 'rejected';
  asset.approved_by = null;
  asset.approved_at = null;
  asset.rejection_reason = getOption('--reason') || `Rejected by ${reviewer.trim()}`;
  writeManifest(manifest);
  syncTutorialPublicFiles(manifest);
  // Ensure no shipped copy remains (sync already removes stale files).
  const shipped = path.join(PUBLIC_TUTORIAL_DIR, `${asset.id}.${asset.format}`);
  fs.rmSync(shipped, { force: true });
  console.log(
    `[tutorial-media] REJECTED ${asset.id} by ${reviewer.trim()}; removed from public/tutorial and app media map.`
  );
}

const result = verifyTutorialMedia({ release: false });
if (result.errors.length > 0) {
  console.error('[tutorial-media] Post-action verification failed:');
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log('[tutorial-media] Manifest and public artifacts verified.');
