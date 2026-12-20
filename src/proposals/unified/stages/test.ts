/**
 * The test, in flight, between the contract and the new job: read an endpoint, show a table, in
 * Laravel, never having touched a backend. The last React sheet turns edge on and comes back as
 * the first row of a bare table; the rows load; then, row by row, the table takes on the jade of
 * the company's site ahead, in about two seconds and without a word. The date on the film turns
 * from February 28 to March 1 (core/copy.ts runs), with no empty frame between.
 *
 * Owner: Opus (table, sheet and date), Astra (the jade of the facade).
 */
import * as THREE from 'three';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';

const JADE = '#36dcad';
const BLUE = '#397cff';
const COLS = ['id', 'name', 'created', 'status'];
const ROWS = [
  ['01', 'Field A', '2021-02-26', 'active'],
  ['02', 'Field B', '2021-02-26', 'active'],
  ['03', 'Field C', '2021-02-27', 'pending'],
  ['04', 'Field D', '2021-02-27', 'active'],
  ['05', 'Field E', '2021-02-28', 'active'],
];
const CW = 1024;
const CH = 92;
const X = [40, 170, 520, 790];

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A row as the browser draws a table with no style at all. */
function bareRow(cells: string[], head: boolean): THREE.CanvasTexture {
  const [c, g] = canvas(CW, CH);
  if (g) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, CW, CH);
    g.strokeStyle = '#8a8a8a';
    g.lineWidth = 3;
    g.strokeRect(2, 2, CW - 4, CH - 4);
    for (const x of X.slice(1)) {
      g.beginPath();
      g.moveTo(x - 20, 0);
      g.lineTo(x - 20, CH);
      g.stroke();
    }
    g.fillStyle = '#000000';
    g.font = `${head ? 'bold ' : ''}42px "Times New Roman", Times, serif`;
    g.textBaseline = 'middle';
    cells.forEach((t, i) => g.fillText(t, X[i] ?? 0, CH / 2 + 2));
  }
  return tex(c);
}

/** The same row in the company's colours. */
function dressedRow(cells: string[], head: boolean, odd: boolean): THREE.CanvasTexture {
  const [c, g] = canvas(CW, CH);
  if (g) {
    g.fillStyle = head ? JADE : odd ? '#0f2a25' : '#0b211d';
    g.beginPath();
    g.roundRect(0, 4, CW, CH - 8, head ? 18 : 6);
    g.fill();
    g.textBaseline = 'middle';
    cells.forEach((t, i) => {
      const x = X[i] ?? 0;
      if (!head && i === 3) {
        // The status as a pill.
        const on = t === 'active';
        g.fillStyle = on ? 'rgba(54, 220, 173, 0.18)' : 'rgba(255, 200, 120, 0.16)';
        g.beginPath();
        g.roundRect(x - 14, CH / 2 - 24, 170, 48, 24);
        g.fill();
        g.fillStyle = on ? JADE : '#ffcf8a';
        g.font = '600 32px "Space Grotesk Variable", system-ui, sans-serif';
        g.fillText(t, x + 8, CH / 2 + 1);
        return;
      }
      g.fillStyle = head ? '#06201a' : i === 0 ? 'rgba(201, 255, 240, 0.55)' : '#dffcf3';
      g.font = `${head ? '700' : '500'} 36px "Space Grotesk Variable", system-ui, sans-serif`;
      g.fillText(head ? t.toUpperCase() : t, x, CH / 2 + 1);
    });
  }
  return tex(c);
}

/** The last of the hundred pages: a React screen as a wireframe in electric blue. */
function sheetTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 320);
  if (g) {
    g.fillStyle = 'rgba(57, 124, 255, 0.12)';
    g.fillRect(0, 0, 512, 320);
    g.strokeStyle = BLUE;
    g.lineWidth = 5;
    g.strokeRect(4, 4, 504, 312);
    g.lineWidth = 3;
    g.strokeRect(28, 28, 456, 40);
    g.strokeRect(28, 92, 200, 196);
    for (let i = 0; i < 5; i++) g.strokeRect(252, 92 + i * 40, 232, 26);
  }
  return tex(c);
}

/** The facade ahead: the company's site, in jade, seen from far. Shapes only, no brand. */
function facadeTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 640);
  if (g) {
    g.fillStyle = '#081a16';
    g.fillRect(0, 0, 1024, 640);
    g.fillStyle = JADE;
    g.fillRect(0, 0, 1024, 70);
    g.fillStyle = '#06201a';
    for (let i = 0; i < 4; i++) g.fillRect(560 + i * 110, 26, 80, 18);
    g.fillStyle = 'rgba(201, 255, 240, 0.85)';
    g.fillRect(70, 150, 520, 46);
    g.fillRect(70, 214, 400, 46);
    g.fillStyle = 'rgba(201, 255, 240, 0.35)';
    for (let i = 0; i < 3; i++) g.fillRect(70, 300 + i * 28, 440, 12);
    g.fillStyle = JADE;
    g.beginPath();
    g.roundRect(70, 410, 200, 60, 30);
    g.fill();
    g.strokeStyle = JADE;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(290, 410, 200, 60, 30);
    g.stroke();
    g.fillStyle = 'rgba(54, 220, 173, 0.2)';
    g.beginPath();
    g.roundRect(640, 140, 320, 380, 24);
    g.fill();
  }
  return tex(c);
}

