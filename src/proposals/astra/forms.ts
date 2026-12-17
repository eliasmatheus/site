// The three shapes share particle indices. Local units are in a four-unit field.
export function forms(count: number) {
  let seed = 317;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const stone: number[] = [];
  function dot(x: number, y: number, z: number, light: number) {
    stone.push(x, y - 0.95, z, light * (0.6 + 0.55 * random()));
  }
  function block(x: number, y: number, z: number, w: number, h: number, d: number, light = 1) {
    const samples = (w * h + w * d + h * d) * 1800;
    for (let i = 0; i < samples; i++) {
      let a = random() - 0.5,
        b = random() - 0.5,
        c = random() - 0.5;
      const face = random() * (w * h + w * d + h * d);
      const side = random() < 0.5 ? -0.5 : 0.5;
      let shade: number;
      if (face < w * h) {
        c = side;
        shade = 0.93;
      } else if (face < w * h + w * d) {
        b = side;
        shade = side > 0 ? 1.25 : 0.3;
      } else {
        a = side;
        shade = 0.52;
      }
      dot(x + a * w, y + b * h, z + c * d, light * shade);
    }
  }
  // A speculative nave, with open arcades so the load path stays visible.
  for (let j = 0; j < 4; j++) block(0, -j * 0.065, 0, 1.55 + j * 0.11, 0.055, 2.8 + j * 0.11, 0.82);
  function arch(x: number, y: number, z: number, r: number, front: boolean) {
    for (let i = 0; i < 2400 * r; i++) {
      const a = random() * Math.PI,
        t = r + random() * 0.078;
      const u = Math.cos(a) * t,
        v = random() * 0.085;
      dot(x + (front ? u : v), y + Math.sin(a) * t, z + (front ? v : u), i % 4 === 0 ? 1.45 : 0.82);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * 0.68;
    for (let j = 0; j <= 4; j++) {
      const z = -1.26 + j * 0.63;
      block(x, 0.47, z, 0.105, 0.94, 0.11);
      for (const y of [0.09, 0.89, 0.96]) block(x, y, z, 0.16, 0.055, 0.16, 1.2);
      if (j < 4) arch(x - 0.04, 0.94, z + 0.315, 0.247, false);
    }
    block(x, 1.31, 0, 0.11, 0.15, 2.64);
    block(x, 1.42, 0, 0.18, 0.04, 2.76, 1.4);
    for (let j = 0; j < 32; j++) {
      const t = j / 32;
      block(s * t * 0.81, 1.98 - t * 0.55, 0, 0.028, 0.026, 2.88, j % 4 === 0 ? 1.3 : 0.67);
    }
    for (let j = 0; j < 7; j++) {
      const z = j * 0.22 - 0.94;
      block(s * 0.35, 0.18, z, 0.46, 0.055, 0.09, 0.63);
      block(s * 0.35, 0.26, z, 0.46, 0.17, 0.026, 0.7);
    }
    for (const z of [-1.28, 1.28]) {
      block(s * 0.5, 0.68, z, 0.41, 1.36, 0.1);
      block(s * 0.29, 0.39, z, 0.08, 0.78, 0.18, 1.25);
      for (let j = 0; j < 32; j++)
        block((s * (0.69 - j * 0.021)) / 2, 1.4 + j * 0.016, z, 0.69 - j * 0.021, 0.016, 0.08);
    }
  }
  arch(0, 0.77, 1.32, 0.254, true);
  for (let i = 0; i < 2300; i++) {
    const a = random() * Math.PI * 2,
      r = i % 3 ? 0.14 + random() * 0.024 : random() * 0.14;
    dot(Math.cos(a) * r, 1.43 + Math.sin(a) * r, 1.372, 1.45);
  }
  const tx = -0.93,
    tz = 1.04;
  block(tx, 1, tz, 0.48, 2, 0.48);
  for (const y of [0.12, 1.37, 1.91, 2, 2.52, 2.6]) block(tx, y, tz, 0.58, 0.055, 0.58, 1.2);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) block(tx + s * 0.2, 2.26, tz + t * 0.2, 0.08, 0.52, 0.08);
    arch(tx, 2.31, tz + s * 0.22, 0.14, true);
    arch(tx + s * 0.22, 2.31, tz, 0.14, false);
  }
  for (let j = 0; j < 55; j++)
    block(tx, 2.64 + j * 0.013, tz, 0.54 - j * 0.0095, 0.014, 0.54 - j * 0.0095, 0.84);
  block(tx, 3.43, tz, 0.016, 0.26, 0.016, 1.5);
  block(tx, 3.47, tz, 0.14, 0.018, 0.018, 1.5);

  const building = new Float32Array(count * 4),
    type = new Float32Array(count * 4),
    feather = new Float32Array(count * 4);
  const paper = document.createElement('canvas');
  paper.width = 960;
  paper.height = 400;
  const ink = paper.getContext('2d');
  if (!ink) throw Error('Canvas unavailable');
  ink.font = 'italic bold 196px Times New Roman, serif';
  ink.textAlign = 'center';
  ink.fillText('Olá,', 480, 154);
  ink.fillText('Mundo!', 480, 334);
  const pixels = ink.getImageData(0, 0, 960, 400).data;
  for (let i = 0; i < count; i++) {
    const k = 4 * i,
      j = 4 * Math.floor((random() * stone.length) / 4);
    for (let m = 0; m < 4; m++) building[k + m] = stone[j + m] ?? 0;
    let p: number;
    do {
      p = Math.floor(random() * 960 * 400);
    } while (!pixels[p * 4 + 3]);
    type.set(
      [
        ((p % 960) - 480) / 188,
        (200 - Math.floor(p / 960)) / 188,
        (random() - 0.5) * 0.26,
        0.56 + random() * 0.6,
      ],
      k,
    );
    // Each barb follows a curved spine. Gaps come from whole missing barbs.
    const shaft = random() < 0.105;
    const id = Math.floor(random() * 200);
    const side = random() < 0.5 ? -1 : 1;
    const t = shaft ? random() : 0.16 + (0.84 * id) / 200;
    const length = shaft
      ? 0
      : random() *
        Math.pow(Math.sin(((t - 0.16) * Math.PI) / 0.84), 0.64) *
        (1 - 0.56 * Math.pow(Math.max(0, Math.cos(id * 0.39 + side)), 24));
    const u = length * side * (side === 1 ? 0.48 : 0.62);
    const v = t * 3.86 - 1.93 + length * (0.37 + 0.55 * t) + 0.16 * length * length;
    const x = 0.34 * Math.cos(t * 3.6) + u + (random() - 0.5) * (shaft ? 0.041 : 0.009);
    feather.set(
      [
        x * 0.8 + v * 0.6,
        v * 0.8 - x * 0.6,
        0.24 * Math.sin(t * 5) + u * u * 0.8 + random() * 0.025,
        shaft ? 1.4 : 0.65 + 0.47 * random() + 0.19 * side,
      ],
      k,
    );
  }
  return { building, type, feather };
}
