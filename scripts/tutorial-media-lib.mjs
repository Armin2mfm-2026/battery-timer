import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const STAGING_DIR = path.join(ROOT, 'assets', 'media_staging');
export const MANIFEST_PATH = path.join(STAGING_DIR, 'media-manifest.json');
export const PUBLIC_TUTORIAL_DIR = path.join(ROOT, 'public', 'tutorial');
export const PUBLIC_MANIFEST_PATH = path.join(PUBLIC_TUTORIAL_DIR, 'manifest.json');
export const GENERATED_MAP_PATH = path.join(ROOT, 'src', 'generated', 'tutorialMedia.json');

export const TUTORIAL_VERSION = '1.0.0';
export const MANIFEST_SCHEMA_VERSION = 1;
export const ALLOWED_STATUSES = ['pending', 'approved', 'rejected'];
export const STATUS_DIRECTORY = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
};
export const ALLOWED_FORMATS = ['png', 'webp', 'avif', 'apng', 'gif', 'jpg', 'jpeg'];

export const sha256File = (filePath) => {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
};

export const readManifest = () => {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`Media approval manifest is missing: ${MANIFEST_PATH}`);
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (error) {
    throw new Error(`Media approval manifest is not valid JSON: ${error.message}`);
  }
  return manifest;
};

export const writeManifest = (manifest) => {
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
};

const isSafeRelativePath = (value) => {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.includes('..') || path.isAbsolute(value) || /^[a-zA-Z]:/.test(value)) return false;
  return value.split(/[\\/]/).every((part) => part.length > 0 && part !== '.');
};

