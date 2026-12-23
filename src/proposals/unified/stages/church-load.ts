import * as THREE from 'three';

interface LoadUniforms {
  uLoadOn: { value: number };
  uLoadFill: { value: number };
  uTime: { value: number };
}

/** Unit XY planes, local +Y at the loaded end. aLoad is the one-based step, zero hides it. */
export function createLoadMaterial({
  uLoadOn,
  uLoadFill,
  uTime,
}: LoadUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLoadOn, uLoadFill, uTime },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthTest: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aLoad;
      uniform float uLoadFill;
      varying vec2 vStrip;
      varying float vStep;
      void main() {
        float fill = clamp(uLoadFill - aLoad + 1.0, 0.0, 1.0);
        mat4 mv = modelViewMatrix * instanceMatrix;
        vec3 start = (mv * vec4(0., .5, 0., 1.)).xyz;
        vec3 end = start - mv[1].xyz * fill;
        if (aLoad < .5 || fill <= 0. || max(-start.z, -end.z) < .05) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        // Clip before projecting. The camera can fly under a longitudinal beam.
        if (start.z > -.05) start = mix(start,end,(-.05-start.z)/(end.z-start.z));
        if (end.z > -.05) end = mix(end,start,(-.05-end.z)/(start.z-end.z));
        vec2 d = end.xy / -end.z - start.xy / -start.z;
        vec2 normal = vec2(-d.y,d.x) / max(length(d), .00001);
        float t = .5-position.y;
        vec3 p = mix(start,end,t);
        // Fixed angular width keeps the core readable across distant frames.
        p.xy += normal * position.x * 2.0 * max(.15,-p.z*.021);
        // Bias through the local concrete cover, while nearer objects still occlude it.
        p *= max(.1, 1.-.58/max(.01,-p.z));
        gl_Position = projectionMatrix * vec4(p,1.);
        vStrip = vec2(position.x*2.,t*fill);
        vStep = aLoad;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLoadOn, uTime;
      varying vec2 vStrip;
      varying float vStep;
      void main() {
        float x = abs(vStrip.x);
        float pulse = .86 + .14*cos((vStep + vStrip.y)*6.283 - uTime*4.);
        float core = 1. - smoothstep(.025,.115,x);
        float halo = exp(-5.*x) * (1.-x);
        vec3 light = vec3(4.,.68,.022)*core + vec3(1.65,.16,.002)*halo;
        gl_FragColor = vec4(light * pulse * uLoadOn,1.);
      }`,
  });
}
