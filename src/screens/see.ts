import { CameraController, type CameraState, type CameraError } from '../camera/controller.ts';
import { FrameRateMeter, watchVideoFrames } from '../camera/frames.ts';
import { CVD_TYPES, type CvdType } from '../color/cvd.ts';
import { ColorRenderer } from '../gl/renderer.ts';
import { dictionaries, type Language, type TranslationKey } from '../i18n/i18n.ts';
import { decodePhoto, CPU_MAX_DIMENSION, type StillImage } from '../photo/decode.ts';
import { CpuImageRenderer } from '../photo/cpu-renderer.ts';
import { frameTask } from '../photo/frame-task.ts';
import { applyInitialView, readSettings, saveSettings, type CompareMode } from '../settings/view.ts';
import { sharePayload, shareView } from '../settings/share.ts';

const errorKeys: Record<CameraError, TranslationKey> = {
  denied: 'cameraDenied', missing: 'cameraMissing', busy: 'cameraBusy', security: 'cameraSecurity',
  unsupported: 'cameraUnsupported', playback: 'cameraPlayback', other: 'cameraOther',
  ended: 'cameraUnexpected',
};

export function mountSee(root: HTMLElement, initialLanguage: Language) {
  root.innerHTML = `
    <section class="see-screen" aria-labelledby="see-title">
      <header class="see-toolbar">
        <a href="#/" class="see-back" data-i18n="seeBack"></a>
        <h1 id="see-title" class="sr-only" data-i18n="seeTitle"></h1>
        <p id="see-status" class="see-status"></p>
        <button id="see-fullscreen" type="button" aria-pressed="false" hidden></button>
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
          <button id="camera-photo" type="button" data-i18n="seeUsePhoto" hidden></button>
        </div>
      </div>
      <video id="camera-video" class="source-video" autoplay muted playsinline aria-hidden="true"></video>
      <div class="see-controls">
        <p id="fullscreen-note" class="control-hint" role="status" aria-live="polite" hidden></p>
        <div class="source-controls">
          <button id="freeze-toggle" type="button" data-i18n="seeFreeze" disabled></button>
          <button id="photo-choose" type="button" data-i18n="seeUsePhoto"></button>
          <button id="camera-back" type="button" data-i18n="seeBackCamera" hidden></button>
          <button id="share-view" type="button" data-i18n="shareView"></button>
          <input id="photo-file" type="file" accept="image/*" hidden />
        </div>
        <p id="share-note" class="control-hint" role="status" aria-live="polite" hidden></p>
        <label id="share-manual" class="manual-link" hidden><span data-i18n="shareLink"></span>
          <input id="share-url" type="text" readonly />
        </label>
        <p id="link-note" class="control-hint" role="status" hidden></p>
        <p id="source-note" class="control-hint" role="status" aria-live="polite" hidden></p>
        <p class="control-hint" data-i18n="seePhotoPrivacy"></p>
        <fieldset class="mode-controls"><legend data-i18n="seeCompare"></legend>
          <div class="segmented">
            <button type="button" data-mode="split" data-i18n="seeSplit" aria-pressed="true"></button>
            <button type="button" data-mode="full" data-i18n="seeFull" aria-pressed="false"></button>
            <button type="button" data-mode="original" data-i18n="seeOriginal" aria-pressed="false"></button>
          </div>
        </fieldset>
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
  const screen = root.querySelector<HTMLElement>('.see-screen')!;
  let canvas = get<HTMLCanvasElement>('camera-canvas');
  const video = get<HTMLVideoElement>('camera-video');
  video.muted = true;
  const image = get('camera-image');
  const stage = get('camera-stage');
  const divider = get('split-divider');
  const strengthInput = get<HTMLInputElement>('see-strength');
  const toggle = get<HTMLButtonElement>('camera-toggle');
  const fullscreenButton = get<HTMLButtonElement>('see-fullscreen');
  const freezeButton = get<HTMLButtonElement>('freeze-toggle');
  const photoInput = get<HTMLInputElement>('photo-file');
  const events = new AbortController();
  const signal = events.signal;
  let language = initialLanguage;
  const initial = applyInitialView(location.hash, readSettings());
  let showNewerNote = initial.newer;
  let type: CvdType = initial.settings.type;
  let strength = initial.settings.strength / 100;
  let mode: CompareMode = initial.settings.mode;
  strengthInput.value = String(initial.settings.strength);
  let split = 0.5;
  let disposed = false;
  let hasFrame = false;
  let contextLost = false;
  let renderer: ColorRenderer | undefined;
  let state: CameraState = { kind: 'idle' };
  let graphicsError: TranslationKey | undefined;
  let stopFrames: (() => void) | undefined;
  let fpsTimer: ReturnType<typeof setInterval> | undefined;
  let fullscreenPending = false;
  let fullscreenFailed = false;
  let sourceKind: 'camera' | 'frozen' | 'photo' = 'camera';
  let still: StillImage | undefined;
  let cpu: CpuImageRenderer | undefined;
  let photoLoading = false;
  let photoAttempt = false;
  let photoGeneration = 0;
  let notice: TranslationKey | undefined;
  let liveRenderingAvailable = false;
  let sharing = false;
  let shareNotice: TranslationKey | undefined;
  const queuedDraw = frameTask(() => { if (!disposed) redraw(); });

  function drawControls(): void {
    if (cpu && still) queuedDraw.request();
    else redraw();
  }

  function changedSettings(): void {
    showNewerNote = false;
    saveSettings({ type, strength: Math.round(strength * 100), mode });
    shareNotice = undefined;
    get('share-manual').hidden = true;
    update();
    drawControls();
  }

  async function shareCurrentView(): Promise<void> {
    if (sharing) return;
    sharing = true;
    shareNotice = undefined;
    get('share-manual').hidden = true;
    const data = sharePayload(location.href, { type, strength: Math.round(strength * 100), mode }, language);
    update();
    const result = await shareView(data, {
      share: typeof navigator.share === 'function' ? value => navigator.share(value) : undefined,
      copy: url => navigator.clipboard.writeText(url),
    });
    if (disposed) return;
    sharing = false;
    shareNotice = result === 'copied' ? 'shareCopied' : result === 'manual' ? 'shareManual' : undefined;
    get('share-manual').hidden = result !== 'manual';
    if (result === 'manual') get<HTMLInputElement>('share-url').value = data.url!;
    update();
  }

  function replaceCanvas(): void {
    const replacement = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(replacement);
    canvas = replacement;
  }

  function layoutImage(): void {
    const width = stage.clientWidth, height = stage.clientHeight;
    let frameWidth = width, frameHeight = height;
    const sourceWidth = still?.width ?? video.videoWidth;
    const sourceHeight = still?.height ?? video.videoHeight;
    if (matchMedia('(orientation: landscape)').matches && sourceWidth && sourceHeight) {
      const scale = Math.min(width / sourceWidth, height / sourceHeight);
      frameWidth = sourceWidth * scale;
      frameHeight = sourceHeight * scale;
    }
    // The overlay and shader share this box, excluding any contain letterboxing.
    image.style.width = frameWidth + 'px';
    image.style.height = frameHeight + 'px';
  }

  function updateFullscreen(): void {
    const supported = document.fullscreenEnabled && typeof screen.requestFullscreen === 'function' &&
      typeof document.exitFullscreen === 'function';
    const active = document.fullscreenElement === screen;
    fullscreenButton.hidden = !supported;
    fullscreenButton.disabled = fullscreenPending;
    fullscreenButton.textContent = dictionaries[language][active ? 'seeExitFullscreen' : 'seeFullscreen'];
    fullscreenButton.setAttribute('aria-pressed', String(active));
    get('fullscreen-note').hidden = !fullscreenFailed;
    get('fullscreen-note').textContent = fullscreenFailed ? dictionaries[language].seeFullscreenError : '';
  }

  async function toggleFullscreen(): Promise<void> {
    if (fullscreenPending || disposed) return;
    fullscreenPending = true;
    fullscreenFailed = false;
    updateFullscreen();
    try {
      if (document.fullscreenElement === screen) await document.exitFullscreen();
      else {
        await screen.requestFullscreen({ navigationUI: 'hide' });
        if (disposed && document.fullscreenElement === screen) await document.exitFullscreen();
      }
    } catch { if (!disposed) fullscreenFailed = true; }
    finally {
      fullscreenPending = false;
      if (!disposed) { updateFullscreen(); layoutImage(); }
    }
  }

  function redraw(): boolean {
    if (!hasFrame || contextLost) return false;
    try {
      const appliedStrength = mode === 'original' ? 0 : strength;
      const appliedSplit = mode === 'split' ? split : 0;
      if (cpu && still) cpu.render(type, appliedStrength, appliedSplit);
      else if (renderer) renderer.render({ type, strength: appliedStrength, split: appliedSplit });
      else return false;
      return true;
    } catch {
      if (still && !cpu) {
        try { useCpu(); return true; } catch { /* Show the graphics error below. */ }
      }
      failedGraphics(); return false;
    }
  }

  function useCpu(): void {
    if (!still) throw new Error('No still image.');
    renderer?.dispose(); renderer = undefined;
    cpu?.dispose(); cpu = undefined;
    replaceCanvas();
    cpu = new CpuImageRenderer(canvas);
    cpu.setImage(still);
    contextLost = false;
    graphicsError = undefined;
    hasFrame = true;
    cpu.render(type, mode === 'original' ? 0 : strength, mode === 'split' ? split : 0);
  }

  function presentStill(): void {
    if (!still) return;
    if (renderer && !contextLost) {
      try {
        renderer.resize(still.width, still.height);
        renderer.uploadPixels(still.pixels, still.width, still.height);
        hasFrame = true;
        redraw();
      } catch { useCpu(); }
    } else useCpu();
    get('camera-output').textContent = still.width + ' × ' + still.height;
    update();
  }

  function update(): void {
    layoutImage();
    updateFullscreen();
    const d = dictionaries[language];
    get<HTMLButtonElement>('share-view').disabled = sharing;
    get('share-note').hidden = !shareNotice;
    get('share-note').textContent = shareNotice ? d[shareNotice] : '';
    get('link-note').hidden = !showNewerNote;
    get('link-note').textContent = showNewerNote ? d.shareNewer : '';
    const viewStatus = mode === 'original' ? d.seeOriginalStatus : d.seeApproximation + ' · ' +
      d[type === 'protan' ? 'testProtan' : type === 'deutan' ? 'testDeutan' : 'testTritan'] +
      ' · ' + d.seeStrengthShort + ' ' + Math.round(strength * 100) + '%';
    const sourceLabel = photoLoading && !still ? d.seePhotoLoading : sourceKind === 'frozen' ? d.seeFrozen : sourceKind === 'photo' ? d.seePhoto : '';
    get('see-status').textContent = (sourceLabel ? sourceLabel + ' · ' : '') + viewStatus;
    const liveIntent = state.kind === 'starting' || state.kind === 'live' || state.kind === 'paused';
    toggle.textContent = d[liveIntent ? 'cameraStop' : 'cameraStart'];
    toggle.hidden = !!graphicsError || sourceKind !== 'camera' || photoLoading;
    freezeButton.textContent = d[sourceKind === 'frozen' ? 'seeResume' : 'seeFreeze'];
    freezeButton.hidden = sourceKind === 'photo';
    freezeButton.disabled = photoLoading || (sourceKind !== 'frozen' &&
      (state.kind !== 'live' || !hasFrame || contextLost || !renderer));
    get('camera-back').hidden = !liveRenderingAvailable || (!photoAttempt && sourceKind !== 'photo');
    photoInput.setAttribute('aria-label', d.seeUsePhoto);
    const note = still ? notice ?? (photoLoading ? 'seePhotoLoading' : undefined) :
      notice === 'seePhotoDecodeError' ? undefined : notice;
    get('source-note').hidden = !note;
    get('source-note').textContent = note ? d[note] : '';
    const message = get('camera-message');
    const error = state.kind === 'error';
    const cameraError = state.kind === 'error' ? state.error : undefined;
    const showImage = (sourceKind !== 'camera' && !!still || state.kind === 'live') && hasFrame && !contextLost && !graphicsError;
    image.hidden = !showImage;
    message.hidden = !!showImage;
    let key: TranslationKey = 'cameraStarting';
    if (graphicsError) key = graphicsError;
    else if (contextLost) key = 'cameraContextLost';
    else if (cameraError) key = errorKeys[cameraError];
    else if (state.kind === 'paused') key = 'cameraPaused';
    else if (state.kind === 'stopped') key = 'cameraStopped';
    if (photoLoading && !still) key = 'seePhotoLoading';
    else if (notice === 'seePhotoDecodeError' && !still) key = notice;
    get('camera-state').textContent = d[key];
    get('camera-hint').textContent = cameraError === 'denied' ? d.cameraPermissionHint : '';
    get('camera-photo').hidden = photoLoading || (!error && !graphicsError && notice !== 'seePhotoDecodeError');
    get('camera-retry').hidden = photoLoading || (!error && !graphicsError);
    get('strength-note').textContent = d[strength === 0 ? 'seeNoSimulation' : strength === 1 ? 'seeFullSimulation' : 'seePartialSimulation'];
    get('see-strength-value').textContent = Math.round(strength * 100) + '%';
    canvas.setAttribute('aria-label', get('see-status').textContent ?? d.seeView);
    divider.setAttribute('aria-label', d.seeDivider);
    divider.setAttribute('aria-valuenow', String(Math.round(split * 100)));
    divider.style.left = (split * 100) + '%';
    const handleCenter = Math.max(22, Math.min(image.clientWidth - 22, image.clientWidth * split));
    divider.style.setProperty('--handle-shift', (handleCenter - image.clientWidth * split) + 'px');
    divider.hidden = mode !== 'split';
    get('split-labels').hidden = mode !== 'split';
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
    hasFrame = !!still && sourceKind !== 'camera';
  }

  function failedGraphics(): void {
    graphicsError = 'cameraRenderError';
    controller.stop();
    hasFrame = false;
    update();
  }

  function beginFrames(): void {
    endFrames();
    const meter = new FrameRateMeter(performance.now());
    let measurable = false;
    stopFrames = watchVideoFrames(video, (countable) => {
      if (disposed || document.hidden || !renderer || contextLost || sourceKind !== 'camera' || photoLoading) return;
      try {
        const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(1, Math.round(video.videoWidth * scale));
        const height = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== width || canvas.height !== height) {
          renderer.resize(width, height);
          layoutImage();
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
    if (renderer || cpu) {
      renderer?.dispose();
      cpu?.dispose(); cpu = undefined;
      replaceCanvas();
    }
    renderer = undefined;
    graphicsError = undefined;
    contextLost = false;
    try {
      renderer = new ColorRenderer(canvas, (context) => {
        if (disposed) return;
        contextLost = context === 'lost';
        hasFrame = false;
        if (context === 'lost' && still) {
          try { useCpu(); update(); } catch { failedGraphics(); }
        } else if (context !== 'lost' && still) {
          try { presentStill(); } catch { failedGraphics(); }
        } else if (context === 'error') failedGraphics();
        else update(); // A restored live texture is supplied by the next source frame.
      });
      liveRenderingAvailable = true;
      return true;
    } catch {
      liveRenderingAvailable = false;
      graphicsError = 'cameraWebGl';
      update();
      return false;
    }
  }

  function startCamera(): void {
    queuedDraw.cancel();
    photoGeneration++;
    photoLoading = false;
    photoAttempt = false;
    notice = undefined;
    controller.stop();
    sourceKind = 'camera';
    still = undefined;
    hasFrame = false;
    renderer?.clearSource();
    if ((!renderer || cpu || contextLost || graphicsError) && !initializeRenderer()) return;
    update();
    void controller.start();
  }

  function freezeView(): void {
    if (sourceKind === 'frozen') { startCamera(); return; }
    if (!renderer || !hasFrame || contextLost || state.kind !== 'live' || photoLoading) return;
    try {
      const pixels = renderer.captureOriginal();
      still = { pixels: new Uint8ClampedArray(pixels), width: canvas.width, height: canvas.height };
      sourceKind = 'frozen';
      notice = undefined;
      controller.stop(); // The frame is already retained before every track is released.
      presentStill();
    } catch { notice = 'seeFreezeError'; update(); }
  }

  async function selectPhoto(): Promise<void> {
    const file = photoInput.files?.[0];
    photoInput.value = ''; // Selecting the same file again must still fire change.
    if (!file) return;
    queuedDraw.cancel();
    const active = ++photoGeneration;
    photoLoading = true;
    photoAttempt = true;
    notice = undefined;
    controller.stop();
    update();
    try {
      const maximum = renderer && !contextLost && renderer.imageLimit > 0 ? renderer.imageLimit : CPU_MAX_DIMENSION;
      const decoded = await decodePhoto(file, maximum,
        () => disposed || active !== photoGeneration);
      if (!decoded || disposed || active !== photoGeneration) return;
      still = decoded;
      sourceKind = 'photo';
      photoLoading = false;
      graphicsError = undefined;
      presentStill();
    } catch {
      if (!disposed && active === photoGeneration) { photoLoading = false; notice = 'seePhotoDecodeError'; update(); }
    } finally {
      if (!disposed && active === photoGeneration) { photoLoading = false; update(); }
    }
  }

  const controller = new CameraController({ video, onState(next) {
    state = next;
    if (next.kind === 'live' && sourceKind === 'camera' && !photoLoading) beginFrames();
    else endFrames();
    update();
  } });

  toggle.addEventListener('click', () => {
    if (state.kind === 'starting' || state.kind === 'live' || state.kind === 'paused') controller.stop();
    else startCamera();
  }, { signal });
  freezeButton.addEventListener('click', freezeView, { signal });
  get('camera-back').addEventListener('click', startCamera, { signal });
  for (const id of ['photo-choose', 'camera-photo']) {
    get(id).addEventListener('click', () => photoInput.click(), { signal });
  }
  photoInput.addEventListener('change', () => { void selectPhoto(); }, { signal });
  get('share-view').addEventListener('click', () => { void shareCurrentView(); }, { signal });
  get<HTMLInputElement>('share-url').addEventListener('click', event => {
    (event.currentTarget as HTMLInputElement).select();
  }, { signal });
  fullscreenButton.addEventListener('click', () => { void toggleFullscreen(); }, { signal });
  document.addEventListener('fullscreenchange', () => {
    if (disposed) return;
    fullscreenFailed = false;
    update();
  }, { signal });
  get('camera-retry').addEventListener('click', () => {
    startCamera();
  }, { signal });
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-type]')) {
    button.addEventListener('click', () => {
      const next = button.dataset.type as CvdType;
      if (!CVD_TYPES.includes(next) || next === type) return;
      type = next;
      changedSettings();
    }, { signal });
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    button.addEventListener('click', () => {
      const next = button.dataset.mode as CompareMode;
      if (next === mode) return;
      mode = next;
      changedSettings();
    }, { signal });
  }
  strengthInput.addEventListener('input', () => {
    const next = Number(strengthInput.value) / 100;
    if (next === strength) return;
    strength = next;
    changedSettings();
  }, { signal });

  let dragging: number | undefined;
  function moveDivider(event: PointerEvent): void {
    const bounds = image.getBoundingClientRect();
    const next = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    if (next === split) return;
    split = next;
    showNewerNote = false;
    update(); drawControls();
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
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 :
      Math.max(0, Math.min(1, split + (event.key === 'ArrowLeft' ? -0.05 : 0.05)));
    if (next === split) return;
    split = next;
    showNewerNote = false;
    update(); drawControls();
  }, { signal });

  const observer = new ResizeObserver(update);
  observer.observe(stage);
  video.addEventListener('resize', update, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) controller.hide();
    else { controller.show(); if (still) { redraw(); update(); } }
  }, { signal });
  window.addEventListener('pagehide', () => controller.hide(), { signal });
  window.addEventListener('pageshow', () => { controller.show(); if (still) { redraw(); update(); } }, { signal });
  update();
  if (initializeRenderer()) void controller.start();

  return {
    setLanguage(next: Language) { language = next; update(); },
    dispose() {
      disposed = true;
      queuedDraw.cancel();
      photoGeneration++;
      if (document.fullscreenElement === screen) void document.exitFullscreen().catch(() => {});
      events.abort();
      observer.disconnect();
      controller.dispose();
      endFrames();
      renderer?.dispose();
      cpu?.dispose();
      still = undefined;
    },
  };
}
