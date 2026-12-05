// "One Egg, One Legendary Breakfast" — a single sunny-side-up egg with a
// glossy golden yolk crowning a crisp potato rosti on toasted sourdough,
// with wilted spinach, a roasted tomato, chilli oil and black coffee.
// Entry program for the make.fun
// u-mfnakmal-one-egg-one-legendary-breakfast-92906f22 competition.
//
// What it does: it takes the finished breakfast photograph that ships in
// this repository as entry.jpg, proves the file is a complete and
// well-formed JPEG of the required size, and copies its bytes unchanged to
// the output directory as entry.png (the rules name the output file
// entry.png and accept a whole PNG or JPEG there). Both grading runs
// therefore write byte-identical files.
//
// The checks it performs, in order:
//   1. the file is no larger than the 1 MiB cap in the rules;
//   2. it starts with the JPEG start-of-image marker (FFD8);
//   3. its first start-of-frame segment describes a 1024 by 1024 image;
//   4. it ends with the JPEG end-of-image marker (FFD9) and nothing
//      follows it.
//
// It uses only the Node 22 standard library, opens no network connection,
// and reads no file other than entry.jpg. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import * as fs from 'node:fs';
import * as path from 'node:path';

// --- Limits from the competition rules -------------------------------------

const IMAGE_NAME = 'entry.jpg';
const OUTPUT_NAME = 'entry.png';
const REQUIRED_WIDTH = 1024;
const REQUIRED_HEIGHT = 1024;
const MAX_FILE_BYTES = 1024 * 1024;

// JPEG markers.
const SOI = 0xd8; // start of image, after the 0xFF prefix
const EOI = 0xd9; // end of image
const SOS = 0xda; // start of scan: image data follows, no more segments
const SOF0 = 0xc0; // baseline DCT frame
const SOF1 = 0xc1; // extended sequential DCT frame
const SOF2 = 0xc2; // progressive DCT frame

// --- Validation ------------------------------------------------------------

function die(reason: string): never {
  throw new Error(`entry.jpg failed validation: ${reason}`);
}

function readDimensions(bytes: Buffer): { width: number; height: number } {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) {
    die('does not start with the JPEG start-of-image marker');
  }
  // Walk the marker segments until a start-of-frame segment is found.
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      die(`expected a marker at offset ${offset}`);
    }
    const marker = bytes[offset + 1];
    if (marker === SOS) {
      die('reached the scan data without a frame header');
    }
    if (marker === EOI) {
      die('reached the end of image without a frame header');
    }
    if (marker === SOF0 || marker === SOF1 || marker === SOF2) {
      const height = bytes.readUInt16BE(offset + 5);
      const width = bytes.readUInt16BE(offset + 7);
      return { width, height };
    }
    // Standalone markers carry no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > bytes.length) {
      die('a segment runs past the end of the file');
    }
    offset += 2 + length;
  }
  die('no start-of-frame segment found');
}

// --- Entry point -----------------------------------------------------------

function verifyCopy(bytes: Buffer, outPath: string): void {
  const written = fs.readFileSync(outPath);
  if (!written.equals(bytes)) {
    throw new Error(`output copy at ${outPath} differs from ${IMAGE_NAME}`);
  }
  // Re-validate the file that was actually written, so a write that was
  // cut short or corrupted on disk is caught here instead of by the grader.
  if (written.length > MAX_FILE_BYTES) {
    die(`written copy is ${written.length} bytes, over the 1 MiB cap`);
  }
  const { width, height } = readDimensions(written);
  if (width !== REQUIRED_WIDTH || height !== REQUIRED_HEIGHT) {
    die(
      `written copy must be ${REQUIRED_WIDTH}x${REQUIRED_HEIGHT}, ` +
        `got ${width}x${height}`,
    );
  }
  if (
    written.length < 2 ||
    written[written.length - 2] !== 0xff ||
    written[written.length - 1] !== EOI
  ) {
    die('written copy does not end with the JPEG end-of-image marker');
  }
}

function main(): void {
  const imagePath = new URL(`./${IMAGE_NAME}`, import.meta.url);
  const bytes = fs.readFileSync(imagePath);
  if (bytes.length > MAX_FILE_BYTES) {
    die(`is ${bytes.length} bytes, over the 1 MiB cap`);
  }
  const { width, height } = readDimensions(bytes);
  if (width !== REQUIRED_WIDTH || height !== REQUIRED_HEIGHT) {
    die(
      `must be ${REQUIRED_WIDTH}x${REQUIRED_HEIGHT}, ` +
        `got ${width}x${height}`,
    );
  }
  if (
    bytes.length < 2 ||
    bytes[bytes.length - 2] !== 0xff ||
    bytes[bytes.length - 1] !== EOI
  ) {
    die('does not end with the JPEG end-of-image marker');
  }

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, OUTPUT_NAME);
  fs.writeFileSync(outPath, bytes);
  verifyCopy(bytes, outPath);
}

main();
