import { describe, expect, it, vi } from 'vitest';
import { FrameRateMeter, watchVideoFrames } from '../src/camera/frames.ts';

describe('source frame scheduling', () => {
  it('uses video frame callbacks, deduplicates presented frames and cancels on stop', () => {
    let callback: VideoFrameRequestCallback = () => {};
    const request = vi.fn((next: VideoFrameRequestCallback) => { callback = next; return 7; });
    const cancel = vi.fn(); const draw = vi.fn();
    const stop = watchVideoFrames({ currentTime: 0, readyState: 2,
      requestVideoFrameCallback: request, cancelVideoFrameCallback: cancel }, draw,
    { request: () => { throw new Error('Must not schedule rAF.'); }, cancel: vi.fn() });
    const frame = (presentedFrames: number) => callback(0, { presentedFrames } as VideoFrameCallbackMetadata);
    frame(1); frame(1); frame(3);
    expect(draw).toHaveBeenCalledTimes(2);
    expect(draw).toHaveBeenNthCalledWith(1, true);
    stop(); frame(4); expect(draw).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledWith(7);
  });
  it('fallback counts unique decoded frames rather than animation ticks', () => {
    let callback: FrameRequestCallback = () => {};
    const cancel = vi.fn(); const draw = vi.fn(); let frames = 1;
    const video = { currentTime: 0, readyState: 2,
      getVideoPlaybackQuality: () => ({ totalVideoFrames: frames }) as VideoPlaybackQuality };
    const stop = watchVideoFrames(video, draw, {
      request: (next) => { callback = next; return 8; }, cancel,
    });
    callback(0); callback(16); callback(32); frames = 2; callback(48);
    expect(draw).toHaveBeenCalledTimes(2); stop(); expect(cancel).toHaveBeenCalledWith(8);
    expect(draw).toHaveBeenNthCalledWith(1, true);
    callback(64); expect(draw).toHaveBeenCalledTimes(2);
  });
  it('falls back to media time and ignores unavailable video', () => {
    let callback: FrameRequestCallback = () => {}; const draw = vi.fn();
    const video = { currentTime: 0, readyState: 1 };
    const stop = watchVideoFrames(video, draw, { request: (next) => { callback = next; return 1; }, cancel: vi.fn() });
    callback(0); expect(draw).not.toHaveBeenCalled(); video.readyState = 2;
    callback(1); callback(2); video.currentTime = 0.1; callback(3);
    expect(draw).toHaveBeenCalledTimes(2); stop();
    expect(draw).toHaveBeenNthCalledWith(1, false);
  });
  it('reports the processed rate and drops to zero when frames stop arriving', () => {
    const meter = new FrameRateMeter(100);
    for (let i = 0; i < 30; i++) meter.frame();
    expect(meter.sample(1100)).toBe(30);
    expect(meter.sample(2100)).toBe(0);
    meter.frame(); expect(meter.sample(2600)).toBe(2);
  });
});
