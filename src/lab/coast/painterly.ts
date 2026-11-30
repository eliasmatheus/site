/**
 * A painterly finish: a Kuwahara filter (each pixel takes the mean of the calmest of the four
 * squares around it), which flattens texture into brush-like patches while keeping edges, then
 * a grade that lifts saturation and pushes the shadows cool and the lights warm. Fantasy digital
 * art rather than a camera.
 */
export const PAINTERLY = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: [1, 1] },
    uRadius: { value: 4 },
    uSaturation: { value: 1.18 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uRadius, uSaturation;
varying vec2 vUv;
const int MAXR = 6;
void main() {
  vec2 px = 1.0 / uResolution;
  int r = int(uRadius);
  vec3 m[4]; vec3 s[4];
  for (int k = 0; k < 4; k++) { m[k] = vec3(0.0); s[k] = vec3(0.0); }
  float n = 0.0;
  for (int j = -MAXR; j <= 0; j++) {
    for (int i = -MAXR; i <= 0; i++) {
      if (-i > r || -j > r) continue;
      n += 1.0;
      vec3 c0 = texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * px).rgb;
      vec3 c1 = texture2D(tDiffuse, vUv + vec2(float(-i), float(j)) * px).rgb;
      vec3 c2 = texture2D(tDiffuse, vUv + vec2(float(i), float(-j)) * px).rgb;
      vec3 c3 = texture2D(tDiffuse, vUv + vec2(float(-i), float(-j)) * px).rgb;
      m[0] += c0; s[0] += c0 * c0;
      m[1] += c1; s[1] += c1 * c1;
      m[2] += c2; s[2] += c2 * c2;
      m[3] += c3; s[3] += c3 * c3;
    }
  }
  vec3 best = texture2D(tDiffuse, vUv).rgb;
  float minVar = 1e9;
  for (int k = 0; k < 4; k++) {
    vec3 mean = m[k] / n;
    vec3 v = abs(s[k] / n - mean * mean);
    float var = v.r + v.g + v.b;
    if (var < minVar) { minVar = var; best = mean; }
  }
  // Grade: more colour, cool shadows, warm lights.
  float luma = dot(best, vec3(0.299, 0.587, 0.114));
  vec3 col = mix(vec3(luma), best, uSaturation);
  col += mix(vec3(-0.01, 0.0, 0.03), vec3(0.03, 0.015, -0.01), smoothstep(0.2, 0.7, luma));
  gl_FragColor = vec4(col, 1.0);
}`,
};
