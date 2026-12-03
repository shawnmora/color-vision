import { expect, it, vi } from 'vitest';
import { frameTask } from '../src/photo/frame-task.ts';

it('coalesces slider events into one draw using the latest settings', () => {
  let callback: FrameRequestCallback = () => {};
  const request = vi.fn((next: FrameRequestCallback) => { callback = next; return 7; });
  let strength = 10;
  const rendered: number[] = [];
  const task = frameTask(() => rendered.push(strength), request, vi.fn());
  task.request(); strength = 20; task.request(); strength = 80; task.request();
  expect(request).toHaveBeenCalledTimes(1);
  expect(rendered).toEqual([]);
  callback(0); expect(rendered).toEqual([80]);
  strength = 100; task.request(); callback(1);
  expect(rendered).toEqual([80, 100]);
});
it('cancels a pending draw when the image changes or the screen leaves', () => {
  const cancel = vi.fn(), request = vi.fn(() => 42), draw = vi.fn();
  const task = frameTask(draw, request, cancel);
  task.request(); task.cancel(); task.cancel();
  expect(cancel).toHaveBeenCalledExactlyOnceWith(42);
  expect(draw).not.toHaveBeenCalled();
  task.request(); expect(request).toHaveBeenCalledTimes(2);
});
