/** Three RGB channels. Units are documented at each API boundary. */
export type Rgb = readonly [number, number, number];

/** Decode a normalized, finite sRGB channel (0..1) to linear light. */
export function srgbToLinear(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

/** Clamp a finite linear-light channel to the display gamut, then encode sRGB. */
export function linearToSrgb(channel: number): number {
  const clamped = Math.min(1, Math.max(0, channel));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

/** Convert three 8-bit sRGB channels to normalized linear-light RGB. */
export function srgb8ToLinear(rgb: Rgb): Rgb {
  return [
    srgbToLinear(rgb[0] / 255),
    srgbToLinear(rgb[1] / 255),
    srgbToLinear(rgb[2] / 255),
  ];
}

/** Clamp linear RGB, encode sRGB, and round once to integer channels (0..255). */
export function linearToSrgb8(rgb: Rgb): Rgb {
  return [
    Math.round(255 * linearToSrgb(rgb[0])),
    Math.round(255 * linearToSrgb(rgb[1])),
    Math.round(255 * linearToSrgb(rgb[2])),
  ];
}
