/**
 * The light of the place, shared by every material: a dawn behind mist with no sun in it. One
 * function of the direction, the same above and below the water, so the mirror has no seam.
 */
export const LIGHT = /* glsl */ `
uniform float uTime;
uniform float uIn;
/** What the mist looks like towards \`d\` (d.y taken as height above the waterline, either side). */
vec3 airAt(vec3 d) {
  float y = abs(d.y);
  float side = d.x / max(length(d.xz), 1e-4);
  // The dawn sits behind the model and drifts, very slowly, like a cloud thinning somewhere.
  float drift = 0.05 * sin(uTime * 0.05);
  float near = exp(-pow((side - 0.03 - drift) / 0.34, 2.));
  vec3 zenith = vec3(0.0075, 0.0125, 0.0155);
  vec3 sage = vec3(0.052, 0.079, 0.082);
  vec3 bone = vec3(0.60, 0.49, 0.36);
  vec3 rose = vec3(0.30, 0.17, 0.125);
  vec3 c = mix(sage, zenith, smoothstep(0.02, 0.42, y));
  c = mix(c * 0.62, c, near);
  c += rose * exp(-y * 13.) * (0.16 + 0.84 * near) * 0.62;
  c += bone * exp(-y * 27.) * (0.05 + 0.95 * near) * (0.94 + 0.06 * sin(uTime * 0.11));
  return c;
}
/** Mist between the eye and a thing \`dist\` away. */
vec3 throughAir(vec3 c, vec3 d, float dist) {
  float f = 1. - exp(-pow(dist * 0.021, 2.2));
  return mix(c, airAt(d), f);
}
`;
