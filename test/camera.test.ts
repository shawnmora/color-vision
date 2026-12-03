import { describe, expect, it, vi } from 'vitest';
import { CameraController, cameraConstraints, type CameraState } from '../src/camera/controller.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function makeStream() {
  const track = Object.assign(new EventTarget(), {
    readyState: 'live', stop: vi.fn(() => { track.readyState = 'ended'; }),
  });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  return { stream, track, end() { track.readyState = 'ended'; track.dispatchEvent(new Event('ended')); } };
}
function setup() {
  const streams: ReturnType<typeof makeStream>[] = [];
  const request = vi.fn<(constraints: MediaStreamConstraints) => Promise<MediaStream>>(async () => {
    const item = makeStream(); streams.push(item); return item.stream;
  });
  const video = { srcObject: null as HTMLVideoElement['srcObject'], play: vi.fn(async () => {}) };
  let visible = true;
  const states: CameraState[] = [];
  const controller = new CameraController({ video, getUserMedia: request,
    isVisible: () => visible, onState: (state) => states.push(state) });
  return { controller, video, streams, states, request,
    setVisible(value: boolean) { visible = value; }, state: () => states[states.length - 1] };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };

describe('camera lifecycle and ownership', () => {
  it('requests the rear 720p camera without audio and starts muted-video playback', async () => {
    const s = setup(); await s.controller.start();
    expect(s.request).toHaveBeenCalledWith(cameraConstraints);
    expect(cameraConstraints).toEqual({ audio: false, video: { facingMode: 'environment',
      width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    expect(s.state()).toEqual({ kind: 'live' });
    expect(s.video.srcObject).toBe(s.streams[0].stream);
    s.controller.dispose();
    expect(s.streams[0].track.stop).toHaveBeenCalledOnce();
    expect(s.video.srcObject).toBeNull();
  });
  it('coalesces repeated starts and does not request another live stream', async () => {
    const s = setup(); const first = s.controller.start(); const second = s.controller.start();
    await Promise.all([first, second]); await s.controller.start();
    expect(s.request).toHaveBeenCalledOnce(); s.controller.dispose();
  });
  it.each([
    ['NotAllowedError', 'denied'], ['NotFoundError', 'missing'], ['NotReadableError', 'busy'],
    ['SecurityError', 'security'], ['NotSupportedError', 'unsupported'], ['UnknownError', 'other'],
  ])('maps %s without prompting again on hide/show', async (name, error) => {
    const s = setup(); s.request.mockRejectedValue({ name });
    await s.controller.start();
    expect(s.state()).toEqual({ kind: 'error', error });
    s.controller.hide(); s.controller.show(); await flush();
    expect(s.request).toHaveBeenCalledOnce(); s.controller.dispose();
  });
  it('allows an explicit retry after denial', async () => {
    const s = setup(); s.request.mockRejectedValueOnce({ name: 'NotAllowedError' });
    await s.controller.start(); await s.controller.start();
    expect(s.state()).toEqual({ kind: 'live' }); s.controller.dispose();
  });
  it('releases the stream if video playback fails', async () => {
    const s = setup(); s.video.play.mockRejectedValue(new Error('play failed'));
    await s.controller.start();
    expect(s.state()).toEqual({ kind: 'error', error: 'playback' });
    expect(s.streams[0].track.stop).toHaveBeenCalledOnce();
    expect(s.video.srcObject).toBeNull(); s.controller.dispose();
  });
  it('stops every track on hide, then resumes once across duplicate visibility/page events', async () => {
    const s = setup(); await s.controller.start();
    s.setVisible(false); s.controller.hide(); s.controller.hide();
    expect(s.streams[0].track.stop).toHaveBeenCalledOnce();
    expect(s.state()).toEqual({ kind: 'paused' });
    s.controller.show(); expect(s.request).toHaveBeenCalledTimes(1);
    s.setVisible(true); s.controller.show(); s.controller.show(); await flush();
    expect(s.request).toHaveBeenCalledTimes(2);
    expect(s.state()).toEqual({ kind: 'live' }); s.controller.dispose();
  });
  it('does not request while initially hidden', async () => {
    const s = setup(); s.setVisible(false); await s.controller.start();
    expect(s.request).not.toHaveBeenCalled();
    s.setVisible(true); s.controller.show(); await flush();
    expect(s.state()).toEqual({ kind: 'live' }); s.controller.dispose();
  });
  it('shows a failure after one visible-resume request, without looping', async () => {
    const s = setup(); await s.controller.start(); s.controller.hide();
    s.request.mockRejectedValue({ name: 'NotReadableError' });
    s.controller.show(); await flush(); s.controller.show();
    expect(s.request).toHaveBeenCalledTimes(2);
    expect(s.state()).toEqual({ kind: 'error', error: 'busy' }); s.controller.dispose();
  });
  it('restarts an unexpectedly ended track only once until manual retry', async () => {
    const s = setup(); await s.controller.start(); s.streams[0].end(); await flush();
    expect(s.state()).toEqual({ kind: 'live' });
    s.streams[1].end(); await flush();
    expect(s.request).toHaveBeenCalledTimes(2);
    expect(s.state()).toEqual({ kind: 'error', error: 'ended' });
    await s.controller.start(); s.streams[2].end(); await flush();
    expect(s.request).toHaveBeenCalledTimes(4); s.controller.dispose();
  });
  it('manual stop removes listeners, releases the camera and disables auto-resume', async () => {
    const s = setup(); await s.controller.start(); s.controller.stop();
    s.streams[0].end(); s.controller.hide(); s.controller.show(); await flush();
    expect(s.request).toHaveBeenCalledOnce(); expect(s.state()).toEqual({ kind: 'stopped' });
    s.controller.dispose();
  });
  it.each(['stop', 'hide', 'dispose'] as const)('stops a late permission response after %s', async (action) => {
    const s = setup(); const pending = deferred<MediaStream>();
    s.request.mockReturnValue(pending.promise);
    const task = s.controller.start(); s.controller[action]();
    const late = makeStream(); pending.resolve(late.stream); await task;
    expect(late.track.stop).toHaveBeenCalledOnce(); expect(s.video.srcObject).toBeNull();
    expect(s.video.play).not.toHaveBeenCalled(); s.controller.dispose();
  });
  it('a stale response cannot clear or stop a newer live stream', async () => {
    const s = setup(); const old = deferred<MediaStream>(); s.request.mockReturnValueOnce(old.promise);
    const pending = s.controller.start(); s.controller.hide(); s.controller.show(); await flush();
    const live = s.streams[0]; const late = makeStream(); old.resolve(late.stream); await pending;
    expect(s.video.srcObject).toBe(live.stream); expect(live.track.stop).not.toHaveBeenCalled();
    expect(late.track.stop).toHaveBeenCalledOnce(); s.controller.dispose();
  });
  it('stops during pending playback and ignores its later completion', async () => {
    const s = setup(); const playback = deferred<void>(); s.video.play.mockReturnValue(playback.promise);
    const pending = s.controller.start(); await flush(); s.controller.dispose();
    playback.resolve(); await pending;
    expect(s.state()).toEqual({ kind: 'disposed' });
    expect(s.streams[0].track.stop).toHaveBeenCalledOnce(); expect(s.video.srcObject).toBeNull();
    await s.controller.start(); expect(s.request).toHaveBeenCalledOnce();
  });
});
