import * as THREE from 'three';

interface Weather {
  elevation: number;
  coverage: number;
  rain: number;
  wind: number;
  lightning: number;
  light: number;
  tint: number;
  horizon: number;
  zenith: number;
  blend: number;
}

const skies = {
  dawn: {
    elevation: 0,
    coverage: 0.82,
    rain: 0,
    wind: 1,
    lightning: 0,
    light: 1,
    tint: 0xffa865,
    horizon: 0xffad6a,
    zenith: 0x627797,
    blend: 0,
  },
  day: {
    elevation: 0.235,
    coverage: 0.89,
    rain: 0,
    wind: 0.83,
    lightning: 0,
    light: 1.18,
    tint: 0xfff3df,
    horizon: 0x78bbdd,
    zenith: 0x083d80,
    blend: 1,
  },
  dusk: {
    elevation: 0.023,
    coverage: 0.9,
    rain: 0,
    wind: 0.89,
    lightning: 0,
    light: 0.67,
    tint: 0xff6334,
    horizon: 0xff572c,
    zenith: 0x362851,
    blend: 0.9,
  },
  night: {
    elevation: 0.19,
    coverage: 0.43,
    rain: 0,
    wind: 0.74,
    lightning: 0,
    light: 0.22,
    tint: 0x99caff,
    horizon: 0x253955,
    zenith: 0x070d21,
    blend: 1,
  },
  rain: {
    elevation: 0.12,
    coverage: 1,
    rain: 0.56,
    wind: 1.26,
    lightning: 0,
    light: 0.48,
    tint: 0xb0d4ea,
    horizon: 0x899da5,
    zenith: 0x273b50,
    blend: 1,
  },
  storm: {
    elevation: 0.09,
    coverage: 1,
    rain: 1,
    wind: 1.93,
    lightning: 1,
    light: 0.25,
    tint: 0x94abff,
    horizon: 0x42576b,
    zenith: 0x0c1322,
    blend: 1,
  },
};
const key = new URLSearchParams(location.search).get('sky') ?? '';
export const weather: Weather = Object.hasOwn(skies, key)
  ? skies[key as keyof typeof skies]
  : skies.dawn;

export const daylight = weather === skies.day;
export const air = {
  uDay: { value: daylight },
  uElevation: { value: weather.elevation },
  uCoverage: { value: weather.coverage },
  pitch: { value: 0.46 },
  uWet: { value: 0 },
  uRain: { value: weather.rain },
  uWind: { value: weather.wind },
  uLight: { value: weather.light },
  uTint: { value: new THREE.Color(weather.tint) },
  uHorizon: { value: new THREE.Color(weather.horizon) },
  uZenith: { value: new THREE.Color(weather.zenith) },
  uBlend: { value: weather.blend },
  uFlash: { value: 0 },
};

export const atmosphere = /* glsl */ `
uniform bool uDay;
uniform float uElevation, uCoverage, uWet, uRain, uWind, uLight, uBlend, uFlash;
uniform vec3 uTint, uHorizon, uZenith;
uniform float pitch;
vec3 impactSeed(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(0.1031,0.1030,0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz)*p.zyx);
}
vec3 impact(vec3 seed, float time, float respawn) {
  float cycle = time * (0.82 + seed.x * 0.32) + seed.z;
  // Change the landing point when the next drop enters at cloud height.
  vec2 jitter = fract(seed.xy + floor(cycle-respawn) * vec2(0.618,0.417));
  return vec3(0.32 + jitter * 0.36, fract(cycle));
}
vec2 rainDrift() {
  return vec2(0.093,0.096) * uWind * uWind;
}
float lightning(vec2 direction, vec2 sun) {
  vec2 source = mat2(0.949,0.315,-0.315,0.949)*sun;
  return uFlash * smoothstep(0.85,1.0,dot(direction,source));
}
`;
