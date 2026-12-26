function required<T>(value: T | null): T {
  if (value === null) throw new Error('Missing flight surface');
  return value;
}
const stage = required(document.querySelector<HTMLElement>('#flight'));
const trip = required(document.querySelector<HTMLElement>('[data-lx]'));
trip.inert = true;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let leaving = false;
const canvas = required(stage.querySelector<HTMLCanvasElement>('canvas'));
const events = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'keydown', 'focusin'];
function develop() {
  if (reduced.matches) return;
  for (const event of events) window.removeEventListener(event, develop);
  void import('./exposure').then(({ expose }) => expose(canvas, stage));
}
for (const event of events) window.addEventListener(event, develop, { passive: true });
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
    progress.value = Math.min(0.94, 1 - Math.exp(-elapsed / 2900));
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
    if (
      (!reduced.matches && !stage.classList.contains('arrived') && elapsed < 8500) ||
      chapter.getAttribute('aria-current') !== 'true'
    )
      return;
    clearInterval(timer);
    progress.value = 1;
    stage.style.opacity = '0';
    setTimeout(
      () => {
        trip.inert = false;
        stage.remove();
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
