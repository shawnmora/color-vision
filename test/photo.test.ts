import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodePhoto, imageSize, MAX_PHOTO_PIXELS, PhotoDecodeError } from '../src/photo/decode.ts';

afterEach(() => vi.unstubAllGlobals());

describe('photo sizing', () => {
  it.each([[4032, 3024, 16384], [3024, 4032, 16384], [8000, 6000, 1024],
    [30000, 50, 4096], [50, 30000, 4096], [320, 240, 4096], [1_000_000_000, 1, 1_000_000_000]])(
    'bounds %i × %i with limit %i', (width, height, maximum) => {
      const size = imageSize(width, height, maximum);
      expect(size.width * size.height).toBeLessThanOrEqual(MAX_PHOTO_PIXELS);
      expect(size.width).toBeLessThanOrEqual(Math.min(width, maximum));
      expect(size.height).toBeLessThanOrEqual(Math.min(height, maximum));
      expect(size.width).toBeGreaterThan(0); expect(size.height).toBeGreaterThan(0);
      expect(Math.abs(size.width * height - size.height * width)).toBeLessThanOrEqual(width + height);
    },
  );
  it('does not upscale and rejects invalid dimensions', () => {
    expect(imageSize(12, 8, 1024)).toEqual({ width: 12, height: 8 });
    for (const args of [[0, 1, 10], [1, 0, 10], [1, 1, 0], [1.5, 2, 10], [Infinity, 1, 10]]) {
      expect(() => imageSize(args[0], args[1], args[2])).toThrow(RangeError);
    }
  });
});

describe('photo decode ownership and cancellation', () => {
  function setup() {
    const bitmap = { width: 3024, height: 4032, close: vi.fn() };
    const pixels = new Uint8ClampedArray(4);
    const context = { drawImage: vi.fn(), getImageData: vi.fn(() => ({ data: pixels })),
      imageSmoothingEnabled: false, imageSmoothingQuality: 'low' };
    const canvas = { width: 0, height: 0, getContext: vi.fn(() => context) };
    const decode = vi.fn(async () => bitmap);
    vi.stubGlobal('createImageBitmap', decode);
    vi.stubGlobal('document', { createElement: vi.fn(() => canvas) });
    return { bitmap, pixels, context, canvas, decode };
  }
  it('asks the browser to honor orientation before scaling and releases its bitmap', async () => {
    const s = setup(); const file = new Blob(['fixture'], { type: 'image/jpeg' });
    const result = await decodePhoto(file, 1024);
    expect(s.decode).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
    expect(result?.height).toBe(1024); expect(result?.width).toBe(768);
    expect(s.context.drawImage).toHaveBeenCalledWith(s.bitmap, 0, 0, 768, 1024);
    expect(s.bitmap.close).toHaveBeenCalledOnce();
    expect(s.canvas.width).toBe(1); expect(s.canvas.height).toBe(1);
  });
  it('closes a bitmap that arrives after navigation without drawing it', async () => {
    const s = setup();
    expect(await decodePhoto(new Blob(), 1024, () => true)).toBeUndefined();
    expect(s.bitmap.close).toHaveBeenCalledOnce();
    expect(s.context.drawImage).not.toHaveBeenCalled();
  });
  it('returns a clear error for a decoder rejection', async () => {
    const s = setup(); s.decode.mockRejectedValue(new Error('Unsupported codec'));
    await expect(decodePhoto(new Blob(), 1024)).rejects.toBeInstanceOf(PhotoDecodeError);
  });
  it('closes the bitmap if sizing/drawing fails', async () => {
    const s = setup(); s.context.drawImage.mockImplementation(() => { throw new Error('Canvas failed'); });
    await expect(decodePhoto(new Blob(), 1024)).rejects.toBeInstanceOf(PhotoDecodeError);
    expect(s.bitmap.close).toHaveBeenCalledOnce();
    expect(s.canvas.width).toBe(1);
  });
});
