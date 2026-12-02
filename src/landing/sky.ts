// Decoration for the landing: a layer of stars that drifts a little with the scroll and the
// ringed planet at the door. The sky behind them is plain CSS (index.astro).
// Everything here is optional; the page reads fine without it.

interface Star {
  x: number;
  y: number;
  near: boolean;
  a: number;
}

export function startSky(): void {
  const stars = document.querySelector<HTMLCanvasElement>('[data-stars]');
  const ring = document.querySelector<HTMLCanvasElement>('[data-ring]');
  if (!stars || !ring) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The size of the screen, read on resize only: reading it inside a frame can force a layout.
  let vw = window.innerWidth;
  let vh = window.innerHeight;

  // ---------- stars, a little faster than the page ----------
  const sky = stars.getContext('2d');
  const field: Star[] = Array.from({ length: 200 }, () => ({
    x: Math.random(),
    y: Math.random(),
    near: Math.random() < 0.3,
    a: 0.3 + Math.random() * 0.7,
  }));
  function drawStars(now: number): void {
    if (!sky || !stars) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = vw;
    const h = vh;
    if (stars.width !== Math.round(w * dpr) || stars.height !== Math.round(h * dpr)) {
      stars.width = Math.round(w * dpr);
      stars.height = Math.round(h * dpr);
    }
    sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    sky.clearRect(0, 0, w, h);
    sky.fillStyle = '#e9e6df';
    for (const s of field) {
      const depth = s.near ? 1.35 : 1.15;
      const x = s.x * w;
      const y = (((s.y * h - window.scrollY * 0.04 * depth) % h) + h) % h;
      const twinkle = reduce ? 1 : 0.6 + 0.4 * Math.sin(now / 900 + s.x * 40);
      sky.globalAlpha = s.a * twinkle;
      const size = s.near ? 1.6 : 1;
      sky.fillRect(x, y, size, size);
    }
    sky.globalAlpha = 1;
  }

  // ---------- the ringed planet at the door ----------
  // Where the journey starts: a planet against the light, a crescent on its limb, its rings
  // bright with the light behind them, the star just past its edge. The black hole stays a
  // surprise for later.
  const rc = ring.getContext('2d');
  let ringVisible = false;
  new IntersectionObserver(([e]) => (ringVisible = !!e?.isIntersecting), {
    rootMargin: '200px',
  }).observe(ring);
  let ringSize = ring.clientWidth;
  new ResizeObserver(([e]) => (ringSize = e?.contentRect.width ?? ringSize)).observe(ring);
  // The planet and its rings never change: they are drawn once into a picture of their own.
  // Each frame copies it and draws only the pulsing star.
  const planet = document.createElement('canvas');
  const pc = planet.getContext('2d');
  /** Canvas pixels the planet was last drawn at (0: never). Not the canvas width: a new canvas
   * is already 300 px wide, the size a 375 px screen asks for. */
  let planetPx = 0;
  function drawPlanet(size: number, dpr: number): void {
    if (!pc) return;
    planet.width = planet.height = Math.round(size * dpr);
    pc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = size / 2;
    const r = size * 0.19;
    const tilt = -0.3;
    const rings = (front: boolean): void => {
      pc.save();
      pc.translate(c, c);
      pc.rotate(tilt);
      for (let i = 0; i < 64; i++) {
        const k = i / 64;
        const rr = r * (1.28 + k * 0.95);
        // Bands and a dark gap, like the real thing.
        const band = 0.55 + 0.45 * Math.sin(k * 40) * Math.sin(k * 11 + 1);
        const gap = Math.abs(k - 0.62) < 0.035 ? 0.1 : 1;
        pc.beginPath();
        pc.ellipse(0, 0, rr, rr * 0.2, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
        pc.strokeStyle = `rgba(226,206,174,${(0.05 + 0.2 * (1 - k)) * band * gap})`;
        pc.lineWidth = 1.3;
        pc.stroke();
      }
      pc.restore();
    };
    rings(false);
    // The planet: lit from behind and above-left, so only a crescent of its limb shows.
    pc.beginPath();
    pc.arc(c, c, r, 0, Math.PI * 2);
    pc.fillStyle = 'rgb(214,192,156)';
    pc.fill();
    pc.beginPath();
    pc.arc(c + r * 0.1, c + r * 0.07, r * 0.985, 0, Math.PI * 2);
    pc.fillStyle = '#060608';
    pc.fill();
    pc.beginPath();
    pc.arc(c, c, r * 1.03, Math.PI * 0.85, Math.PI * 1.6);
    pc.strokeStyle = 'rgba(255,226,186,.35)';
    pc.lineWidth = 2;
    pc.stroke();
    rings(true);
  }
  function drawRing(now: number): void {
    if (!rc || !ring) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = ringSize;
    const px = Math.round(size * dpr);
    if (px !== planetPx) {
      ring.width = ring.height = px;
      drawPlanet(size, dpr);
      planetPx = px;
    }
    rc.setTransform(1, 0, 0, 1, 0, 0);
    rc.clearRect(0, 0, ring.width, ring.height);
    rc.drawImage(planet, 0, 0);
    rc.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = size / 2;
    const r = size * 0.19;
    // The star, just past the planet's edge.
    const sx = c - r * 1.55;
    const sy = c - r * 1.05;
    const pulse = reduce ? 1 : 0.85 + 0.15 * Math.sin(now / 900);
    const glow = rc.createRadialGradient(sx, sy, 0, sx, sy, r * 0.5);
    glow.addColorStop(0, `rgba(255,246,230,${0.95 * pulse})`);
    glow.addColorStop(0.08, `rgba(255,214,160,${0.5 * pulse})`);
    glow.addColorStop(1, 'rgba(255,200,140,0)');
    rc.fillStyle = glow;
    rc.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
    rc.strokeStyle = `rgba(255,236,210,${0.5 * pulse})`;
    rc.lineWidth = 1;
    rc.beginPath();
    rc.moveTo(sx - r * 0.7, sy);
    rc.lineTo(sx + r * 0.7, sy);
    rc.moveTo(sx, sy - r * 0.45);
    rc.lineTo(sx, sy + r * 0.45);
    rc.stroke();
  }

  function paint(now: number): void {
    drawStars(now);
    if (ringVisible) drawRing(now);
  }

  window.addEventListener('resize', () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    paint(performance.now());
  });

  if (reduce) {
    // A still sky, redrawn only when the page moves.
    paint(0);
    window.addEventListener('scroll', () => paint(0), { passive: true });
    new IntersectionObserver(([e]) => e?.isIntersecting && drawRing(0)).observe(ring);
    return;
  }

  let raf = 0;
  // The journey's stage covers the sky once the visitor scrolls past the door.
  let covered = false;
  const run = (now: number): void => {
    paint(now);
    raf = requestAnimationFrame(run);
  };
  window.addEventListener('journey:stage', (e) => {
    covered = (e as CustomEvent<boolean>).detail;
    cancelAnimationFrame(raf);
    if (!covered && !document.hidden) raf = requestAnimationFrame(run);
  });
  raf = requestAnimationFrame(run);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !covered) raf = requestAnimationFrame(run);
  });
}

/** Marks the section being read in the side navigation. */
export function trackSections(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-section-nav] a')];
  if (!links.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const a of links) {
          if (a.hash === `#${e.target.id}`) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        }
      }
    },
    { rootMargin: '-40% 0px -55% 0px' },
  );
  for (const a of links) {
    const section = document.getElementById(a.hash.slice(1));
    if (section) io.observe(section);
  }
}
