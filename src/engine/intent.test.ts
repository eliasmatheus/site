import { describe, expect, it, vi } from 'vitest';
import { onIntent } from './intent';

const event = (type: string, props: Record<string, unknown> = {}): Event =>
  Object.assign(new Event(type), props);

describe('onIntent', () => {
  it.each([
    ['a scroll', event('scroll')],
    ['a touch', event('touchstart')],
    ['a wheel turned down', event('wheel', { deltaY: 40 })],
    ['Page Down', event('keydown', { key: 'PageDown' })],
    ['the arrow down', event('keydown', { key: 'ArrowDown' })],
    ['space', event('keydown', { key: ' ' })],
    ['End', event('keydown', { key: 'End' })],
  ])('fires on %s', (_, e) => {
    const win = new EventTarget();
    const go = vi.fn();
    onIntent(win, [], go);
    win.dispatchEvent(e);
    expect(go).toHaveBeenCalledOnce();
  });

  it.each([
    ['a wheel turned up', event('wheel', { deltaY: -40 })],
    ['the arrow up', event('keydown', { key: 'ArrowUp' })],
    ['shift and space (up the page)', event('keydown', { key: ' ', shiftKey: true })],
    ['a letter', event('keydown', { key: 'a' })],
    ['the pointer moving', event('pointermove')],
  ])('ignores %s', (_, e) => {
    const win = new EventTarget();
    const go = vi.fn();
    onIntent(win, [], go);
    win.dispatchEvent(e);
    expect(go).not.toHaveBeenCalled();
  });

  it('fires on the pointer or the focus on a door', () => {
    for (const type of ['pointerenter', 'focusin']) {
      const door = new EventTarget();
      const go = vi.fn();
      onIntent(new EventTarget(), [door], go);
      door.dispatchEvent(event(type));
      expect(go).toHaveBeenCalledOnce();
    }
  });

  it('fires once and stops listening', () => {
    const win = new EventTarget();
    const door = new EventTarget();
    const go = vi.fn();
    onIntent(win, [door], go);
    win.dispatchEvent(event('scroll'));
    win.dispatchEvent(event('touchstart'));
    door.dispatchEvent(event('focusin'));
    expect(go).toHaveBeenCalledOnce();
  });

  it('can be stopped without firing', () => {
    const win = new EventTarget();
    const go = vi.fn();
    const stop = onIntent(win, [], go);
    stop();
    win.dispatchEvent(event('scroll'));
    expect(go).not.toHaveBeenCalled();
  });
});
