import { describe, expect, it } from 'vitest';
import fixture from './fixtures/cvd-reference-vectors.json';
import {
  CVD_TYPES, isCvdType, simulateLinearRgb, simulateRgb8,
} from '../src/color/cvd.ts';
import {
  linearToSrgb, linearToSrgb8, srgb8ToLinear, srgbToLinear, type Rgb,
} from '../src/color/srgb.ts';

describe('T1: committed reference vectors', () => {
  it('keeps all 384 cases, including grid, off-grid and exact zero cases', () => {
    expect(fixture.tolerance).toBe(1);
    expect(fixture.vectors).toHaveLength(384);
    expect(fixture.vectors.filter((vector) => vector.check === 'grid')).toHaveLength(144);
    expect(fixture.vectors.filter((vector) => vector.check === 'off-grid')).toHaveLength(192);
    expect(fixture.vectors.filter((vector) => vector.check === 'zero')).toHaveLength(48);
  });

  it.each(fixture.vectors)('$check $type, strength $strength, $name', (vector) => {
    if (!isCvdType(vector.type)) throw new Error('Unknown fixture CVD type');
    expect(vector.input).toHaveLength(3);
    const input: Rgb = [vector.input[0], vector.input[1], vector.input[2]];
    const output = simulateRgb8(input, vector.type, vector.strength);

    if (vector.check === 'zero') {
      expect(output).toEqual(vector.input);
      expect(output).toEqual(vector.expected);
    } else {
      for (let channel = 0; channel < 3; channel++) {
        expect(Math.abs(output[channel] - vector.expected[channel]))
          .toBeLessThanOrEqual(fixture.tolerance);
      }
    }
    for (const channel of output) {
      expect(Number.isInteger(channel)).toBe(true);
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
  });
});

describe('sRGB transfer functions', () => {
  it('uses the exact piecewise decode cutoff', () => {
    expect(srgbToLinear(0.04045)).toBeCloseTo(0.0031308049535603713, 14);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.21404114048223255, 14);
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBe(1);
  });

  it('uses the exact encode cutoff and clamps before encoding', () => {
    expect(linearToSrgb(0.0031308)).toBeCloseTo(0.040449936, 14);
    expect(linearToSrgb(0.5)).toBeCloseTo(0.7353569830524495, 14);
    expect(linearToSrgb(-0.2)).toBe(0);
    expect(linearToSrgb(1.2)).toBeCloseTo(1, 14);
    expect(linearToSrgb8([-0.2, 0.5, 1.2])).toEqual([0, 188, 255]);
  });

  it('round-trips every 8-bit channel value', () => {
    for (let value = 0; value <= 255; value++) {
      const color: Rgb = [value, value, value];
      expect(linearToSrgb8(srgb8ToLinear(color))).toEqual(color);
    }
  });
});

describe('linear-light simulation invariants', () => {
  for (const type of ['protan', 'deutan'] as const) {
    it.each([
      { strength: 0.05, lo: 0, hi: 0.1, fraction: 0.5 },
      { strength: 0.53, lo: 0.5, hi: 0.6, fraction: 0.3 },
      { strength: 0.55, lo: 0.5, hi: 0.6, fraction: 0.5 },
      { strength: 0.95, lo: 0.9, hi: 1, fraction: 0.5 },
    ])(`${type} interpolates off-grid strength $strength before clipping`, ({ strength, lo, hi, fraction }) => {
      const color: Rgb = [0.05, 0.3, 1];
      const low = simulateLinearRgb(color, type, lo);
      const high = simulateLinearRgb(color, type, hi);
      const actual = simulateLinearRgb(color, type, strength);
      for (let channel = 0; channel < 3; channel++) {
        expect(actual[channel]).toBeCloseTo(
          (1 - fraction) * low[channel] + fraction * high[channel], 12,
        );
      }
    });
  }

  it('blends partial tritan between the original and full linear-light result', () => {
    const color: Rgb = [0.1, 0.4, 0.9];
    const full = simulateLinearRgb(color, 'tritan', 1);
    const partial = simulateLinearRgb(color, 'tritan', 0.53);
    for (let channel = 0; channel < 3; channel++) {
      expect(partial[channel]).toBeCloseTo(0.53 * full[channel] + 0.47 * color[channel], 12);
    }
  });

  it('preserves out-of-gamut linear values until display encoding', () => {
    const blue: Rgb = [0, 0, 1];
    expect(simulateLinearRgb(blue, 'protan', 1)[0]).toBeLessThan(0);
    expect(simulateRgb8([0, 0, 255], 'protan', 1)[0]).toBe(0);
  });

  it.each(CVD_TYPES)('%s does not mutate a frozen input', (type) => {
    const color: Rgb = Object.freeze([220, 20, 60] as const);
    simulateRgb8(color, type, 0.53);
    expect(color).toEqual([220, 20, 60]);
    expect(simulateRgb8(color, type, 0)).toEqual(color);
  });
});

describe('simulation input contract', () => {
  it.each([-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY])('rejects invalid strength %s', (strength) => {
    expect(() => simulateRgb8([0, 0, 0], 'deutan', strength)).toThrow(RangeError);
    expect(() => simulateLinearRgb([0, 0, 0], 'deutan', strength)).toThrow(RangeError);
  });

  const invalidSrgb: Rgb[] = [
    [-1, 0, 0], [256, 0, 0], [1.5, 0, 0], [Number.NaN, 0, 0], [0, Number.POSITIVE_INFINITY, 0],
  ];
  it.each(invalidSrgb.map((color) => ({ color })))('rejects invalid 8-bit RGB $color', ({ color }) => {
    expect(() => simulateRgb8(color, 'deutan', 1)).toThrow(RangeError);
  });

  const invalidLinear: Rgb[] = [[-0.1, 0, 0], [0, 1.1, 0], [0, 0, Number.NaN]];
  it.each(invalidLinear.map((color) => ({ color })))(
    'rejects invalid normalized linear RGB $color', ({ color }) => {
      expect(() => simulateLinearRgb(color, 'deutan', 1)).toThrow(RangeError);
    },
  );

  it('rejects missing channels at the JavaScript boundary', () => {
    // @ts-expect-error Deliberately test a tuple with missing channels.
    expect(() => simulateRgb8([0, 0], 'deutan', 1)).toThrow(RangeError);
    const sparse = new Array<number>(3);
    // @ts-expect-error JavaScript can supply a sparse array instead of an RGB tuple.
    expect(() => simulateRgb8(sparse, 'deutan', 0)).toThrow(RangeError);
  });

  it('rejects unsupported types at the JavaScript boundary', () => {
    expect(isCvdType('deutan')).toBe(true);
    expect(isCvdType('unknown')).toBe(false);
    // @ts-expect-error Deliberately test callers without TypeScript validation.
    expect(() => simulateRgb8([0, 0, 0], 'unknown', 1)).toThrow(RangeError);
  });
});
