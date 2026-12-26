function required<T>(value: T | null): T {
  if (value === null) throw new Error('Missing flight surface');
  return value;
}
const stage = required(document.querySelector<HTMLElement>('#flight'));
const trip = required(document.querySelector<HTMLElement>('[data-lx]'));
trip.inert = true;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const terrain = required(document.querySelector<HTMLCanvasElement>('#range'));
const flock = required(document.querySelector<HTMLCanvasElement>('#birds'));
const ctx = required(terrain.getContext('2d'));
const ink = required(flock.getContext('2d'));
let w = 0,
  h = 0,
  tall = false,
  seed = 13;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const { sin, cos, PI, exp } = Math;
function paint() {
  seed = 13;
  w = innerWidth;
  h = innerHeight;
  tall = h >= w;
  const d = Math.min(devicePixelRatio, 2);
  for (const c of [terrain, flock]) {
    c.width = w * d;
    c.height = h * d;
    c.getContext('2d')?.scale(d, d);
  }
  const x0 = w * (tall ? 0.66 : 0.74),
    y0 = h * (tall ? 0.77 : 0.71);
  const sky = ctx.createRadialGradient(x0, y0, 0, x0, y0, h * 0.83);
  for (const [i, color] of ['#ff974d', '#ffcf91', '#ffebc9', '#eeeade', '#c9d7d6'].entries())
    sky.addColorStop(i / 4, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const colors = ['#e8ad79', '#c18866', '#946e5b', '#5d5350', '#333c42', '#162b37', '#0c1d29'];
  for (const [layer, color] of colors.entries()) {
    const offset = layer - 4;
    const waves = Array.from({ length: 12 }, (_, i) => ({
      phase: random() * 7,
      freq: 2 ** i * 7,
      amp: 0.04 * 0.59 ** i,
    }));
    function ridge(x: number) {
      const u = x / w;
      let v = 0;
      for (const a of waves) v += sin(u * a.freq + a.phase) * a.amp;
      return (v + 0.048 * cos(6 * u + layer * 2)) * (tall ? 0.48 : 1);
    }
    const base = ridge(x0);
    const fog = ctx.createLinearGradient(
      0,
      y0 + offset * 0.036 * h,
      0,
      y0 + (0.16 + offset * 0.036) * h,
    );
    fog.addColorStop(0, color);
    fog.addColorStop(1, layer < 4 ? '#ffda9b' : layer === 4 ? '#bd8966' : color);
    ctx.fillStyle = fog;
    for (let x = 0; x < w; x += 0.5) {
      const delta = (x - x0) / w;
      const y =
        y0 +
        h *
          (offset === 0
            ? (ridge(x) - base) * Math.min(1, Math.abs(delta) * 14) + 0.24 * Math.abs(delta)
            : offset < 0
              ? offset * 0.031 +
                ridge(x) * 0.68 +
                0.021 +
                0.091 * Math.max(0, 1 - (x / w) * 1.8) -
                0.1 * Math.max(0, delta)
              : offset * 0.058 + ridge(x) * 0.63 + 0.03);
      ctx.fillRect(x, y - random() * (layer + 1) * 0.6, 1, h);
    }
    if (!offset) {
      ctx.save();
      ctx.translate(x0, y0);
      const unit = Math.min(w / 560, h / 500);
      ctx.scale(unit, unit);
      ctx.fillStyle = '#383438';
      ctx.fill(new Path2D('M-19 3V-9L-11 -16H10L19 -9V3Z M6 0V-23L10 -35L14 -23V0Z'));
      ctx.fillStyle = '#ffbf67';
      ctx.fillRect(9, -21, 2, 5);
      ctx.fillRect(-13, -8, 4, 9);
      ctx.fillStyle = '#232b31';
      ctx.fillRect(9.5, -39, 1, 7);
      ctx.fillRect(7.5, -37, 5, 1);
      ctx.fill(new Path2D('M-19 1V-9L-11 -16L-4 -9V1Z'));
      ctx.fillStyle = '#ffcd7e';
      ctx.fillRect(-13, -6, 3, 7);
      ctx.fillRect(1, -6, 2, 4);
      ctx.restore();
    }
  }
  const pixels = ctx.getImageData(0, 0, terrain.width, terrain.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() + random() - 1) * 12;
    for (let j = i; j < i + 3; j++) pixels.data[j] = (pixels.data[j] ?? 0) + grain;
  }
  ctx.putImageData(pixels, 0, 0);
  draw();
}
let time = 0,
  px = -999,
  py = -999,
  leaving = false;
