import { describe, expect, it } from 'vitest';
import fixture from './fixtures/cvd-reference-vectors.json';
import { CVD_TYPES, isCvdType, simulateRgb8 } from '../src/color/cvd.ts';
import { simulateImage } from '../src/color/image.ts';

describe('image-level CPU against the independent per-pixel reference', () => {
  it.each(fixture.vectors)('$check $type $strength $name', (vector) => {
    if (!isCvdType(vector.type)) throw new Error('Unknown fixture type');
    const input = new Uint8ClampedArray([...vector.input, 117]);
    const before = input.slice();
    const output = simulateImage(input, 1, 1, vector.type, vector.strength);
    const reference = simulateRgb8([input[0], input[1], input[2]], vector.type, vector.strength);
    for (let channel = 0; channel < 3; channel++) {
      expect(Math.abs(output[channel] - reference[channel])).toBeLessThanOrEqual(1);
      expect(Math.abs(output[channel] - vector.expected[channel])).toBeLessThanOrEqual(1);
    }
    if (vector.strength === 0) expect(output).toEqual(input);
    expect(output[3]).toBe(117);
    expect(input).toEqual(before);
    expect(output).not.toBe(input);
  });
  it('handles whole RGBA images, all lookup entries and varying alpha', () => {
    const input = new Uint8ClampedArray(256 * 4);
    for (let i = 0; i < 256; i++) input.set([i, (i * 73) % 256, 255 - i, i], i * 4);
    for (const type of CVD_TYPES) for (const strength of [0, 0.05, 0.53, 0.95, 1]) {
      const actual = simulateImage(input, 16, 16, type, strength);
      for (let i = 0; i < input.length; i += 4) {
        const reference = simulateRgb8([input[i], input[i + 1], input[i + 2]], type, strength);
        for (let channel = 0; channel < 3; channel++) expect(Math.abs(actual[i + channel] - reference[channel])).toBeLessThanOrEqual(1);
        expect(actual[i + 3]).toBe(input[i + 3]);
      }
    }
  });
  it('rejects invalid image shape, type and settings even for zero strength', () => {
    const input = new Uint8ClampedArray([10, 20, 30, 0]);
    for (const [width, height] of [[0, 1], [1, 0], [1.5, 1], [2, 1], [NaN, 1], [Infinity, 1]]) {
      expect(() => simulateImage(input, width, height, 'deutan', 0)).toThrow(RangeError);
    }
    expect(() => simulateImage(new Uint8Array(4) as unknown as Uint8ClampedArray, 1, 1, 'deutan', 0)).toThrow(RangeError);
    expect(() => simulateImage(input, 1, 1, 'other' as 'deutan', 0)).toThrow(RangeError);
    for (const strength of [NaN, Infinity, -0.1, 1.1]) expect(() => simulateImage(input, 1, 1, 'deutan', strength)).toThrow(RangeError);
  });
});
