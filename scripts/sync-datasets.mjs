import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Reproducibly copies the four canonical CSV datasets from ./datasets into
 * ./public/data without modifying a single byte. Never edits source files.
 */
const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const SOURCE_DIR = path.join(ROOT_DIR, 'datasets');
const TARGET_DIR = path.join(ROOT_DIR, 'public', 'data');

const DATASET_FILES = [
  'campus_electricity_2027.csv',
  'campus_transportation_2027.csv',
  'campus_waste_recycling_2027.csv',
  'campus_emission_factors_assumptions.csv',
];

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

fs.mkdirSync(TARGET_DIR, { recursive: true });

for (const fileName of DATASET_FILES) {
  const srcPath = path.join(SOURCE_DIR, fileName);
  const dstPath = path.join(TARGET_DIR, fileName);

  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing required source dataset: ${srcPath}`);
  }

  const srcBytes = fs.readFileSync(srcPath);
  const srcHash = sha256(srcBytes);

  if (fs.existsSync(dstPath)) {
    const dstHash = sha256(fs.readFileSync(dstPath));
    if (srcHash === dstHash) {
      continue;
    }
  }

  fs.writeFileSync(dstPath, srcBytes);
  const copiedHash = sha256(fs.readFileSync(dstPath));
  if (copiedHash !== srcHash) {
    throw new Error(`Checksum mismatch after copying ${fileName}`);
  }
}

console.log(`Synced ${DATASET_FILES.length} canonical datasets to public/data (byte-identical).`);
