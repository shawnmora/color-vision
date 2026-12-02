import constants from '../../data/cvd-constants.json' with { type: 'json' };
import { linearToSrgb8, srgb8ToLinear, type Rgb } from './srgb.ts';

export const CVD_TYPES = ['protan', 'deutan', 'tritan'] as const;
export type CvdType = (typeof CVD_TYPES)[number];

export function isCvdType(value: unknown): value is CvdType {
  return CVD_TYPES.some((type) => type === value);
}

function validateSettings(type: CvdType, strength: number): void {
  if (!isCvdType(type)) {
    throw new RangeError('CVD type must be protan, deutan or tritan.');
  }
  if (!Number.isFinite(strength) || strength < 0 || strength > 1) {
    throw new RangeError('Simulation strength must be a finite number from 0 to 1.');
  }
}

function validateRgb(rgb: Rgb, maximum: number, integer: boolean): void {
  if (
    !Array.isArray(rgb) ||
    rgb.length !== 3 ||
    ![rgb[0], rgb[1], rgb[2]].every((channel) =>
      Number.isFinite(channel) &&
      channel >= 0 &&
      channel <= maximum &&
      (!integer || Number.isInteger(channel)),
    )
  ) {
    throw new RangeError(
      integer
        ? 'sRGB input must contain three integer channels from 0 to 255.'
        : 'Linear RGB input must contain three finite channels from 0 to 1.',
    );
  }
}

function dot(row: readonly number[], rgb: Rgb): number {
  return row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2];
}

function multiply(matrix: readonly (readonly number[])[], rgb: Rgb): Rgb {
  return [dot(matrix[0], rgb), dot(matrix[1], rgb), dot(matrix[2], rgb)];
}

function machado(rgb: Rgb, type: 'protan' | 'deutan', strength: number): Rgb {
  // Published matrices are row-major and spaced at strengths 0.0, 0.1 ... 1.0.
  // Interpolate matrix outputs in linear light, before clipping or encoding.
  const scaled = strength * 10;
  const lo = Math.floor(scaled);
  const hi = Math.min(lo + 1, 10);
  const fraction = scaled - lo;
  const low = multiply(constants[type][lo], rgb);
  const high = multiply(constants[type][hi], rgb);
  return [
    (1 - fraction) * low[0] + fraction * high[0],
    (1 - fraction) * low[1] + fraction * high[1],
    (1 - fraction) * low[2] + fraction * high[2],
  ];
}

function tritan(rgb: Rgb, strength: number): Rgb {
  const parameters = constants.tritan;
  const lms = multiply(parameters.lmsFromLinearRgb, rgb);
  const projection = dot(parameters.separationPlaneNormal, lms) >= 0
    ? parameters.projectionOnPlane1
    : parameters.projectionOnPlane2;
  const projected: [number, number, number] = [lms[0], lms[1], lms[2]];
  projected[parameters.lmsElementToProject] = dot(projection, lms);
  const full = multiply(parameters.linearRgbFromLms, projected);

  // The partial-tritan blend is a model approximation, not a clinical measure.
  return [
    strength * full[0] + (1 - strength) * rgb[0],
    strength * full[1] + (1 - strength) * rgb[1],
    strength * full[2] + (1 - strength) * rgb[2],
  ];
}

function transform(rgb: Rgb, type: CvdType, strength: number): Rgb {
  if (strength === 0) return [rgb[0], rgb[1], rgb[2]];
  return type === 'tritan'
    ? tritan(rgb, strength)
    : machado(rgb, type, strength);
}

/**
 * CPU reference in linear light. Input channels and strength are 0..1.
 * Output is deliberately unclipped; clamp only when encoding for display.
 * No input or imported constant is mutated.
 */
export function simulateLinearRgb(rgb: Rgb, type: CvdType, strength: number): Rgb {
  validateSettings(type, strength);
  validateRgb(rgb, 1, false);
  return transform(rgb, type, strength);
}

/**
 * Simulate one 8-bit sRGB color, returning three integer channels (0..255).
 * Strength is a model setting from 0 to 1. Zero is an exact identity.
 */
export function simulateRgb8(rgb: Rgb, type: CvdType, strength: number): Rgb {
  validateSettings(type, strength);
  validateRgb(rgb, 255, true);
  if (strength === 0) return [rgb[0], rgb[1], rgb[2]];
  return linearToSrgb8(transform(srgb8ToLinear(rgb), type, strength));
}
