export type CameraError = 'denied' | 'missing' | 'busy' | 'ended' | 'security' | 'unsupported' | 'playback' | 'other';
export type CameraState =
  | { kind: 'idle' | 'starting' | 'live' | 'paused' | 'stopped' | 'disposed' }
  | { kind: 'error'; error: CameraError };

export const cameraConstraints: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 },
    frameRate: { ideal: 30 },
  },
};

interface CameraOptions {
  video: Pick<HTMLVideoElement, 'srcObject' | 'play'>;
  onState(state: CameraState): void;
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  isVisible?: () => boolean;
}

function errorCode(error: unknown): CameraError {
  const name = error && typeof error === 'object' && 'name' in error ? error.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'missing';
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'busy';
  if (name === 'SecurityError') return 'security';
  if (name === 'NotSupportedError') return 'unsupported';
  return 'other';
}

async function requestCamera(constraints: MediaStreamConstraints): Promise<MediaStream> {
  if (!globalThis.isSecureContext) throw { name: 'SecurityError' };
  if (!navigator.mediaDevices?.getUserMedia) throw { name: 'NotSupportedError' };
  return navigator.mediaDevices.getUserMedia(constraints);
}

/** Owns all streams, including late permission responses after navigation or suspension. */
export class CameraController {
  private stream?: MediaStream;
  private state: CameraState = { kind: 'idle' };
  private generation = 0;
  private wantsCamera = false;
  private resumeOnVisible = false;
  private automaticRestartUsed = false;
  private pending?: Promise<void>;
  private readonly getUserMedia;
  private readonly isVisible;

  constructor(private readonly options: CameraOptions) {
    this.getUserMedia = options.getUserMedia ?? requestCamera;
    this.isVisible = options.isVisible ?? (() => !document.hidden);
  }

  private publish(state: CameraState): void {
    this.state = state;
    this.options.onState(state);
  }

  private release(): void {
    const stream = this.stream;
    this.stream = undefined;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.removeEventListener('ended', this.ended);
        track.stop();
      }
      if (this.options.video.srcObject === stream) this.options.video.srcObject = null;
    }
  }

  private ended = (): void => {
    if (!this.wantsCamera || this.state.kind === 'disposed') return;
    ++this.generation;
    this.release();
    if (!this.isVisible()) { this.hide(); return; }
    if (this.automaticRestartUsed) {
      this.wantsCamera = false;
      this.publish({ kind: 'error', error: 'ended' });
      return;
    }
    this.automaticRestartUsed = true;
    void this.request();
  };

  /** Manual start/retry resets the single unexpected-track-end retry budget. */
  start(): Promise<void> {
    if (this.state.kind === 'disposed') return Promise.resolve();
    if (this.state.kind === 'starting') return this.pending ?? Promise.resolve();
    if (this.state.kind === 'live') return Promise.resolve();
    this.wantsCamera = true;
    this.automaticRestartUsed = false;
    if (!this.isVisible()) {
      this.resumeOnVisible = true;
      this.publish({ kind: 'paused' });
      return Promise.resolve();
    }
    return this.request();
  }

  private request(): Promise<void> {
    const active = ++this.generation;
    this.release();
    this.publish({ kind: 'starting' });
    const task = this.acquire(active);
    this.pending = task;
    return task;
  }

  private async acquire(active: number): Promise<void> {
    let stream: MediaStream | undefined;
    let playing = false;
    try {
      stream = await this.getUserMedia(cameraConstraints);
      if (active !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      for (const track of stream.getTracks()) track.addEventListener('ended', this.ended);
      this.options.video.srcObject = stream;
      playing = true;
      await this.options.video.play();
      if (active !== this.generation) return;
      if (!stream.getVideoTracks().some((track) => track.readyState === 'live')) {
        this.ended();
        return;
      }
      this.publish({ kind: 'live' });
    } catch (error) {
      if (active !== this.generation) return;
      this.release();
      this.wantsCamera = false;
      this.resumeOnVisible = false;
      this.publish({ kind: 'error', error: playing ? 'playback' : errorCode(error) });
    }
  }

  hide(): void {
    if (this.state.kind === 'disposed') return;
    this.resumeOnVisible ||= this.wantsCamera &&
      (this.state.kind === 'live' || this.state.kind === 'starting');
    ++this.generation;
    this.release();
    if (this.resumeOnVisible) this.publish({ kind: 'paused' });
  }

  show(): void {
    if (!this.resumeOnVisible || !this.isVisible() || this.state.kind === 'disposed') return;
    this.resumeOnVisible = false;
    void this.request();
  }

  stop(): void {
    if (this.state.kind === 'disposed') return;
    this.wantsCamera = false;
    this.resumeOnVisible = false;
    ++this.generation;
    this.release();
    this.publish({ kind: 'stopped' });
  }

  dispose(): void {
    if (this.state.kind === 'disposed') return;
    this.stop();
    this.publish({ kind: 'disposed' });
  }
}