export const test: StageModule = {
  id: 'test',
  owner: 'opus',
  create({ mobile }) {
    const group = new THREE.Group();
    const kTest = knotIndex('test');
    const smooth = THREE.MathUtils.smoothstep;

    // Everything keeps to the camera's view (it turns between the pages and the test), passing
    // slowly from right to left as he flies by.
    const rig = new THREE.Group();
    rig.scale.setScalar(mobile ? 0.62 : 1);
    group.add(rig);
    const place = new THREE.Vector3();

    const W = 4.6;
    const RH = (W * CH) / CW;
    const mats: THREE.MeshBasicMaterial[] = [];
    const basic = (map: THREE.Texture): THREE.MeshBasicMaterial => {
      const m = new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      mats.push(m);
      return m;
    };

    // The facade, far behind the table.
    const facadeMat = basic(facadeTexture());
    const facade = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), facadeMat);
    facade.position.set(1.5, 1.2, -14);
    facade.renderOrder = 5;
    rig.add(facade);

    // The rows: the header first, then the data, each a bare face and a dressed one.
    const rows = [COLS, ...ROWS].map((cells, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(0, ((ROWS.length + 1) / 2 - i) * RH * 1.04, 0);
      const geo = new THREE.PlaneGeometry(W, RH);
      const bare = new THREE.Mesh(geo, basic(bareRow(cells, i === 0)));
      const dressed = new THREE.Mesh(geo, basic(dressedRow(cells, i === 0, i % 2 === 1)));
      bare.renderOrder = 6;
      dressed.renderOrder = 7;
      dressed.position.z = 0.01;
      pivot.add(bare, dressed);
      rig.add(pivot);
      return { pivot, bare: bare.material, dressed: dressed.material };
    });

    // The table and the sheet are what this moment is about: drawn over the field of boards
    // around him (stages/pages.ts), never hidden by one passing in front.
    for (const r of rows) {
      r.bare.depthTest = false;
      r.dressed.depthTest = false;
    }

    // The last React sheet, where the header row will be.
    const sheetMat = basic(sheetTexture());
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.62, W * 0.39), sheetMat);
    sheet.renderOrder = 6;
    const sheetPivot = new THREE.Group();
    sheetPivot.position.copy(rows[0]?.pivot.position ?? new THREE.Vector3());
    sheetMat.depthTest = false;
    sheetPivot.add(sheet);
    rig.add(sheetPivot);

    return {
      group,
      update(f) {
        // About two seconds of flight, around the turn of the date (no words): from the last
        // React sheet to the table in the company's colours, gone as the new job begins.
        const u = (f.k - (kTest - 0.25)) / 0.85;
        group.visible = u > 0 && u < 1;
        if (!group.visible) return;
        const lit = Math.min(2.5, 1 / Math.max(0.3, f.mood.exposure));
        for (const m of mats) m.color.setScalar(lit);

        // Coming in from the right, passing to the left as the job begins.
        const pass = smooth(u, 0, 0.95);
        const away = smooth(u, 0.78, 1);
        place.set(
          mobile ? 0.6 - 1.2 * pass : 2.7 - 3 * pass - 4 * away,
          mobile ? 2.3 : 0.9,
          mobile ? -9.5 : -10,
        );
        rig.position.copy(place.applyQuaternion(f.camera.quaternion).add(f.camera.position));
        rig.quaternion.copy(f.camera.quaternion);
        const fade = 1 - away;

        // The sheet turns edge on; the first row turns back from edge on in its place.
        const sheetIn = smooth(u, 0, 0.06);
        const turn = smooth(u, 0.06, 0.15);
        sheetPivot.rotation.y = turn * Math.PI * 0.5;
        sheetMat.opacity = sheetIn * (1 - smooth(turn, 0.85, 1));
        const back = smooth(u, 0.15, 0.22);

        // Then the rows load from the endpoint, and take the colours of the facade.
        const facadeOn = smooth(u, 0.3, 0.55);
        facadeMat.opacity = facadeOn * 0.9 * fade;
        rows.forEach((r, i) => {
          const loaded = i === 0 ? back : smooth(u, 0.2 + i * 0.03, 0.25 + i * 0.03);
          if (i === 0) r.pivot.rotation.y = (1 - back) * -Math.PI * 0.5;
          const dress = smooth(u, 0.42 + i * 0.04, 0.5 + i * 0.04);
          r.bare.opacity = loaded * (1 - dress) * fade;
          r.dressed.opacity = loaded * dress * fade;
          // A dressed row settles a hair forward: the table gains depth as it gains colour.
          r.pivot.position.z = dress * 0.12;
        });
      },
    };
  },
};