const birds = Array.from({ length: 1900 }, () => ({
  u: random(),
  spread: random() + random() + random() - 1.5,
  depth: random(),
  phase: random() * 7,
}));
function draw() {
  ink.clearRect(0, 0, w, h);
  ink.fillStyle = '#102331';
  ink.beginPath();
  for (const b of birds) {
    const u = (b.u + time * (0.024 + 0.009 * b.depth)) % 1;
    const wave = sin(time * 0.6 - 8 * u);
    const spread =
      b.spread * (0.018 + 0.135 * sin(PI * u) ** 2) * (0.8 + 0.44 * cos(14 * u - time * 0.69));
    let x =
      w *
      ((tall ? 0.66 : 0.74) +
        (0.21 + 0.036 * wave) * sin(PI * u * 1.35) -
        (tall ? 0.73 : 0.82) * u ** 3 +
        spread * sin(3.8 * u + 0.23));
    let y =
      h *
      ((tall ? 0.735 : 0.66) -
        (tall ? 0.28 : 0.405) * sin(u * 2.11) -
        (tall ? 0.08 : 0.2) * u ** 5 +
        (0.056 * wave + spread * 1.25) * sin(PI * u) * (tall ? 0.57 : 1));
    if (tall) {
      y = h * (0.373 + Math.log1p(exp(40 * (y / h - 0.373))) / 40);
    } else {
      const limit = 0.18 + 0.15 * Math.max(0, Math.min(1, (x / w - 0.46) * 7));
      const ceiling = limit + 0.85 * Math.max(0, (x / w - 0.65) * 5);
      y = h * (0.125 + Math.log1p(exp(32 * (y / h - 0.125))) / 32);
      y = h * (ceiling - Math.log1p(exp(32 * (ceiling - y / h))) / 32);
    }
    const dx = x - px,
      dy = y - py;
    const push = exp(-(dx * dx + dy * dy) / 6800) * 0.8;
    x += dx * push;
    y += dy * push;
    const size =
      (0.63 + u * (1.6 + 6 * b.depth ** 8 + 27 * b.depth ** 130)) * Math.min(w / 800 + 0.39, 1.5);
    const angle = 1.4 - 2.1 * u + 0.34 * sin(b.phase + time);
    const a = size * cos(angle),
      c = size * sin(angle);
    const beat = sin(time * (8 + b.depth * 5) + b.phase) * 0.56 - 0.24;
    ink.beginPath();
    ink.moveTo(x - a - c * beat, y - c + a * beat);
    ink.quadraticCurveTo(x - 0.37 * a + c * 0.4, y - 0.37 * c - a * 0.4, x, y);
    ink.quadraticCurveTo(
      x + 0.37 * a + c * 0.4,
      y + 0.37 * c - a * 0.4,
      x + a - c * beat,
      y + c + a * beat,
    );
    ink.quadraticCurveTo(
      x + 0.31 * a + c * 0.14,
      y + 0.31 * c - a * 0.14,
      x + 0.09 * a - c * 0.13,
      y + 0.09 * c + a * 0.13,
    );
    ink.lineTo(x - c * 0.47, y + a * 0.47);
    ink.lineTo(x - 0.1 * a - c * 0.1, y - 0.1 * c + a * 0.1);
    ink.quadraticCurveTo(
      x - 0.31 * a + c * 0.14,
      y - 0.31 * c - a * 0.14,
      x - a - c * beat,
      y - c + a * beat,
    );
    ink.fill();
  }
}
let last = performance.now();
function tick(now: number) {
  time += Math.min(50, now - last) / 1000;
  last = now;
  if (!reduced.matches) draw();
  if (stage.isConnected) requestAnimationFrame(tick);
}
paint();
requestAnimationFrame(tick);
window.addEventListener('resize', paint);
stage.onpointermove = (e) => {
  px = e.clientX;
  py = e.clientY;
};
stage.onpointerleave = () => {
  px = -999;
};
for (const button of stage.querySelectorAll<HTMLButtonElement>('[data-choice]')) {
  button.onclick = () => {
    const locale = button.dataset['choice'];
    for (const el of stage.querySelectorAll<HTMLElement>('[data-version]'))
      el.hidden = el.dataset['version'] !== locale;
    for (const el of stage.querySelectorAll('[data-choice]'))
      el.setAttribute('aria-pressed', String(el === button));
    window.dispatchEvent(
      new CustomEvent('langswitch', {
        detail: { locale, path: location.pathname },
        cancelable: true,
      }),
    );
  };
}
function depart() {
  if (leaving) return;
  leaving = true;
  stage.classList.add('depart');
  window.dispatchEvent(new Event('focusin'));
  trip.querySelector<HTMLButtonElement>('[data-enter=muted]')?.click();
  const chapter = required(trip.querySelector<HTMLButtonElement>('[data-chapter=stands]'));
  const progress = required(stage.querySelector<HTMLProgressElement>('progress'));
  const startTime = performance.now();
  let flying = false;
  const timer = setInterval(() => {
    const elapsed = performance.now() - startTime;
    progress.value = Math.min(0.94, 1 - exp(-elapsed / 2900));
    if (elapsed > 20000) {
      clearInterval(timer);
      location.assign(
        document.documentElement.lang.startsWith('pt')
          ? '/pt/'
          : document.documentElement.lang === 'es'
            ? '/es/'
            : '/',
      );
      return;
    }
    if (trip.dataset['state'] !== 'live') return;
    if (!flying) {
      flying = true;
      chapter.click();
    }
    if (chapter.getAttribute('aria-current') !== 'true') return;
    clearInterval(timer);
    progress.value = 1;
    stage.style.opacity = '0';
    setTimeout(
      () => {
        trip.inert = false;
        stage.remove();
        window.removeEventListener('resize', paint);
      },
      reduced.matches ? 0 : 860,
    );
  }, 80);
}
for (const button of stage.querySelectorAll<HTMLButtonElement>('.go')) button.onclick = depart;
stage.onwheel = (e) => {
  if (e.deltaY > 3) depart();
};
let start = 0;
stage.ontouchstart = (e) => {
  start = e.touches[0]?.clientY ?? start;
};
stage.ontouchmove = (e) => {
  if (start - (e.touches[0]?.clientY ?? start) > 30) depart();
};
window.addEventListener('keydown', (e) => {
  if (['ArrowDown', 'PageDown', ' '].includes(e.key) && !(e.target instanceof HTMLButtonElement))
    depart();
});
