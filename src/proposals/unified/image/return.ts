/** Same 15 m loop as stages/circles. Trace it in world space so the
 * descending visor and the mirror pick up the same line of light. */
export const loopGLSL = /* glsl */ `
float bayLoop(vec2 water) {
  float r = length(water - vec2(.5,-60.));
  float d = abs(r - 15.);
  float aa = clamp(fwidth(r),.1,1.5);
  return .74 * (1.-smoothstep(.18,.18+aa,d)) + .27*exp(-d*1.25);
}
`;
