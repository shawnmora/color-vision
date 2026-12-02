type FloatPrecision = 'highp' | 'mediump';

export const vertexShader = (precision: FloatPrecision) => `
precision ${precision} float;
attribute vec2 a_position;
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = a_uv;
}
`;

export const fragmentShader = (precision: FloatPrecision) => `
precision ${precision} float;
varying vec2 v_uv;
uniform sampler2D u_source;
uniform mat3 u_machado;
uniform mat3 u_rgbToLms;
uniform mat3 u_lmsToRgb;
uniform vec3 u_plane1;
uniform vec3 u_plane2;
uniform vec3 u_normal;
uniform int u_tritan;
uniform float u_strength;
uniform float u_split;

float decode(float c) {
  return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4);
}
float encode(float c) {
  c = clamp(c, 0.0, 1.0);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * pow(c, 1.0 / 2.4) - 0.055;
}
void main() {
  vec4 source = texture2D(u_source, v_uv);
  if (u_strength == 0.0 || v_uv.x < u_split) {
    gl_FragColor = source;
    return;
  }
  vec3 rgb = vec3(decode(source.r), decode(source.g), decode(source.b));
  vec3 simulated;
  if (u_tritan == 1) {
    vec3 lms = u_rgbToLms * rgb;
    vec3 plane = dot(lms, u_normal) >= 0.0 ? u_plane1 : u_plane2;
    lms.z = dot(plane, lms);
    simulated = mix(rgb, u_lmsToRgb * lms, u_strength);
  } else {
    simulated = u_machado * rgb;
  }
  gl_FragColor = vec4(encode(simulated.r), encode(simulated.g), encode(simulated.b), source.a);
}
`;
