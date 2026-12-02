import { CameraController, type CameraState, type CameraError } from '../camera/controller.ts';
import { FrameRateMeter, watchVideoFrames } from '../camera/frames.ts';
import { CVD_TYPES, type CvdType } from '../color/cvd.ts';
import { ColorRenderer } from '../gl/renderer.ts';
import { dictionaries, type Language, type TranslationKey } from '../i18n/i18n.ts';

type Mode = 'split' | 'full' | 'hold';
const errorKeys: Record<CameraError, TranslationKey> = {
  denied: 'cameraDenied', missing: 'cameraMissing', busy: 'cameraBusy', security: 'cameraSecurity',
  unsupported: 'cameraUnsupported', playback: 'cameraPlayback', other: 'cameraOther',
};

export function mountSee(root: HTMLElement, initialLanguage: Language) {
  root.innerHTML = `
    <section class="see-screen" aria-labelledby="see-title">
      <header class="see-toolbar">
        <a href="#/" class="see-back" data-i18n="seeBack"></a>
        <h1 id="see-title" class="sr-only" data-i18n="seeTitle"></h1>
        <p id="see-status" class="see-status"></p>
        <button id="camera-toggle" type="button"></button>
      </header>
      <div class="camera-stage" id="camera-stage">
        <div class="camera-image" id="camera-image" hidden>
          <canvas id="camera-canvas" width="1" height="1" role="img"></canvas>
          <div class="split-labels" id="split-labels" aria-hidden="true">
            <span data-i18n="seeOriginal"></span><span data-i18n="seeSimulation"></span>
          </div>
          <div id="split-divider" class="split-divider" role="slider" tabindex="0"
            aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-orientation="horizontal">
            <span class="divider-grip" aria-hidden="true">↔</span>
          </div>
        </div>
        <div id="camera-message" class="camera-message" role="status" aria-live="polite">
          <p id="camera-state"></p>
          <p id="camera-hint"></p>
          <button id="camera-retry" type="button" data-i18n="cameraRetry" hidden></button>
          <p id="camera-photo-note" data-i18n="cameraPhotoNext" hidden></p>
        </div>
      </div>
      <video id="camera-video" class="source-video" autoplay muted playsinline aria-hidden="true"></video>
      <div class="see-controls">
        <fieldset class="mode-controls"><legend data-i18n="seeCompare"></legend>
          <div class="segmented">
            <button type="button" data-mode="split" data-i18n="seeSplit" aria-pressed="true"></button>
            <button type="button" data-mode="full" data-i18n="seeFull" aria-pressed="false"></button>
            <button type="button" data-mode="hold" data-i18n="seeHold" aria-pressed="false"></button>
          </div>
        </fieldset>
        <p id="hold-hint" class="control-hint" data-i18n="seeHoldHint" hidden></p>
        <fieldset class="type-controls"><legend data-i18n="testType"></legend>
          <div class="segmented">
            <button type="button" data-type="protan" aria-pressed="false"><strong data-i18n="testProtan"></strong><span data-i18n="seeProtanHint"></span></button>
            <button type="button" data-type="deutan" aria-pressed="true"><strong data-i18n="testDeutan"></strong><span data-i18n="seeDeutanHint"></span></button>
            <button type="button" data-type="tritan" aria-pressed="false"><strong data-i18n="testTritan"></strong><span data-i18n="seeTritanHint"></span></button>
          </div>
        </fieldset>
        <div class="strength-control">
          <label for="see-strength" data-i18n="testStrength"></label>
          <output id="see-strength-value" for="see-strength">100%</output>
          <input id="see-strength" type="range" min="0" max="100" step="10" value="100" aria-describedby="strength-note" />
          <div class="strength-ends"><span data-i18n="seeOriginal"></span><span data-i18n="seeFullStrength"></span></div>
          <p id="strength-note" class="control-hint"></p>
        </div>
        <details class="camera-details"><summary data-i18n="cameraDetails"></summary>
          <dl><div><dt data-i18n="cameraFps"></dt><dd id="camera-fps">—</dd></div>
            <div><dt data-i18n="cameraResolution"></dt><dd id="camera-resolution">—</dd></div>
            <div><dt data-i18n="cameraOutput"></dt><dd id="camera-output">—</dd></div></dl>
          <p class="control-hint" data-i18n="cameraFpsNote"></p>
        </details>
      </div>
    </section>`;
  const get = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  let canvas = get<HTMLCanvasElement>('camera-canvas');
  const video = get<HTMLVideoElement>('camera-video');
  video.muted = true;
  const image = get('camera-image');
  const stage = get('camera-stage');
  const divider = get('split-divider');
  const strengthInput = get<HTMLInputElement>('see-strength');
  const toggle = get<HTMLButtonElement>('camera-toggle');
  const events = new AbortController();
  const signal = events.signal;
  let language = initialLanguage;
  let type: CvdType = 'deutan';
  let strength = 1;
  let mode: Mode = 'split';
  let split = 0.5;
  let holding = false;
  let disposed = false;
  let hasFrame = false;
  let contextLost = false;
  let renderer: ColorRenderer | undefined;
  let state: CameraState = { kind: 'idle' };
  let graphicsError: TranslationKey | undefined;
  let stopFrames: (() => void) | undefined;
  let fpsTimer: ReturnType<typeof setInterval> | undefined;

  function fitImage(): void {
    if (!video.videoWidth || !video.videoHeight) return;
    const scale = Math.min(stage.clientWidth / video.videoWidth, stage.clientHeight / video.videoHeight);
    image.style.width = video.videoWidth * scale + 'px';
    image.style.height = video.videoHeight * scale + 'px';
  }

  function redraw(): boolean {
    if (!hasFrame || !renderer || contextLost) return false;
    try {
      renderer.render({ type, strength: holding ? 0 : strength, split: mode === 'split' ? split : 0 });
      return true;
    } catch { failedGraphics(); return false; }
  }

  function update(): void {
    const d = dictionaries[language];
    get('see-status').textContent = d.seeApproximation + ' · ' +
      d[type === 'protan' ? 'testProtan' : type === 'deutan' ? 'testDeutan' : 'testTritan'] +
      ' · ' + d.seeStrengthShort + ' ' + Math.round(strength * 100) + '%';
    const liveIntent = state.kind === 'starting' || state.kind === 'live' || state.kind === 'paused';
    toggle.textContent = d[liveIntent ? 'cameraStop' : 'cameraStart'];
    toggle.hidden = !!graphicsError;
    const message = get('camera-message');
    const error = state.kind === 'error';
    const cameraError = state.kind === 'error' ? state.error : undefined;
    const showImage = state.kind === 'live' && hasFrame && !contextLost && !graphicsError;
    image.hidden = !showImage;
    message.hidden = !!showImage;
    let key: TranslationKey = 'cameraStarting';
    if (graphicsError) key = graphicsError;
    else if (contextLost) key = 'cameraContextLost';
    else if (cameraError) key = errorKeys[cameraError];
    else if (state.kind === 'paused') key = 'cameraPaused';
    else if (state.kind === 'stopped') key = 'cameraStopped';
    get('camera-state').textContent = d[key];
    get('camera-hint').textContent = cameraError === 'denied' ? d.cameraPermissionHint : '';
    get('camera-photo-note').hidden = !error && !graphicsError;
    get('camera-retry').hidden = !error && !graphicsError;
    get('strength-note').textContent = d[strength === 0 ? 'seeNoSimulation' : strength === 1 ? 'seeFullSimulation' : 'seePartialSimulation'];
    get('see-strength-value').textContent = Math.round(strength * 100) + '%';
    canvas.setAttribute('aria-label', d.seeView);
    divider.setAttribute('aria-label', d.seeDivider);
    divider.setAttribute('aria-valuenow', String(Math.round(split * 100)));
    divider.style.left = (split * 100) + '%';
    const handleCenter = Math.max(22, Math.min(image.clientWidth - 22, image.clientWidth * split));
    divider.style.setProperty('--handle-shift', (handleCenter - image.clientWidth * split) + 'px');
    divider.hidden = mode !== 'split';
    get('split-labels').hidden = mode !== 'split';
    get('hold-hint').hidden = mode !== 'hold';
    if (mode === 'hold') {
      image.setAttribute('role', 'button');
      image.setAttribute('aria-label', d.seeHoldHint);
      image.setAttribute('aria-pressed', String(holding));
      image.tabIndex = 0;
    } else {
      image.removeAttribute('role');
      image.removeAttribute('aria-label');
      image.removeAttribute('aria-pressed');
      image.removeAttribute('tabindex');
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-type]')) {
      button.setAttribute('aria-pressed', String(button.dataset.type === type));
    }
  }

  function endFrames(): void {
    stopFrames?.();
    stopFrames = undefined;
    if (fpsTimer !== undefined) clearInterval(fpsTimer);
    fpsTimer = undefined;
    get('camera-fps').textContent = '—';
    hasFrame = false;
    holding = false;
  }

  function failedGraphics(): void {
    graphicsError = 'cameraRenderError';
    controller.stop();
    update();
  }

  function beginFrames(): void {
    endFrames();
    const meter = new FrameRateMeter(performance.now());
    let measurable = false;
    stopFrames = watchVideoFrames(video, (countable) => {
      if (disposed || document.hidden || !renderer || contextLost) return;
      try {
        const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(1, Math.round(video.videoWidth * scale));
        const height = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== width || canvas.height !== height) {
          renderer.resize(width, height);
          fitImage();
        }
        renderer.uploadSource(video);
        const first = !hasFrame;
        hasFrame = true;
        if (!redraw()) return;
        if (countable) { meter.frame(); measurable = true; }
        if (first) update();
        get('camera-resolution').textContent = video.videoWidth + ' × ' + video.videoHeight;
        get('camera-output').textContent = width + ' × ' + height;
      } catch { failedGraphics(); }
    });
    fpsTimer = setInterval(() => {
      const rate = meter.sample(performance.now());
      get('camera-fps').textContent = measurable ? rate.toFixed(1) : dictionaries[language].cameraFpsUnavailable;
    }, 1000);
  }

  function initializeRenderer(): boolean {
    if (renderer) {
      renderer.dispose();
      const replacement = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(replacement);
      canvas = replacement;
    }
    renderer = undefined;
    graphicsError = undefined;
    contextLost = false;
    try {
      renderer = new ColorRenderer(canvas, (context) => {
        if (disposed) return;
        contextLost = context === 'lost';
        hasFrame = false;
        if (context === 'error') failedGraphics();
        else update(); // A restored video texture is supplied by the next source frame.
      });
      return true;
    } catch {
      graphicsError = 'cameraWebGl';
      update();
      return false;
    }
  }

  const controller = new CameraController({ video, onState(next) {
    state = next;
    if (next.kind === 'live') beginFrames();
    else endFrames();
    update();
  } });

  toggle.addEventListener('click', () => {
    if (state.kind === 'starting' || state.kind === 'live' || state.kind === 'paused') controller.stop();
    else void controller.start();
  }, { signal });
  get('camera-retry').addEventListener('click', () => {
    if (graphicsError && !initializeRenderer()) return;
    void controller.start();
  }, { signal });
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-type]')) {
    button.addEventListener('click', () => {
      if (CVD_TYPES.includes(button.dataset.type as CvdType)) type = button.dataset.type as CvdType;
      update(); redraw();
    }, { signal });
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    button.addEventListener('click', () => {
      mode = button.dataset.mode as Mode;
      holding = false;
      update(); redraw();
    }, { signal });
  }
  strengthInput.addEventListener('input', () => {
    strength = Number(strengthInput.value) / 100;
    update(); redraw();
  }, { signal });

  let dragging: number | undefined;
  function moveDivider(event: PointerEvent): void {
    const bounds = image.getBoundingClientRect();
    split = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    update(); redraw();
  }
  divider.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    dragging = event.pointerId;
    divider.setPointerCapture(event.pointerId);
    moveDivider(event);
  }, { signal });
  divider.addEventListener('pointermove', (event) => {
    if (dragging === event.pointerId) moveDivider(event);
  }, { signal });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    divider.addEventListener(name, () => { dragging = undefined; }, { signal });
  }
  divider.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    split = event.key === 'Home' ? 0 : event.key === 'End' ? 1 :
      Math.max(0, Math.min(1, split + (event.key === 'ArrowLeft' ? -0.05 : 0.05)));
    update(); redraw();
  }, { signal });

  function releaseHold(): void { holding = false; update(); redraw(); }
  image.addEventListener('pointerdown', (event) => {
    if (mode !== 'hold' || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    image.focus();
    image.setPointerCapture(event.pointerId);
    holding = true; update(); redraw();
  }, { signal });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'] as const) {
    image.addEventListener(name, releaseHold, { signal });
  }
  image.addEventListener('keydown', (event) => {
    if (mode !== 'hold' || ![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault(); holding = true; update(); redraw();
  }, { signal });
  image.addEventListener('keyup', (event) => {
    if (mode === 'hold' && [' ', 'Enter'].includes(event.key)) { event.preventDefault(); releaseHold(); }
  }, { signal });

  const observer = new ResizeObserver(() => { fitImage(); update(); });
  observer.observe(stage);
  observer.observe(image);
  video.addEventListener('resize', fitImage, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) controller.hide(); else controller.show();
  }, { signal });
  window.addEventListener('pagehide', () => controller.hide(), { signal });
  window.addEventListener('pageshow', () => controller.show(), { signal });
  window.addEventListener('blur', releaseHold, { signal });
  update();
  if (initializeRenderer()) void controller.start();

  return {
    setLanguage(next: Language) { language = next; update(); },
    dispose() {
      disposed = true;
      events.abort();
      observer.disconnect();
      controller.dispose();
      endFrames();
      renderer?.dispose();
    },
  };
}
