import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useAboveKeyboard } from '@/layout/useKeyboard';

const WINDOW = 800;
let view: EventTarget & { height: number; offsetTop: number; scale: number };
beforeEach(() => {
  view = Object.assign(new EventTarget(), { height: WINDOW, offsetTop: 0, scale: 1 });
  vi.stubGlobal('visualViewport', view);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(WINDOW);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function change(event: 'resize' | 'scroll', to: Partial<typeof view>) {
  act(() => {
    Object.assign(view, to);
    view.dispatchEvent(new Event(event));
  });
}

test('follows what a keyboard leaves of the window, until it closes', () => {
  const { result } = renderHook(useAboveKeyboard);
  expect(result.current).toBeNull();
  change('resize', { height: 440, offsetTop: 300 });
  expect(result.current).toEqual({ top: 300, height: 440 });
  change('scroll', { offsetTop: 120 });
  expect(result.current).toEqual({ top: 120, height: 440 });
  // An iPhone can forget to take the page back down.
  change('resize', { height: WINDOW, offsetTop: 24 });
  expect(result.current).toBeNull();
});

test('the bars of a browser and zooming in are no keyboard', () => {
  const { result } = renderHook(useAboveKeyboard);
  change('resize', { height: WINDOW - 110 });
  expect(result.current).toBeNull();
  change('resize', { height: WINDOW / 2, scale: 2 });
  expect(result.current).toBeNull();
  // But it can open while someone is zoomed in.
  change('resize', { height: 220 });
  expect(result.current).toEqual({ top: 0, height: 220 });
});

test('a browser that can’t tell has no keyboard', () => {
  vi.stubGlobal('visualViewport', undefined);
  expect(renderHook(useAboveKeyboard).result.current).toBeNull();
});