export const validateManifest = (manifest) => {
  const errors = [];
  if (!manifest || typeof manifest !== 'object') {
    return ['Manifest root must be an object.'];
  }
  if (manifest.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${MANIFEST_SCHEMA_VERSION}.`);
  }
  if (typeof manifest.tutorialVersion !== 'string' || manifest.tutorialVersion.length === 0) {
    errors.push('tutorialVersion must be a non-empty string.');
  }
  if (!Array.isArray(manifest.assets)) {
    errors.push('assets must be an array.');
    return errors;
  }

  const seenIds = new Set();
  for (const [index, asset] of manifest.assets.entries()) {
    const prefix = `assets[${index}]`;
    if (!asset || typeof asset !== 'object') {
      errors.push(`${prefix} must be an object.`);
      continue;
    }
    if (typeof asset.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(asset.id)) {
      errors.push(`${prefix}.id must be lowercase kebab-case.`);
    } else if (seenIds.has(asset.id)) {
      errors.push(`${prefix}.id is duplicated: ${asset.id}.`);
    } else {
      seenIds.add(asset.id);
    }
    if (!Number.isInteger(asset.step) || asset.step < 1) {
      errors.push(`${prefix}.step must be a positive integer.`);
    }
    if (asset.phase !== null && asset.phase !== undefined) {
      if (!Number.isInteger(asset.phase) || asset.phase < 1) {
        errors.push(`${prefix}.phase must be null or a positive integer.`);
      }
    }
    if (!['image', 'animated', 'motion'].includes(asset.type)) {
      errors.push(`${prefix}.type must be image, animated, or motion.`);
    }
    if (!ALLOWED_FORMATS.includes(asset.format)) {
      errors.push(`${prefix}.format must be one of: ${ALLOWED_FORMATS.join(', ')}.`);
    }
    if (!ALLOWED_STATUSES.includes(asset.status)) {
      errors.push(`${prefix}.status must be one of: ${ALLOWED_STATUSES.join(', ')}.`);
    }
    if (!isSafeRelativePath(asset.path)) {
      errors.push(`${prefix}.path must be a safe relative path inside assets/media_staging.`);
    }
    if (!isSafeRelativePath(asset.preview)) {
      errors.push(`${prefix}.preview must be a safe relative path inside assets/media_staging.`);
    }
    if (!Number.isInteger(asset.width) || asset.width <= 0) {
      errors.push(`${prefix}.width must be a positive integer.`);
    }
    if (!Number.isInteger(asset.height) || asset.height <= 0) {
      errors.push(`${prefix}.height must be a positive integer.`);
    }
    if (!Number.isInteger(asset.bytes) || asset.bytes <= 0) {
      errors.push(`${prefix}.bytes must be a positive integer.`);
    }
    if (typeof asset.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(asset.sha256)) {
      errors.push(`${prefix}.sha256 must be a lowercase 64-character hex digest.`);
    }
    if (typeof asset.altKey !== 'string' || asset.altKey.length === 0) {
      errors.push(`${prefix}.altKey must be a non-empty localization key.`);
    }
    if (typeof asset.captionsKey !== 'string' || asset.captionsKey.length === 0) {
      errors.push(`${prefix}.captionsKey must be a non-empty localization key.`);
    }
    if (asset.status === 'approved') {
      if (typeof asset.approved_by !== 'string' || asset.approved_by.trim().length === 0) {
        errors.push(`${prefix}.approved_by is required when status is approved.`);
      }
      if (typeof asset.approved_at !== 'string' || Number.isNaN(Date.parse(asset.approved_at))) {
        errors.push(`${prefix}.approved_at must be a valid ISO-8601 date when status is approved.`);
      }
      if (!['image', 'animated', 'motion'].includes(asset.type)) {
        errors.push(`${prefix}.type is invalid for approved asset.`);
      }
    }
    if (asset.status === 'pending') {
      if (asset.approved_by !== null && asset.approved_by !== undefined) {
        errors.push(`${prefix}.approved_by must be null while pending.`);
      }
      if (asset.approved_at !== null && asset.approved_at !== undefined) {
        errors.push(`${prefix}.approved_at must be null while pending.`);
      }
    }
    if (typeof asset.path === 'string' && typeof asset.status === 'string') {
      const expectedDir = STATUS_DIRECTORY[asset.status];
      const normalized = asset.path.replace(/\\/g, '/');
      if (expectedDir && !normalized.startsWith(`${expectedDir}/`)) {
        errors.push(`${prefix}.path must live under assets/media_staging/${expectedDir}/ for status ${asset.status}.`);
      }
    }
  }
  return errors;
};

const listFilesRecursive = (dir) => {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
};

/**
 * Copies verified approved assets into public/tutorial, removes any unapproved
 * tutorial files, and regenerates src/generated/tutorialMedia.json + the public
 * approved manifest consumed by the Service Worker.
 */
export const syncTutorialPublicFiles = (manifest) => {
  const errors = validateManifest(manifest);
  if (errors.length > 0) {
    throw new Error(`Cannot sync tutorial media: manifest validation failed:\n- ${errors.join('\n- ')}`);
  }

  fs.mkdirSync(PUBLIC_TUTORIAL_DIR, { recursive: true });
  const approved = manifest.assets.filter((asset) => asset.status === 'approved');

  // Verify and copy approved assets.
  for (const asset of approved) {
    const sourcePath = path.join(STAGING_DIR, asset.path);
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Approved asset file is missing: ${sourcePath}`);
    }
    const actualHash = sha256File(sourcePath);
    if (actualHash !== asset.sha256) {
      throw new Error(
        `Approved asset hash mismatch for ${asset.id}: manifest ${asset.sha256}, actual ${actualHash}.`
      );
    }
    const destName = `${asset.id}.${asset.format}`;
    const destPath = path.join(PUBLIC_TUTORIAL_DIR, destName);
    fs.copyFileSync(sourcePath, destPath);
  }

  // Remove any files in public/tutorial that are not approved (keep manifest.json).
  const allowedPublicFiles = new Set(['manifest.json', ...approved.map((asset) => `${asset.id}.${asset.format}`)]);
  for (const file of listFilesRecursive(PUBLIC_TUTORIAL_DIR)) {
    const rel = path.relative(PUBLIC_TUTORIAL_DIR, file).replace(/\\/g, '/');
    if (!allowedPublicFiles.has(rel)) {
      fs.rmSync(file, { force: true });
    }
  }

  const tutorialVersion = manifest.tutorialVersion || TUTORIAL_VERSION;
  const generated = {
    tutorialVersion,
    generatedAt: new Date().toISOString(),
    assets: {},
  };
  const publicAssets = [];
  for (const asset of approved) {
    const url = `tutorial/${asset.id}.${asset.format}`;
    generated.assets[asset.id] = {
      url,
      width: asset.width,
      height: asset.height,
      format: asset.format,
      sha256: asset.sha256,
      step: asset.step,
      phase: asset.phase ?? null,
      altKey: asset.altKey,
      captionsKey: asset.captionsKey,
    };
    publicAssets.push({
      id: asset.id,
      url,
      format: asset.format,
      width: asset.width,
      height: asset.height,
      sha256: asset.sha256,
      step: asset.step,
      phase: asset.phase ?? null,
      status: 'approved',
    });
  }

  fs.mkdirSync(path.dirname(GENERATED_MAP_PATH), { recursive: true });
  fs.writeFileSync(GENERATED_MAP_PATH, `${JSON.stringify(generated, null, 2)}\n`, 'utf8');

  const publicManifest = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    tutorialVersion,
    generatedAt: generated.generatedAt,
    assets: publicAssets,
  };
  fs.writeFileSync(PUBLIC_MANIFEST_PATH, `${JSON.stringify(publicManifest, null, 2)}\n`, 'utf8');
};

