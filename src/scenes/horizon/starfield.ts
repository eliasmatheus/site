/**
 * The real sky behind the departure: the Yale Bright Star Catalogue (5th ed., Hoffleit and
 * Warren 1991; public domain, from the Harvard mirror of VizieR V/50), every star to visual
 * magnitude 6.5, so the constellations are the real ones.
 *
 * public/data/bright-stars.bin holds, per star, five little-endian float32s: the direction
 * (x, y, z) already turned into the scene's frame (y is Saturn's north pole, J2000: RA
 * 40.589°, Dec 83.537°), the V magnitude and the B-V colour index. The conversion script
 * also fixed the Sun's direction (see SUN in controller.ts): on the ecliptic, 20° above the
 * ring plane, a ring opening Saturn really reaches.
 *
 * Stars are drawn as GPU points about a pixel wide whatever the zoom (a long lens does not
 * make stars bigger), brighter and a touch larger for low magnitudes, coloured by B-V, hidden
 * behind the planet and dimmed behind the rings. Near the wormhole they are bent the way the
 * shader bends the rest of the sky (lensUv in shader.ts): pushed out along the radius, the
 * exact inverse of that law, so the catalogue and the procedural stars stay one sky.
 */
const VERTEX = `
attribute vec3 aDir;
attribute float aMag;
attribute float aBv;
uniform vec3 uCam, uFw, uRt, uUp;
uniform float uFov, uAspect, uPx, uGain;
uniform vec2 uWormC; uniform float uWormR;
uniform float uRings;
// The cockpit's window frame (shader.ts, cockpit): its top edge over the bottom, its half width,
// its center, and how far it has risen. The stars below its edge are behind it.
uniform vec4 uCock;
uniform float uMinPx;
// The picture's height in rendered pixels, to keep a star's whole sprite off the wormhole's glass.
uniform float uViewH;
varying vec3 vCol;
varying float vA;
void main(){
  float depth = dot(aDir, uFw);
  vec2 s = vec2(dot(aDir, uRt), dot(aDir, uUp)) / max(depth, 1e-4) / uFov;
  float flux = pow(10.0, -0.4 * (aMag - 1.0));
  float size = max(uMinPx, uPx * clamp(1.6 + log2(1.0 + flux) * 1.1, 1.6, 4.0));
  gl_PointSize = size;
  // The wormhole's lens: a star at distance sigma from its center shows at rho, where
  // rho - k R^2 / rho = sigma (k = 0.85). Right behind the sphere that lands inside the rim
  // (under 0.15 R from its center): those stars are on the far side, drawn through the glass by
  // the shader, so a star whose sprite would reach over the rim is hidden here.
  bool behind = false;
  if (uWormR > 0.0) {
    vec2 d = s - uWormC;
    float sigma = length(d);
    float rho = 0.5 * (sigma + sqrt(sigma * sigma + 3.4 * uWormR * uWormR));
    s = uWormC + (sigma > 1e-6 ? d / sigma : vec2(0.0, 1.0)) * rho;
    behind = rho - 0.5 * size / max(uViewH, 1.0) < uWormR;
  }
  float frame = -0.5 + (uCock.x + 0.01) * uCock.w - 0.01 - max(0.0, abs(s.x - uCock.z) - uCock.y) * 0.9;
  bool hidden = behind || depth <= 0.0 || (uCock.w > 0.0 && s.y < frame);
  gl_Position = hidden ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(s.x * 2.0 / uAspect, s.y * 2.0, 0.0, 1.0);
  // Behind the planet (radius 1 at the origin) a star is hidden; behind the rings, dimmed.
  float b = dot(uCam, aDir);
  float h = b * b - (dot(uCam, uCam) - 1.0);
  float vis = (h > 0.0 && -b - sqrt(h) > 0.0) ? 0.0 : 1.0;
  float tr = abs(aDir.y) > 1e-5 ? -uCam.y / aDir.y : -1.0;
  if (uRings > 0.5 && tr > 0.0) {
    vec3 q = uCam + aDir * tr;
    float r = length(q.xz);
    if (r > 1.24 && r < 2.27) vis *= 0.25;
  }
  // Compressed like a long exposure: faint stars still register, bright ones do not blow out.
  vA = clamp(pow(flux, 0.4) * 1.6, 0.28, 2.4) * vis * uGain;
  float t = clamp((aBv + 0.3) / 1.9, 0.0, 1.0);
  vCol = t < 0.3
    ? mix(vec3(0.66, 0.76, 1.0), vec3(1.0, 0.98, 0.95), t / 0.3)
    : mix(vec3(1.0, 0.98, 0.95), vec3(1.0, 0.7, 0.42), (t - 0.3) / 0.7);
}`;

