import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ROOT,
  MANIFEST_PATH,
  PUBLIC_TUTORIAL_DIR,
  GENERATED_MAP_PATH,
  readManifest,
  validateManifest,
  verifyTutorialMedia,
  sha256File,
} from '../scripts/tutorial-media-lib.mjs';

const clone = (value) => JSON.parse(JSON.stringify(value));

test('manifest schema validates and covers all tutorial steps/phases', () => {
  const manifest = readManifest();
  assert.deepEqual(validateManifest(manifest), []);
  const stepOne = manifest.assets.filter((asset) => asset.step === 1);
  const stepTwo = manifest.assets.filter((asset) => asset.step === 2);
  assert.ok(stepOne.length >= 1, 'step 1 asset must be staged');
  assert.deepEqual(
    [...new Set(stepTwo.map((asset) => asset.phase))].sort(),
    [1, 2, 3],
    'step 2 must map phases 1, 2, and 3'
  );
  for (const asset of manifest.assets) {
    assert.ok(asset.sha256.length === 64);
    assert.ok(asset.bytes > 0);
    assert.ok(asset.width > 0 && asset.height > 0);
  }
});

test('manifest validation rejects out-of-bounds step/phase values', () => {
  const manifest = readManifest();
  const badStep = clone(manifest);
  badStep.assets[0].step = 0;
  assert.ok(validateManifest(badStep).some((error) => error.includes('step must be a positive integer')));

  const badPhase = clone(manifest);
  badPhase.assets[0].phase = 0;
  assert.ok(validateManifest(badPhase).some((error) => error.includes('phase must be null or a positive integer')));
});

test('manifest validation enforces approval provenance fields', () => {
  const manifest = readManifest();
  const approved = clone(manifest);
  const entry = approved.assets[0];
  entry.status = 'approved';
  entry.path = `approved/${path.basename(entry.path)}`;
  entry.preview = entry.path;
  entry.approved_by = null;
  entry.approved_at = null;
  const errors = validateManifest(approved);
  assert.ok(errors.some((error) => error.includes('approved_by is required')));
  assert.ok(errors.some((error) => error.includes('approved_at must be a valid ISO-8601')));

  const validApproved = clone(approved);
  validApproved.assets[0].approved_by = 'Reviewer';
  validApproved.assets[0].approved_at = new Date().toISOString();
  assert.deepEqual(validateManifest(validApproved), []);
});

test('manifest validation rejects duplicate ids and unsafe paths', () => {
  const manifest = readManifest();
  const dup = clone(manifest);
  dup.assets[1].id = dup.assets[0].id;
  assert.ok(validateManifest(dup).some((error) => error.includes('duplicated')));

  const traversal = clone(manifest);
  traversal.assets[0].path = '../package.json';
  traversal.assets[0].preview = '../package.json';
  assert.ok(validateManifest(traversal).some((error) => error.includes('safe relative path')));
});

test('staging files match manifest sha256 and byte size', () => {
  const manifest = readManifest();
  for (const asset of manifest.assets) {
    const filePath = path.join(ROOT, 'assets', 'media_staging', asset.path);
    assert.ok(fs.existsSync(filePath), `${asset.id} staged file exists`);
    assert.equal(sha256File(filePath), asset.sha256);
    assert.equal(fs.statSync(filePath).size, asset.bytes);
  }
});

