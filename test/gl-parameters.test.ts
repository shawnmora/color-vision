import { describe, expect, it } from 'vitest';
import { simulateLinearRgb } from '../src/color/cvd.ts';
import { columnMajor, prepareSettings } from '../src/gl/parameters.ts';

describe('WebGL uniforms', () => {
  it('packs a nonsymmetric row-major matrix for uniformMatrix3fv', () => {
    expect([...columnMajor([[1, 2, 3], [4, 5, 6], [7, 8, 9]])])
      .toEqual([1, 4, 7, 2, 5, 8, 3, 6, 9]);
  });
  for (const type of ['protan', 'deutan'] as const) {
    it.each([0, 0.53, 0.55, 1])(`${type} Float32 uniforms match the CPU at strength %s`, (strength) => {
      const input = [0.05, 0.3, 1] as const;
      const { matrix } = prepareSettings({ type, strength });
      const cpu = simulateLinearRgb(input, type, strength);
      for (let row = 0; row < 3; row++) {
        const gpuOrder = matrix[row] * input[0] + matrix[row + 3] * input[1] + matrix[row + 6] * input[2];
        expect(gpuOrder).toBeCloseTo(cpu[row], 6);
      }
    });
  }
  it('marks tritan separately and keeps original-left split explicit', () => {
    const settings = prepareSettings({ type: 'tritan', strength: 0.53, split: 0.5 });
    expect(settings.tritan).toBe(true);
    expect(settings.strength).toBe(0.53);
    expect(settings.split).toBe(0.5);
  });
  it('rejects invalid strength and split values before uploading uniforms', () => {
    for (const value of [-0.1, 1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => prepareSettings({ type: 'deutan', strength: value })).toThrow(RangeError);
      expect(() => prepareSettings({ type: 'deutan', strength: 1, split: value })).toThrow(RangeError);
    }
  });
});
