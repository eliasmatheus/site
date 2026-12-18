function element<E extends Element>(selector: string) {
  const node = document.querySelector<E>(selector);
  if (!node) throw new Error(selector);
  return node;
}
const next = element<HTMLButtonElement>('#next');
const prev = element<HTMLButtonElement>('#prev');
const sound = element<HTMLButtonElement>('#audio');
const main = element<HTMLElement>('main');
const chapters = [...document.querySelectorAll('article')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let context: AudioContext | undefined;
let chord: GainNode | undefined;
let air: GainNode | undefined;
function synth() {
  const ac = new AudioContext();
  const master = ac.createGain();
  master.gain.value = 0.16;
  master.connect(ac.destination);
  chord = ac.createGain();
  chord.connect(master);
  chord.gain.value = 0;
  for (const hz of [73.42, 110, 110.38, 146.83, 220, 277.18, 329.63, 440.25]) {
    const osc = ac.createOscillator(),
      level = ac.createGain();
    osc.frequency.value = hz;
    level.gain.value = 38 / hz;
    osc.connect(level).connect(hz > 146 ? chord : master);
    osc.start();
  }
  const buffer = ac.createBuffer(1, ac.sampleRate * 5, ac.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = ac.createBufferSource(),
    filter = ac.createBiquadFilter();
  noise.buffer = buffer;
  noise.loop = true;
  filter.frequency.value = 680;
  air = ac.createGain();
  noise.connect(filter).connect(air).connect(master);
  noise.start();
  return ac;
}
sound.onclick = async () => {
  context ??= synth();
  if (sound.getAttribute('aria-pressed') === 'true') await context.suspend();
  else await context.resume();
  const on = context.state === 'running';
  sound.textContent = on ? 'Sound on' : 'Sound off';
  sound.setAttribute('aria-pressed', String(on));
};
let position = 0,
  from = 0,
  to = 0,
  start = 0,
  shown = 0,
  ready = false;
const last = chapters.length - 1;
function move(step: number) {
  if (!ready) return;
  const target = Math.max(0, Math.min(last, to + step));
  if (target === to || (to - position) * step > 0.18) return;
  from = position;
  to = target;
  start = performance.now();
  prev.disabled = !to;
  next.textContent = to === last ? 'Fly back to 2019 ↑' : 'Keep flying ↓';
}
next.onclick = () => move(to === last ? -last : 1);
prev.onclick = () => move(-1);
let wheelTime = -1000;
window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || !e.deltaY) return;
    const idle = performance.now() - wheelTime;
    wheelTime = performance.now();
    if (idle > 200) move(Math.sign(e.deltaY));
  },
  { passive: true },
);
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  if (e.key === ' ' && e.target !== document.body) return;
  if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) move(1);
  if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) move(-1);
});
let touch = 0;
window.addEventListener(
  'touchstart',
  (e) => {
    touch = e.touches[0]?.clientY ?? 0;
  },
  { passive: true },
);
window.addEventListener('touchend', (e) => {
  const dy = touch - (e.changedTouches[0]?.clientY ?? touch);
  if (Math.abs(dy) > 32) move(Math.sign(dy));
});
async function begin() {
  let draw;
  try {
    draw = await (await import('./sea')).createSea(element<HTMLCanvasElement>('canvas'));
  } catch (error) {
    console.warn('Using the still sky', error);
  }
  ready = true;
  next.textContent = matchMedia('(pointer: coarse)').matches
    ? 'Swipe up to fly ↑'
    : 'Scroll to fly ↓';
  const render = draw;
  function frame(time: number) {
    const duration = 3600 * Math.max(0.4, Math.abs(from - to) ** 0.55);
    const u = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - start) / duration));
    const speed = Math.sin(Math.PI * u);
    position = from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    const index = Math.round(position);
    if (index !== shown) {
      chapters.forEach((chapter, i) => (chapter.hidden = i !== index));
      shown = index;
    }
    main.style.opacity = String(Math.max(0, 1 - Math.abs(position - index) * 4));
    document.documentElement.style.setProperty('--progress', (position + 1) * 25 + '%');
    if (context && air && chord) {
      air.gain.setTargetAtTime(0.16 + speed * 0.95, context.currentTime, 0.15);
      chord.gain.setTargetAtTime(Math.max(0, position - 2), context.currentTime, 0.22);
    }
    render?.(position, reduced.matches ? 0 : time * 0.001, speed);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
void begin();
