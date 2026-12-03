import constants from '../../data/cvd-constants.json' with { type: 'json' };
import { isCvdType, type CvdType } from './cvd.ts';
import { linearToSrgb, srgbToLinear } from './srgb.ts';

const decode = Float64Array.from({ length: 256 }, (_, value) => srgbToLinear(value / 255));
type Matrix = readonly (readonly number[])[];

function multiply(a: Matrix, b: Matrix): number[][] {
  return a.map((row) => b[0].map((_, column) =>
    row[0] * b[0][column] + row[1] * b[1][column] + row[2] * b[2][column]));
}

function matrices(type: CvdType, strength: number): number[][][] {
  if (type !== 'tritan') {
    const scaled = strength * 10, lo = Math.floor(scaled), hi = Math.min(lo + 1, 10);
    const t = scaled - lo;
    return [constants[type][lo].map((row, i) => row.map((value, j) =>
      (1 - t) * value + t * constants[type][hi][i][j]))];
  }
  const p = constants.tritan;
  return [p.projectionOnPlane1, p.projectionOnPlane2].map((projection) => {
    const lmsProjection = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    lmsProjection[p.lmsElementToProject] = [...projection];
    const full = multiply(p.linearRgbFromLms, multiply(lmsProjection, p.lmsFromLinearRgb));
    return full.map((row, i) => row.map((value, j) =>
      strength * value + (1 - strength) * (i === j ? 1 : 0)));
  });
}
const p = constants.tritan;
const separation = p.lmsFromLinearRgb[0].map((_, column) =>
  p.separationPlaneNormal[0] * p.lmsFromLinearRgb[0][column] +
  p.separationPlaneNormal[1] * p.lmsFromLinearRgb[1][column] +
  p.separationPlaneNormal[2] * p.lmsFromLinearRgb[2][column]);

/** Image-level CPU path: one validation and matrix preparation, no per-pixel arrays.
 * RGBA bytes are unassociated sRGB; alpha and the input are preserved. */
export function simulateImage(
  input: Uint8ClampedArray, width: number, height: number, type: CvdType, strength: number,
): Uint8ClampedArray<ArrayBuffer> {
  if (!(input instanceof Uint8ClampedArray) || !Number.isSafeInteger(width) ||
      !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      !Number.isSafeInteger(width * height * 4) || input.length !== width * height * 4) {
    throw new RangeError('Invalid RGBA image dimensions or data.');
  }
  if (!isCvdType(type) || !Number.isFinite(strength) || strength < 0 || strength > 1) {
    throw new RangeError('Invalid simulation type or strength.');
  }
  const output = new Uint8ClampedArray(input);
  if (strength === 0) return output;
  const prepared = matrices(type, strength);
  for (let i = 0; i < input.length; i += 4) {
    const r = decode[input[i]], g = decode[input[i + 1]], b = decode[input[i + 2]];
    const m = prepared.length === 2 && separation[0] * r + separation[1] * g + separation[2] * b < 0
      ? prepared[1] : prepared[0];
    output[i] = Math.round(255 * linearToSrgb(m[0][0] * r + m[0][1] * g + m[0][2] * b));
    output[i + 1] = Math.round(255 * linearToSrgb(m[1][0] * r + m[1][1] * g + m[1][2] * b));
    output[i + 2] = Math.round(255 * linearToSrgb(m[2][0] * r + m[2][1] * g + m[2][2] * b));
  }
  return output;
}