const FRAGMENT = `
precision mediump float;
varying vec3 vCol;
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  // Flat-topped: a star a couple of pixels wide keeps its full brightness.
  gl_FragColor = vec4(vCol * vA * (1.0 - smoothstep(0.55, 1.0, d)), 1.0);
}`;

export interface StarView {
  cam: readonly [number, number, number];
  fw: readonly [number, number, number];
  rt: readonly [number, number, number];
  up: readonly [number, number, number];
  fov: number;
}

export interface Starfield {
  /** True once the catalogue is loaded and drawable. */
  ready(): boolean;
  /** Delete the program and the buffer (before the context is let go). */
  dispose(): void;
  draw(
    view: StarView,
    aspect: number,
    px: number,
    gain: number,
    worm?: { x: number; y: number; r: number },
    /** Dim the stars behind Saturn's rings; off for a planet without them (the Earth). */
    rings?: boolean,
    /** The cockpit's frame over the bottom (shader.ts): top, half width, center, risen 0 to 1. */
    cockpit?: readonly [number, number, number, number],
    /** The picture's height in rendered pixels (for the wormhole's rim). */
    viewH?: number,
  ): void;
  /**
   * The catalogue drawn once into a cube map, a direction to its light (encoded at SKY_ENCODE),
   * for the skies a ray marcher bends: through the wormhole, past it, round the black hole.
   * Null until the catalogue is in, or if the GPU cannot render into a cube map.
   */
  bake(size: number): WebGLTexture | null;
}

/** The cube map holds the stars' light times this (an 8 bit texel tops out at 1). */
export const SKY_ENCODE = 0.4;

/** The catalogue, fetched once per page: the renderer is rebuilt each time the scene returns. */
const catalogues = new Map<string, Promise<ArrayBuffer>>();
const catalogue = (url: string): Promise<ArrayBuffer> => {
  let data = catalogues.get(url);
  if (!data) {
    data = fetch(url).then((r) =>
      r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))),
    );
    // A failed fetch is tried again next time.
    data.catch(() => catalogues.delete(url));
    catalogues.set(url, data);
  }
  return data;
};

