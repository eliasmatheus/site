// The cabin, seen on board after the limb (the hull close-up is a mesh now, hull.ts).
type Context = CanvasRenderingContext2D;
function metal(c: Context, x: number, y: number, w: number, h: number, colors: string[]) {
  const g = c.createLinearGradient(x, y, x + w, y + h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
const alloy = ['#243239', '#909b95', '#e2dcca', '#697776', '#172427'];
const graphite = ['#060d11', '#415257', '#132125', '#040909'];

// Three instruments on the bridge: signal, orbital track and attitude.
export function bridge(c: Context, w: number, h: number, alpha: number) {
  c.save();
  c.globalAlpha = alpha;
  c.translate(w / 2, h * 0.6);
  const k = Math.min(w / 470, h / 660);
  c.scale(k, k);
  c.rotate(-0.026);
  c.fillStyle = metal(c, -470, -115, 920, 140, ['#171311', '#776659', '#253133', '#0a1012']);
  c.fillRect(-550, -440, 1100, 860);
  // Recessed upper repeater and switch banks.
  c.fillStyle = '#161b1c';
  c.fillRect(-120, -303, 240, 160);
  c.fillStyle = '#10424d';
  c.fillRect(-96, -283, 192, 125);
  for (let i = 0; i < 64; i++) {
    c.fillStyle = i % 3 ? '#5bafa7' : '#ddae6a';
    c.fillRect(i * 2.8 - 89, -193, 1, -(6 + Math.sin(i * 0.26) ** 2 * 41));
  }
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 264, -194);
    c.fillStyle = '#0e1618';
    c.fillRect(-101, -49, 202, 98);
    for (let j = 0; j < 12; j++) {
      c.fillStyle = metal(c, 0, -35, 0, 55, graphite);
      c.fillRect(j * 16 - 96, -34, 14, 64);
      c.fillStyle = j % 4 ? '#c0c5b4' : '#eba14a';
      c.fillRect(j * 16 - 94, -23, 9, 3);
      c.fillStyle = '#87918a';
      c.fillRect(j * 16 - 92, 7 + (j % 3) * 9, 6, 12);
    }
    c.restore();
  }
  for (let n = -1; n <= 1; n++) {
    c.save();
    c.translate(n * 293, n === 0 ? 0 : 22);
    c.fillStyle = metal(c, -110, -112, 200, 210, graphite);
    c.fillRect(-145, -132, 290, 275);
    c.fillStyle = '#060c0e';
    c.fillRect(-132, -112, 264, 224);
    c.fillStyle = metal(c, 0, -90, 0, 180, ['#01161a', '#165456', '#061619']);
    c.fillRect(-105, -85, 210, 170);
    // A projected approach path through the star field on the main scope.
    if (!n) {
      c.save();
      c.beginPath();
      c.rect(-105, -85, 210, 170);
      c.clip();
      c.translate(22, -9);
      for (let j = 0; j < 380; j++) {
        c.rotate(2.39996);
        const r = 12 + ((j * 31) % 150);
        c.fillStyle = j % 7 ? '#58becc55' : '#c3f8efac';
        c.fillRect(r, 0, r * 0.31, j % 4 ? 1 : 2.5);
      }
      c.restore();
    }
    for (let j = -80; j <= 80; j += 10) {
      c.fillStyle = '#e6fbdb';
      c.fillRect(j, -79, 1, j % 40 ? 2 : 5);
    }
    c.strokeStyle = '#80e3d9';
    c.shadowColor = '#21dfef';
    c.shadowBlur = 6 * k;
    for (let i = 1; i <= 7; i++) {
      c.beginPath();
      if (n < 0) {
        for (let x = -100; x <= 100; x++)
          c.lineTo(x, i * 19 - 79 + 7 * Math.sin(0.15 * x + i) * Math.cos(x * 0.09));
      } else c.ellipse(0, 0, 13 * i, 7 * i, n ? i * 0.38 : -0.52, 0, Math.PI * 2);
      c.stroke();
    }
    c.shadowBlur = 0;
    for (const x of [-137, 137])
      for (const y of [-121, 127]) {
        c.fillStyle = '#686c61';
        c.beginPath();
        c.arc(x, y, 4, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#061116';
        c.fillRect(x - 3, y - 1, 6, 2);
      }
    for (let i = -80; i <= 80; i += 4) {
      c.fillStyle = '#020e143d';
      c.fillRect(-105, i, 210, 1);
    }
    for (const side of [-1, 1])
      for (let j = 0; j < 12; j++) {
        c.fillStyle = metal(c, 0, j * 15 - 90, 0, 10, alloy);
        c.fillRect(side * 118 - 6, j * 15 - 90, 12, 11);
        c.fillStyle = j % 5 ? '#1c2625' : '#ffcb81';
        c.fillRect(side * 118 - 4, j * 15 - 88, 8, 4);
      }
    for (let j = 0; j < 15; j++) {
      c.fillStyle = j % 4 ? '#667574' : '#ffbc64';
      c.fillRect(j * 15 - 109, 95, 9, 5);
    }
    c.restore();
  }
  const edge = c.createRadialGradient(20, -10, 125, 0, 0, 555);
  edge.addColorStop(0, '#03090b00');
  edge.addColorStop(1, '#010509ce');
  c.fillStyle = edge;
  c.fillRect(-550, -440, 1100, 860);
  c.restore();
}

/**
 * The bridge depends only on the progress and the canvas size, and it is costly to paint
 * (hundreds of gradients, a blurred glow on the scopes). The layer paints the shot into
 * a canvas of its own once per progress and size, and every other frame only copies it, so a
 * stop at rest costs one drawImage. Compositing is associative, so the copy matches painting
 * straight onto the target.
 */
export function onboardLayer() {
  let canvas: HTMLCanvasElement | null = null;
  let key = '';
  return {
    draw(target: Context, w: number, h: number, t: number): void {
      canvas ??= document.createElement('canvas');
      const c = canvas.getContext('2d');
      const paint = bridge;
      if (!c) return paint(target, w, h, t);
      const { width, height } = target.canvas;
      const next = `${t} ${width} ${height}`;
      if (next !== key) {
        key = next;
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        c.setTransform(target.getTransform());
        c.clearRect(0, 0, w, h);
        paint(c, w, h, t);
      }
      target.save();
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.drawImage(canvas, 0, 0);
      target.restore();
    },
    /** Gives the memory back once the bridge is off screen. */
    release(): void {
      if (!canvas) return;
      canvas.width = canvas.height = 0;
      canvas = null;
      key = '';
    },
  };
}