test('sha256 helper detects post-approval hash mismatch', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-media-'));
  const file = path.join(dir, 'candidate.png');
  fs.writeFileSync(file, Buffer.from('approved-bytes'));
  const expected = crypto.createHash('sha256').update('approved-bytes').digest('hex');
  assert.equal(sha256File(file), expected);
  fs.writeFileSync(file, Buffer.from('substituted-bytes'));
  assert.notEqual(sha256File(file), expected);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('verification gate passes normal mode and only ships approved assets', () => {
  const manifest = readManifest();
  const result = verifyTutorialMedia({ release: false });
  assert.deepEqual(result.errors, []);

  const generated = JSON.parse(fs.readFileSync(GENERATED_MAP_PATH, 'utf8'));
  const publicManifest = JSON.parse(
    fs.readFileSync(path.join(PUBLIC_TUTORIAL_DIR, 'manifest.json'), 'utf8')
  );
  for (const id of Object.keys(generated.assets || {})) {
    const asset = manifest.assets.find((candidate) => candidate.id === id);
    assert.ok(asset, `generated map asset ${id} exists in manifest`);
    assert.equal(asset.status, 'approved', `generated map asset ${id} must be approved`);
  }
  for (const entry of publicManifest.assets || []) {
    assert.equal(entry.status, 'approved');
    const asset = manifest.assets.find((candidate) => candidate.id === entry.id);
    assert.equal(asset?.status, 'approved');
  }
  const publicFiles = fs
    .readdirSync(PUBLIC_TUTORIAL_DIR)
    .filter((name) => name !== 'manifest.json');
  for (const file of publicFiles) {
    const asset = manifest.assets.find((candidate) => `${candidate.id}.${candidate.format}` === file);
    assert.equal(asset?.status, 'approved', `public/tutorial/${file} must be approved`);
  }
});

test('release gate blocks while any staged asset is still pending review', () => {
  const manifest = readManifest();
  const hasPending = manifest.assets.some((asset) => asset.status === 'pending');
  const result = verifyTutorialMedia({ release: true });
  if (hasPending) {
    assert.ok(
      result.errors.some((error) => error.includes('Release gate blocked')),
      'release mode must fail while any asset lacks a Human-in-the-Loop decision'
    );
  } else {
    assert.deepEqual(result.errors, []);
  }
});

test('build gate fails if the app media map references a pending or rejected asset', () => {
  const manifest = readManifest();
  const unapproved = manifest.assets.find((asset) => asset.status !== 'approved');
  if (!unapproved) return; // Nothing unapproved remains once every asset is signed off.
  const original = fs.readFileSync(GENERATED_MAP_PATH, 'utf8');
  try {
    const tampered = JSON.parse(original);
    tampered.assets[unapproved.id] = {
      url: `tutorial/${unapproved.id}.${unapproved.format}`,
      width: unapproved.width,
      height: unapproved.height,
      format: unapproved.format,
      sha256: unapproved.sha256,
      step: unapproved.step,
      phase: unapproved.phase,
      altKey: unapproved.altKey,
      captionsKey: unapproved.captionsKey,
    };
    fs.writeFileSync(GENERATED_MAP_PATH, `${JSON.stringify(tampered, null, 2)}\n`, 'utf8');
    const result = verifyTutorialMedia({ release: false });
    assert.ok(
      result.errors.some((error) => error.includes(`references unapproved asset ${unapproved.id}`)),
      'build gate must fail closed on an unapproved app media reference'
    );
  } finally {
    fs.writeFileSync(GENERATED_MAP_PATH, original, 'utf8');
  }
});

test('build gate fails if an unapproved media file is placed in public/tutorial', () => {
  const manifest = readManifest();
  const unapproved = manifest.assets.find((asset) => asset.status !== 'approved');
  if (!unapproved) return;
  fs.mkdirSync(PUBLIC_TUTORIAL_DIR, { recursive: true });
  const roguePath = path.join(PUBLIC_TUTORIAL_DIR, `${unapproved.id}.${unapproved.format}`);
  fs.writeFileSync(roguePath, Buffer.from('not-approved'));
  try {
    const result = verifyTutorialMedia({ release: false });
    assert.ok(
      result.errors.some((error) => error.includes('Unapproved or stale tutorial artifact')),
      'build gate must reject unapproved files in public/tutorial'
    );
  } finally {
    fs.rmSync(roguePath, { force: true });
  }
});

test('all 10 locale bundles contain the complete tutorial copy with placeholders intact', () => {
  const locales = ['en', 'ar', 'de', 'es', 'fa', 'fr', 'it', 'ja', 'pt', 'zh'];
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'locales', 'en', 'common.json'), 'utf8'));
  const enTutorialKeys = Object.keys(en).filter((key) => key.startsWith('tutorial'));
  assert.equal(enTutorialKeys.length, 25);

  for (const locale of locales) {
    const bundlePath = path.join(ROOT, 'public', 'locales', locale, 'common.json');
    const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
    for (const key of enTutorialKeys) {
      assert.equal(typeof bundle[key], 'string', `${locale}.${key} must be a string`);
      assert.ok(bundle[key].length > 0, `${locale}.${key} must be non-empty`);
      assert.ok(!bundle[key].includes('?'), `${locale}.${key} must not contain encoding corruption`);
    }
    assert.ok(bundle.tutorialStepOf.includes('{current}'));
    assert.ok(bundle.tutorialStepOf.includes('{total}'));
  }
});
