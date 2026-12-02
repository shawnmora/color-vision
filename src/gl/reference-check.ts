import fixture from '../../test/fixtures/cvd-reference-vectors.json' with { type: 'json' };
import { isCvdType, simulateRgb8 } from '../color/cvd.ts';
import type { ColorRenderer } from './renderer.ts';

export interface ComparisonResult {
  cases: number;
  maxDifference: number;
  zeroMismatches: number;
  orientation: boolean;
  split: boolean;
  passed: boolean;
}

export const samples = fixture.vectors.slice(0, 48)
  .filter((vector) => vector.type === 'deutan')
  .map((vector) => vector.input);

export function samplePixels(): Uint8Array {
  return new Uint8Array(samples.flatMap((rgb) => [...rgb, 255]));
}

/** Actual GPU readback, not a visual estimate. Never changes the fixtures. */
export async function checkReference(
  renderer: ColorRenderer,
  cancelled: () => boolean,
): Promise<ComparisonResult | undefined> {
  const cornerPixels = new Uint8Array([
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 255, 255,
  ]);
  renderer.uploadPixels(cornerPixels, 2, 2);
  renderer.resize(2, 2);
  renderer.render({ type: 'deutan', strength: 0 });
  const corners = renderer.readPixels();
  const orientation = cornerPixels.every((value, i) => value === corners[i]);

  const result: ComparisonResult = {
    cases: 0, maxDifference: 0, zeroMismatches: 0, orientation, split: true, passed: false,
  };
  const groups = new Map<string, typeof fixture.vectors>();
  for (const vector of fixture.vectors) {
    const key = vector.type + ':' + vector.strength;
    const group = groups.get(key) ?? [];
    group.push(vector);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    if (cancelled()) return;
    const { type, strength } = group[0];
    if (!isCvdType(type)) throw new Error('Invalid reference type.');
    renderer.uploadPixels(new Uint8Array(group.flatMap((vector) => [...vector.input, 255])), group.length, 1);
    renderer.resize(group.length, 1);
    renderer.render({ type, strength });
    // Read before yielding: preserveDrawingBuffer=false is intentional.
    const gpu = renderer.readPixels();
    for (let i = 0; i < group.length; i++) {
      const input = group[i].input;
      const cpu = simulateRgb8([input[0], input[1], input[2]], type, strength);
      for (let channel = 0; channel < 3; channel++) {
        const difference = Math.abs(cpu[channel] - gpu[i * 4 + channel]);
        result.maxDifference = Math.max(result.maxDifference, difference);
        if (strength === 0 && difference !== 0) result.zeroMismatches++;
      }
      if (gpu[i * 4 + 3] !== 255) throw new Error('Unexpected readback alpha.');
      result.cases++;
    }
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }

  if (cancelled()) return;
  renderer.uploadPixels(samplePixels(), samples.length, 1);
  renderer.resize(samples.length, 1);
  renderer.render({ type: 'deutan', strength: 1, split: 0.5 });
  const splitPixels = renderer.readPixels();
  for (let i = 0; i < samples.length; i++) {
    const input = samples[i];
    const expected = i < samples.length / 2
      ? input : simulateRgb8([input[0], input[1], input[2]], 'deutan', 1);
    for (let channel = 0; channel < 3; channel++) {
      if (Math.abs(expected[channel] - splitPixels[i * 4 + channel]) > 1) result.split = false;
    }
  }
  result.passed = result.cases === 384 && result.maxDifference <= 1 &&
    result.zeroMismatches === 0 && result.orientation && result.split;
  return result;
}
