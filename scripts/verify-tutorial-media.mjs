#!/usr/bin/env node
/**
 * Build-time / CI gate for the tutorial media Human-in-the-Loop approval workflow.
 *
 * - Default mode: fails if any asset referenced by the app lacks approval, if a
 *   staged/approved file was modified after hashing, or if unapproved files are
 *   present in public/tutorial.
 * - --release: additionally fails while any staged asset is still pending
 *   Human-in-the-Loop review, ensuring generated media cannot ship before an
 *   explicit approve/reject decision. Rejected assets are excluded (fallback).
 */
import { verifyTutorialMedia } from './tutorial-media-lib.mjs';

const release = process.argv.includes('--release');
const result = verifyTutorialMedia({ release });

if (result.summary) {
  const { total, pending, approved, rejected } = result.summary;
  console.log(
    `[tutorial-media-gate] assets=${total} approved=${approved} pending=${pending} rejected=${rejected}` +
      (release ? ' (release mode)' : '')
  );
}
for (const warning of result.warnings) {
  console.warn(`[tutorial-media-gate] WARN: ${warning}`);
}
if (result.errors.length > 0) {
  console.error('[tutorial-media-gate] BLOCKED:');
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log('[tutorial-media-gate] OK: no unapproved tutorial media is referenced or shipped.');
