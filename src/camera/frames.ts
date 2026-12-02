/** Counts successfully processed, distinct source frames, never control redraws. */
export class FrameRateMeter {
  private frames = 0;
  constructor(private start: number) {}
  frame(): void { this.frames++; }
  sample(now: number): number {
    const elapsed = now - this.start;
    const rate = elapsed > 0 ? this.frames * 1000 / elapsed : 0;
    this.frames = 0;
    this.start = now;
    return rate;
  }
}

interface FrameSource {
  currentTime: number;
  readyState: number;
  requestVideoFrameCallback?: HTMLVideoElement['requestVideoFrameCallback'];
  cancelVideoFrameCallback?: HTMLVideoElement['cancelVideoFrameCallback'];
  getVideoPlaybackQuality?: HTMLVideoElement['getVideoPlaybackQuality'];
}
interface AnimationClock {
  request(callback: FrameRequestCallback): number;
  cancel(id: number): void;
}

/** rVFC follows decoded video, with a deduplicated playback-clock fallback. */
export function watchVideoFrames(
  video: FrameSource, onFrame: () => void,
  clock: AnimationClock = { request: requestAnimationFrame, cancel: cancelAnimationFrame },
): () => void {
  let stopped = false;
  let id = 0;
  let previous: number | undefined;
  const native = !!video.requestVideoFrameCallback && !!video.cancelVideoFrameCallback;
  function schedule(): void {
    if (stopped) return;
    if (native) id = video.requestVideoFrameCallback!((_now, metadata) => {
      if (stopped) return;
      accept(metadata.presentedFrames);
      schedule();
    });
    else id = clock.request(() => {
      if (stopped) return;
      const count = video.getVideoPlaybackQuality?.().totalVideoFrames;
      accept(count && count > 0 ? count : video.currentTime);
      schedule();
    });
  }
  function accept(value: number): void {
    if (video.readyState < 2 || value === previous) return;
    previous = value;
    onFrame();
  }
  schedule();
  return () => {
    stopped = true;
    if (native) video.cancelVideoFrameCallback!(id);
    else clock.cancel(id);
  };
}
