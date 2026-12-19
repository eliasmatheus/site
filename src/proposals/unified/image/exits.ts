import * as T from 'three';
import { attachInsideOutside } from '../stages/inside-outside';

/** An unfinished causeway. Each tread and member shares a single instanced
 * draw, including the ribs of the four different structures at the far end. */
export function createExit(index: number): T.Group {
  const group = new T.Group();
  const steel = new T.Color(0x344a5f);
  const stone = new T.Color(0x8295a2);
  const silver = new T.Color(0xc3dce6);
  const shape = new T.Object3D();
  const pieces: T.Matrix4[] = [];
  const colors: T.Color[] = [];
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint = steel,
    roll = 0,
  ) => {
    shape.position.set(x, y, z);
    shape.rotation.set(0, 0, roll);
    shape.scale.set(w, h, d);
    shape.updateMatrix();
    pieces.push(shape.matrix.clone());
    colors.push(paint);
  };
  const hoop = (z: number, r: number, thickness: number, paint: T.Color) => {
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20;
      box(r * Math.sin(a), 5.72 + r * Math.cos(a), z, r * 0.16, thickness, 0.21, paint, -a);
    }
  };
  for (let i = 0; i < 26; i++) {
    const z = i * 0.48;
    const y = 0.21 + i * 0.144;
    box(0, y, z, 2.52, 0.155, 0.42, stone);
    for (const side of [-1, 1]) {
      box(side * 1.29, y + 0.08, z, 0.095, 0.24, 0.44, silver);
      if (i % 5 === 0) box(side * 1.18, y * 0.5 - 0.06, z, 0.16, y + 0.1, 0.24);
    }
  }
  // The last steps float apart before the threshold.
  box(0, 3.95, 12.86, 2.52, 0.14, 0.38, stone);
  box(0, 4.2, 13.7, 2.52, 0.14, 0.3, stone);
  if (index === 0) {
    for (const z of [6, 9, 12]) {
      for (const side of [-1, 1]) {
        box(side * 1.48, 3.24, z, 0.15, 6.48, 0.23);
        box(side * 0.76, 7.02, z, 2.04, 0.16, 0.23, silver, -side * 0.7);
        box(side * 1.22, 5.73, z, 0.12, 1.38, 0.18, stone, side * 0.48);
      }
      box(0, 6.46, z, 3.2, 0.17, 0.26, stone);
      box(0, 7.05, z, 0.09, 1.22, 0.12, silver);
    }
    for (const x of [-1.48, 1.48]) box(x, 6.42, 9, 0.14, 0.18, 6.5);
  } else if (index === 1) {
    // An open surgery arch and its cast cross.
    for (const z of [10, 12.3]) {
      hoop(z, 1.73, 0.11, stone);
      for (const side of [-1, 1]) box(side * 1.68, 2.6, z, 0.15, 5.25, 0.19);
    }
    box(0, 5.72, 11.2, 0.53, 2, 0.53, silver);
    box(0, 5.72, 11.2, 2, 0.53, 0.53, silver);
  } else if (index === 2) {
    for (const x of [-1.56, -0.59, 0.59, 1.56]) {
      box(x, 5.1, 11, 0.29, 3.48, 0.33, stone);
      for (const y of [3.58, 6.78]) box(x, y, 11, 0.48, 0.21, 0.51, silver);
    }
    box(0, 6.98, 11, 3.9, 0.24, 0.75, stone);
    for (const side of [-1, 1]) box(side * 0.94, 7.44, 11, 2.19, 0.17, 0.65, silver, -side * 0.43);
  } else {
    for (const side of [-1, 1]) box(side * 1.55, 3.8, 11, 0.32, 7.6, 0.7);
    hoop(10.8, 1.54, 0.28, stone);
    hoop(10.5, 1.14, 0.12, silver);
    hoop(10.1, 0.39, 0.15, stone);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      box(0.81 * Math.sin(a), 5.72 + 0.81 * Math.cos(a), 10.22, 0.13, 0.89, 0.19, steel, -a);
      box(1.53 * Math.sin(a), 5.72 + 1.53 * Math.cos(a), 10.56, 0.14, 0.14, 0.23, silver, -a);
    }
  }
  const mat = new T.MeshStandardMaterial({ roughness: 0.49, metalness: 0.31 });
  attachInsideOutside(mat);
  const bridge = new T.InstancedMesh(new T.BoxGeometry(), mat, pieces.length);
  pieces.forEach((matrix, i) => {
    bridge.setMatrixAt(i, matrix);
    bridge.setColorAt(i, colors[i] ?? steel);
  });
  group.add(bridge);
  return group;
}