/**
 * Validates manifest integrity, staging files, approved public artifacts, and
 * the generated source map. In release mode, any pending/rejected staged asset
 * blocks the release until it is explicitly approved or removed.
 */
export const verifyTutorialMedia = ({ release = false } = {}) => {
  const errors = [];
  const warnings = [];

  let manifest;
  try {
    manifest = readManifest();
  } catch (error) {
    return { errors: [error.message], warnings, summary: null };
  }

  errors.push(...validateManifest(manifest));

  const stagingFiles = new Set();
  for (const asset of manifest.assets) {
    if (!isSafeRelativePath(asset.path)) continue;
    const normalized = asset.path.replace(/\\/g, '/');
    const fullPath = path.join(STAGING_DIR, normalized);
    if (!fs.existsSync(fullPath)) {
      errors.push(`Asset ${asset.id} is missing staged file: assets/media_staging/${normalized}`);
      continue;
    }
    stagingFiles.add(normalized);
    const actualHash = sha256File(fullPath);
    if (actualHash !== asset.sha256) {
      errors.push(
        `Asset ${asset.id} sha256 mismatch: manifest ${asset.sha256}, actual ${actualHash}.`
      );
    }
    const actualBytes = fs.statSync(fullPath).size;
    if (actualBytes !== asset.bytes) {
      errors.push(`Asset ${asset.id} byte size mismatch: manifest ${asset.bytes}, actual ${actualBytes}.`);
    }
  }

  if (release) {
    const pending = manifest.assets.filter((asset) => asset.status === 'pending');
    if (pending.length > 0) {
      errors.push(
        `Release gate blocked: ${pending.length} tutorial asset(s) have not completed Human-in-the-Loop review: ` +
          pending.map((asset) => `${asset.id} (pending)`).join(', ')
      );
    }
    const rejected = manifest.assets.filter((asset) => asset.status === 'rejected');
    if (rejected.length > 0) {
      warnings.push(
        `${rejected.length} rejected tutorial asset(s) excluded from release; built-in CSS fallback will be used: ` +
          rejected.map((asset) => asset.id).join(', ')
      );
    }
  }

  // Public tutorial directory checks.
  const publicFiles = listFilesRecursive(PUBLIC_TUTORIAL_DIR).map((file) =>
    path.relative(PUBLIC_TUTORIAL_DIR, file).replace(/\\/g, '/')
  );
  const approvedAssets = manifest.assets.filter((asset) => asset.status === 'approved');
  const expectedPublicFiles = new Set(approvedAssets.map((asset) => `${asset.id}.${asset.format}`));
  for (const file of publicFiles) {
    if (file === 'manifest.json') continue;
    if (!expectedPublicFiles.has(file)) {
      errors.push(
        `Unapproved or stale tutorial artifact is present in public/tutorial: ${file}. ` +
          `Only approved assets may be shipped.`
      );
    }
  }
  for (const asset of approvedAssets) {
    const expectedName = `${asset.id}.${asset.format}`;
    const publicPath = path.join(PUBLIC_TUTORIAL_DIR, expectedName);
    if (!fs.existsSync(publicPath)) {
      errors.push(`Approved asset ${asset.id} is missing from public/tutorial/${expectedName}.`);
    } else {
      const publicHash = sha256File(publicPath);
      if (publicHash !== asset.sha256) {
        errors.push(
          `Post-approval substitution detected for ${asset.id}: approved sha256 ${asset.sha256}, public file ${publicHash}.`
        );
      }
    }
  }

  // Non-approved assets must not be present in public/tutorial.
  for (const asset of manifest.assets) {
    if (asset.status === 'approved') continue;
    const forbiddenName = `${asset.id}.${asset.format}`;
    if (publicFiles.includes(forbiddenName)) {
      errors.push(`Unapproved asset ${asset.id} (${asset.status}) was found in public/tutorial/${forbiddenName}.`);
    }
  }

  // Generated source map must reference only approved assets with matching hashes.
  if (!fs.existsSync(GENERATED_MAP_PATH)) {
    errors.push('src/generated/tutorialMedia.json is missing. Run npm run media:sync.');
  } else {
    let generated;
    try {
      generated = JSON.parse(fs.readFileSync(GENERATED_MAP_PATH, 'utf8'));
    } catch (error) {
      generated = null;
      errors.push(`src/generated/tutorialMedia.json is not valid JSON: ${error.message}`);
    }
    if (generated) {
      if (generated.tutorialVersion !== manifest.tutorialVersion) {
        errors.push('Generated tutorial media map version does not match the approval manifest.');
      }
      const mapAssets = generated.assets && typeof generated.assets === 'object' ? generated.assets : {};
      for (const [id, entry] of Object.entries(mapAssets)) {
        const asset = manifest.assets.find((candidate) => candidate.id === id);
        if (!asset) {
          errors.push(`App media map references unknown asset id: ${id}.`);
          continue;
        }
        if (asset.status !== 'approved') {
          errors.push(
            `App media map references unapproved asset ${id} (${asset.status}). Approval is required before bundling.`
          );
        }
        if (!entry || entry.sha256 !== asset.sha256) {
          errors.push(`App media map hash mismatch for ${id}.`);
        }
        if (!entry || entry.url !== `tutorial/${asset.id}.${asset.format}`) {
          errors.push(`App media map URL mismatch for ${id}.`);
        }
      }
      for (const asset of approvedAssets) {
        if (!mapAssets[asset.id]) {
          warnings.push(`Approved asset ${asset.id} is not referenced by the app media map (run npm run media:sync).`);
        }
      }
    }
  }

  // Public manifest consumed by the Service Worker must list only approved assets.
  if (fs.existsSync(PUBLIC_MANIFEST_PATH)) {
    try {
      const publicManifest = JSON.parse(fs.readFileSync(PUBLIC_MANIFEST_PATH, 'utf8'));
      const listed = Array.isArray(publicManifest.assets) ? publicManifest.assets : [];
      for (const entry of listed) {
        const asset = manifest.assets.find((candidate) => candidate.id === entry.id);
        if (!asset || asset.status !== 'approved') {
          errors.push(`Service Worker tutorial manifest lists unapproved asset: ${entry.id}.`);
        } else if (entry.sha256 !== asset.sha256) {
          errors.push(`Service Worker tutorial manifest hash mismatch for ${entry.id}.`);
        }
      }
    } catch (error) {
      errors.push(`public/tutorial/manifest.json is not valid JSON: ${error.message}`);
    }
  } else {
    errors.push('public/tutorial/manifest.json is missing. Run npm run media:sync.');
  }

  return {
    errors,
    warnings,
    summary: {
      total: manifest.assets.length,
      pending: manifest.assets.filter((asset) => asset.status === 'pending').length,
      approved: approvedAssets.length,
      rejected: manifest.assets.filter((asset) => asset.status === 'rejected').length,
    },
  };
};
