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
    wind: 1.58,
    lightning: 1,
    light: 0.25,
    tint: 0x94abff,
    horizon: 0x465271,
    zenith: 0x110f22,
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
uniform float uElevation, uCoverage, uRain, uWind, uLight, uBlend, uFlash;
uniform vec3 uTint, uHorizon, uZenith;
float drops(float time) {
  if (uRain == 0.0) return 0.0;
  vec2 p = gl_FragCoord.xy;
  p.x -= p.y * 0.14 * uWind;
  p /= vec2(5.0, 52.0);
  float lane = fract(sin(floor(p.x) * 73.11) * 437.51);
  p.y += time * (10.0 + lane * 6.0) + lane;
  vec2 cell = floor(p);
  float seed = fract(sin(dot(cell, vec2(14.13, 71.91))) * 1527.35);
  return step(1.0 - 0.11 * uRain, seed) * (1.0 - smoothstep(0.0, 0.13, abs(fract(p.x) - 0.2 - 0.6 * fract(seed * 94.0)))) * sin(3.14159 * fract(p.y));
}
`;
