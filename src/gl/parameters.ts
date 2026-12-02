import constants from '../../data/cvd-constants.json' with { type: 'json' };
import { isCvdType, type CvdType } from '../color/cvd.ts';

export interface RenderSettings {
  type: CvdType;
  strength: number;
  /** Fraction of the image width showing the original, from the left. */
  split?: number;
}

/** WebGL uniformMatrix3fv requires column-major packing, with transpose=false. */
export function columnMajor(matrix: readonly (readonly number[])[]): Float32Array {
  return new Float32Array([
    matrix[0][0], matrix[1][0], matrix[2][0],
    matrix[0][1], matrix[1][1], matrix[2][1],
    matrix[0][2], matrix[1][2], matrix[2][2],
  ]);
}

export function prepareSettings(settings: RenderSettings) {
  const { type, strength, split = 0 } = settings;
  if (!isCvdType(type) || !Number.isFinite(strength) || strength < 0 || strength > 1) {
    throw new RangeError('Invalid simulation type or strength.');
  }
  if (!Number.isFinite(split) || split < 0 || split > 1) {
    throw new RangeError('Split must be a finite fraction from 0 to 1.');
  }

  const table = type === 'tritan' ? constants.protan : constants[type];
  const scaled = strength * 10;
  const lo = Math.floor(scaled);
  const hi = Math.min(lo + 1, 10);
  const fraction = scaled - lo;
  const matrix = table[lo].map((row, i) =>
    row.map((value, j) => (1 - fraction) * value + fraction * table[hi][i][j]),
  );
  return { tritan: type === 'tritan', strength, split, matrix: columnMajor(matrix) };
}

export const tritanUniforms = {
  rgbToLms: columnMajor(constants.tritan.lmsFromLinearRgb),
  lmsToRgb: columnMajor(constants.tritan.linearRgbFromLms),
  plane1: new Float32Array(constants.tritan.projectionOnPlane1),
  plane2: new Float32Array(constants.tritan.projectionOnPlane2),
  normal: new Float32Array(constants.tritan.separationPlaneNormal),
};
