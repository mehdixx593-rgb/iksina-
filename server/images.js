const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('./config');
const { HttpError } = require('./errors');

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const fileFor = (key, width) => path.join(config.uploadDir, `${key}-${width}.webp`);

/**
 * Validates an uploaded photo by reading its real contents (not its name or
 * the type the browser claims), then creates resized, compressed WebP copies.
 * Returns { key, width, height, widths } to store in the database.
 */
async function processImage(buffer) {
  const options = { limitInputPixels: config.limits.maxInputPixels };

  let meta;
  try {
    meta = await sharp(buffer, options).metadata();
  } catch {
    throw new HttpError(400, 'This file is not a valid image.');
  }
  if (!ALLOWED_FORMATS.has(meta.format)) throw new HttpError(400, 'Only JPG, PNG or WebP photos are allowed.');

  const rotated = meta.orientation >= 5; // phone photos can be stored sideways
  const srcWidth = rotated ? meta.height : meta.width;
  const srcHeight = rotated ? meta.width : meta.height;
  if (!srcWidth || !srcHeight || Math.min(srcWidth, srcHeight) < config.limits.minImageSide) {
    throw new HttpError(400, `Photo is too small. Use at least ${config.limits.minImageSide}×${config.limits.minImageSide} pixels.`);
  }

  // Only make sizes that are not bigger than the original photo.
  let widths = config.imageWidths.filter((w) => w <= srcWidth);
  if (!widths.length) widths = [srcWidth];

  const key = crypto.randomUUID(); // random name: the uploader's file name is never used
  const created = [];
  let last;
  try {
    await fs.mkdir(config.uploadDir, { recursive: true });
    const base = sharp(buffer, options).rotate(); // fix orientation; metadata (GPS etc.) is dropped
    for (const w of widths) {
      last = await base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 4 }).toFile(fileFor(key, w));
      created.push(w);
    }
  } catch (err) {
    await removeImageFiles(key, created);
    console.error('Image processing failed:', err.message);
    throw new HttpError(400, 'Could not process this photo. Try a different one.');
  }
  return { key, width: last.width, height: last.height, widths };
}

async function removeImageFiles(key, widths) {
  await Promise.all(widths.map((w) => fs.unlink(fileFor(key, w)).catch(() => {})));
}

module.exports = { processImage, removeImageFiles };
