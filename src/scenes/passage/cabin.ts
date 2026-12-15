/**
 * The cabin round the view from the orbit to the dark (keyframes 12 to 14): the panoramic
 * window's lower arc, the side pillars past the line, the red instrument brackets of B and the
 * thin line left of them, let go in the dark. Drawn in 2D over the shader, from the passage's
 * clock (pose.ts, `cabinAt`), never from a timer.
 */
import type { Cabin } from './pose';

export function drawCabin(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  c: Cabin,
  tall: boolean,
): void {
  const alpha = c.frame * (1 - c.drop);
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha = alpha;
  // Let go in the dark: it falls away below the view.
  g.translate(0, c.drop * h * 0.7);
  // The window's lower arc: low at the sides, a flat ledge in the middle.
  const top = tall ? 0.86 : 0.875;
  const ledge = tall ? 0.3 : 0.36;
  const side = tall ? 0.97 : 1.0;
  const arc = (lift: number): void => {
    g.beginPath();
    g.moveTo(-4, h * (side - lift));
    g.lineTo(w * ledge, h * (top - lift));
    g.lineTo(w * (1 - ledge), h * (top - lift));
    g.lineTo(w + 4, h * (side - lift));
  };
  // The console under it, dark.
  arc(0);
  g.lineTo(w + 4, h + 4);
  g.lineTo(-4, h + 4);
  g.closePath();
  g.fillStyle = '#060607';
  g.fill();
  // The frame itself, with a rim of the light outside on its upper edge.
  arc(0);
  g.lineWidth = Math.max(5, h * 0.012);
  g.strokeStyle = '#121214';
  g.stroke();
  arc(0.006);
  g.lineWidth = 1.2;
  g.strokeStyle = `rgba(255, 214, 160, ${(0.32 * Math.min(1, c.rim)).toFixed(3)})`;
  g.stroke();
  // Side pillars past the line: dark posts leaning in from the bottom corners.
  if (c.pillars > 0.01) {
    g.globalAlpha = alpha * c.pillars;
    const pw = tall ? w * 0.028 : w * 0.035;
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? 0 : w;
      g.beginPath();
      g.moveTo(x0, h * side);
      g.lineTo(x0 + -s * pw * 1.6, h * side);
      g.lineTo(x0 + -s * pw * 0.9, 0);
      g.lineTo(x0 - s * 2, 0);
      g.closePath();
      g.fillStyle = '#09090b';
      g.fill();
      g.beginPath();
      g.moveTo(x0 + -s * pw * 1.6, h * side);
      g.lineTo(x0 + -s * pw * 0.9, 0);
      g.lineWidth = 1;
      g.strokeStyle = `rgba(255, 214, 160, ${(0.22 * Math.min(1, c.rim)).toFixed(3)})`;
      g.stroke();
    }
  }
  // The instrument brackets in the corners, red; in the dark only a thin line is left.
  if (c.instrument > 0.01) {
    g.globalAlpha = alpha * c.instrument;
    g.strokeStyle = 'rgba(232, 58, 40, 0.75)';
    g.lineWidth = 1.5;
    const mx = tall ? w * 0.1 : w * 0.09;
    const my = h * 0.1;
    const lx = tall ? w * 0.14 : w * 0.1;
    const ly = h * 0.07;
    for (const [x, y, sx, sy] of [
      [mx, my, 1, 1],
      [w - mx, my, -1, 1],
      [mx, h * top - my * 0.6, 1, -1],
      [w - mx, h * top - my * 0.6, -1, -1],
    ] as const) {
      g.beginPath();
      g.moveTo(x + sx * lx, y);
      g.lineTo(x, y);
      g.lineTo(x, y + sy * ly);
      g.stroke();
    }
    // The level line across the middle.
    g.beginPath();
    g.moveTo(mx, h * 0.5);
    g.lineTo(mx + lx * 1.4, h * 0.5);
    g.moveTo(w - mx, h * 0.5);
    g.lineTo(w - mx - lx * 1.4, h * 0.5);
    g.stroke();
  }
  g.restore();
}
