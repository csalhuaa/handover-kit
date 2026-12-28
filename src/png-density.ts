import fs from 'node:fs';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Pixel density stored in a PNG (`pHYs` chunk). Screenshots taken at 2x carry 192 dpi so the documents print
 * them at the size of the screen they show, not at the size of their pixels: more sharpness, same size.
 */
export const BASE_DPI = 96;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const METERS_PER_INCH = 0.0254;

/** How many image pixels make one screen pixel (1 when the PNG says nothing or is not a PNG). */
export function pngPixelRatio(buffer: Buffer): number {
  if (buffer.length < 16 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 1;
  let offset = 8;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    if (type === 'pHYs' && length >= 9) {
      const ppm = buffer.readUInt32BE(offset + 8);
      const unit = buffer[offset + 16];
      if (unit !== 1 || ppm === 0) return 1;
      const ratio = (ppm * METERS_PER_INCH) / BASE_DPI;
      return ratio > 1.05 ? ratio : 1;
    }
    if (type === 'IDAT' || type === 'IEND') return 1;
    offset += 12 + length;
  }
  return 1;
}

/** Rewrites the PNG `pHYs` chunk so it says the image has `ratio` pixels per screen pixel. */
export function withPixelRatio(buffer: Buffer, ratio: number): Buffer {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return buffer;
  const chunks: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;
  let inserted = false;
  const ppm = Math.round((BASE_DPI * ratio) / METERS_PER_INCH);
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data[8] = 1;
  const typeAndData = Buffer.concat([Buffer.from('pHYs', 'latin1'), data]);
  const chunk = Buffer.alloc(12 + 9);
  chunk.writeUInt32BE(9, 0);
  typeAndData.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(typeAndData), 17);
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (type === 'pHYs') {
      offset = end;
      continue;
    }
    if (!inserted && type === 'IDAT') {
      chunks.push(chunk);
      inserted = true;
    }
    chunks.push(buffer.subarray(offset, end));
    offset = end;
  }
  return Buffer.concat(chunks);
}

export function setFilePixelRatio(file: string, ratio: number): void {
  fs.writeFileSync(file, withPixelRatio(fs.readFileSync(file), ratio));
}
