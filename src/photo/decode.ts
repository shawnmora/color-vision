export interface StillImage {
  pixels: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
}
export const MAX_PHOTO_PIXELS = 2_000_000;
export const CPU_MAX_DIMENSION = 4096;
export class PhotoDecodeError extends Error {}

/** Bound both area and dimensions, never upscale, and round down to keep limits strict. */
export function imageSize(width: number, height: number, maximum: number) {
  if (![width, height, maximum].every((n) => Number.isSafeInteger(n) && n > 0)) {
    throw new RangeError('Invalid image dimensions or texture limit.');
  }
  const limit = Math.min(maximum, MAX_PHOTO_PIXELS);
  const scale = Math.min(1, Math.sqrt(MAX_PHOTO_PIXELS / width / height), limit / width, limit / height);
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

/** Blob decoding only: no URL, upload or retained original file. EXIF is applied before sizing. */
export async function decodePhoto(
  file: Blob, maximum: number, cancelled: () => boolean = () => false,
): Promise<StillImage | undefined> {
  let bitmap: ImageBitmap | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    if (cancelled()) return;
    const size = imageSize(bitmap.width, bitmap.height, maximum);
    canvas = document.createElement('canvas');
    canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new PhotoDecodeError('Image drawing is unavailable.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const pixels = context.getImageData(0, 0, size.width, size.height).data;
    if (cancelled()) return;
    return { ...size, pixels };
  } catch {
    if (!cancelled()) throw new PhotoDecodeError('This image could not be decoded.');
    return;
  } finally {
    bitmap?.close();
    if (canvas) { canvas.width = 1; canvas.height = 1; }
  }
}