export function createStarfield(gl: WebGLRenderingContext, url: string): Starfield | null {
  const compile = (type: number, src: string): WebGLShader | null => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const buffer = gl.createBuffer();
  const at = {
    dir: gl.getAttribLocation(program, 'aDir'),
    mag: gl.getAttribLocation(program, 'aMag'),
    bv: gl.getAttribLocation(program, 'aBv'),
  };
  const un = (n: string): WebGLUniformLocation | null => gl.getUniformLocation(program, n);
  const u = {
    cam: un('uCam'),
    fw: un('uFw'),
    rt: un('uRt'),
    up: un('uUp'),
    fov: un('uFov'),
    aspect: un('uAspect'),
    px: un('uPx'),
    gain: un('uGain'),
    wormC: un('uWormC'),
    wormR: un('uWormR'),
    rings: un('uRings'),
    cock: un('uCock'),
    minPx: un('uMinPx'),
    viewH: un('uViewH'),
  };
  let count = 0;
  void catalogue(url)
    .then((data) => {
      if (gl.isContextLost()) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      count = data.byteLength / 20;
    })
    .catch(() => {
      count = 0;
    });

  const drawPoints = (
    view: StarView,
    aspect: number,
    px: number,
    gain: number,
    worm: { x: number; y: number; r: number } | undefined,
    rings: boolean,
    cockpit: readonly [number, number, number, number] | undefined,
    minPx: number,
    viewH: number,
  ): void => {
    if (!count || gain <= 0.001) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(at.dir);
    gl.enableVertexAttribArray(at.mag);
    gl.enableVertexAttribArray(at.bv);
    gl.vertexAttribPointer(at.dir, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(at.mag, 1, gl.FLOAT, false, 20, 12);
    gl.vertexAttribPointer(at.bv, 1, gl.FLOAT, false, 20, 16);
    gl.uniform3f(u.cam, ...view.cam);
    gl.uniform3f(u.fw, ...view.fw);
    gl.uniform3f(u.rt, ...view.rt);
    gl.uniform3f(u.up, ...view.up);
    gl.uniform1f(u.fov, view.fov);
    gl.uniform1f(u.aspect, aspect);
    gl.uniform1f(u.px, px);
    gl.uniform1f(u.gain, gain);
    gl.uniform2f(u.wormC, worm?.x ?? 0, worm?.y ?? 0);
    gl.uniform1f(u.wormR, worm?.r ?? 0);
    gl.uniform1f(u.rings, rings ? 1 : 0);
    gl.uniform4f(u.cock, ...(cockpit ?? ([0, 0, 0, 0] as const)));
    gl.uniform1f(u.minPx, minPx);
    gl.uniform1f(u.viewH, viewH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(at.dir);
    gl.disableVertexAttribArray(at.mag);
    gl.disableVertexAttribArray(at.bv);
  };

  /**
   * Each face of a cube map, as WebGL lays them out: the direction it looks along, and the
   * directions of its texture's s and t (OpenGL ES 2.0, 3.7.5).
   */
  const FACES: readonly [number, StarView['fw'], StarView['rt'], StarView['up']][] = [
    [gl.TEXTURE_CUBE_MAP_POSITIVE_X, [1, 0, 0], [0, 0, -1], [0, -1, 0]],
    [gl.TEXTURE_CUBE_MAP_NEGATIVE_X, [-1, 0, 0], [0, 0, 1], [0, -1, 0]],
    [gl.TEXTURE_CUBE_MAP_POSITIVE_Y, [0, 1, 0], [1, 0, 0], [0, 0, 1]],
    [gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, [0, -1, 0], [1, 0, 0], [0, 0, -1]],
    [gl.TEXTURE_CUBE_MAP_POSITIVE_Z, [0, 0, 1], [1, 0, 0], [0, -1, 0]],
    [gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, [0, 0, -1], [-1, 0, 0], [0, -1, 0]],
  ];

  return {
    ready: () => count > 0,
    dispose() {
      count = 0;
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
    draw(view, aspect, px, gain, worm, rings = true, cockpit, viewH = 1) {
      drawPoints(view, aspect, px, gain, worm, rings, cockpit, 2, viewH);
    },
    bake(size) {
      if (!count) return null;
      const tex = gl.createTexture();
      const fb = gl.createFramebuffer();
      if (!tex || !fb) return null;
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
      for (const [face] of FACES) {
        gl.texImage2D(face, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, size, size);
      gl.clearColor(0, 0, 0, 1);
      let ok = true;
      for (const [face, fw, rt, up] of FACES) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, face, tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          ok = false;
          break;
        }
        gl.clear(gl.COLOR_BUFFER_BIT);
        // A 90 degree face: fov 2 on a square makes the projection the face's own. From the
        // planet's center, so nothing hides a star; one texel a star (the brightest a little
        // more), no rings.
        drawPoints(
          { cam: [0, 0, 0], fw, rt, up, fov: 2 },
          1,
          size / 1400,
          SKY_ENCODE,
          undefined,
          false,
          undefined,
          1,
          size,
        );
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      if (!ok) {
        gl.deleteTexture(tex);
        return null;
      }
      return tex;
    },
  };
}
