import { simulateRgb8, type CvdType } from '../color/cvd.ts';
import { dictionaries, type Language, type TranslationKey } from '../i18n/i18n.ts';
import { ColorRenderer, WebGlUnavailableError } from '../gl/renderer.ts';
import { checkReference, samplePixels, samples } from '../gl/reference-check.ts';
import { checkVideoUpload, type VideoCheck } from '../gl/video-check.ts';

export interface TestCard {
  setLanguage(language: Language): void;
  dispose(): void;
}

export function mountTestCard(root: HTMLElement, initialLanguage: Language): TestCard {
  root.innerHTML = `
    <section class="diagnostic">
      <a class="back-link" href="#/" data-i18n="testBack"></a>
      <p class="eyebrow" data-i18n="testEyebrow"></p>
      <h1 data-i18n="testTitle"></h1>
      <p class="intro" data-i18n="testDescription"></p>
      <div class="check-result" id="check-result" role="status" aria-live="polite">
        <strong id="check-status"></strong>
        <p data-i18n="testDeviceNote"></p>
      </div>
      <dl class="check-metrics">
        <div><dt data-i18n="testCases"></dt><dd id="check-cases">—</dd></div>
        <div><dt data-i18n="testMax"></dt><dd id="check-max">—</dd></div>
        <div><dt data-i18n="testPrecision"></dt><dd id="check-precision">—</dd></div>
        <div><dt data-i18n="testFps"></dt><dd id="check-fps">—</dd></div>
      </dl>
      <p class="check-note" data-i18n="testFrameNote"></p>
      <p class="check-note" id="precision-note" hidden data-i18n="testPrecisionNote"></p>
      <div class="check-controls">
        <label><span data-i18n="testType"></span>
          <select id="check-type">
            <option value="protan" data-i18n="testProtan"></option>
            <option value="deutan" selected data-i18n="testDeutan"></option>
            <option value="tritan" data-i18n="testTritan"></option>
          </select>
        </label>
        <label><span data-i18n="testStrength"></span>
          <input id="check-strength" type="range" min="0" max="100" step="10" value="100" />
          <output id="check-strength-value" for="check-strength">100%</output>
        </label>
        <button id="check-run" type="button" data-i18n="testRun"></button>
      </div>
      <div class="check-strips">
        <section><h2 data-i18n="testCpu"></h2>
          <canvas id="check-cpu" width="16" height="1" role="img"></canvas>
        </section>
        <section><h2 data-i18n="testGpu"></h2>
          <canvas id="check-gpu" width="16" height="1" role="img"></canvas>
        </section>
      </div>
      <p class="check-note" data-i18n="testPreviewNote"></p>
      <p class="check-note" id="geometry-result"></p>
      <p class="check-note" id="video-result" role="status"></p>
      <details class="check-details"><summary data-i18n="testDetails"></summary>
        <pre id="check-details">—</pre>
      </details>
    </section>
  `;

  function element<T extends HTMLElement>(id: string): T {
    const found = root.querySelector<T>('#' + id);
    if (!found) throw new Error('Missing test-card element: ' + id);
    return found;
  }
  const gpuCanvas = element<HTMLCanvasElement>('check-gpu');
  const cpuCanvas = element<HTMLCanvasElement>('check-cpu');
  const cpu = cpuCanvas.getContext('2d');
  const typeSelect = element<HTMLSelectElement>('check-type');
  const strengthInput = element<HTMLInputElement>('check-strength');
  const runButton = element<HTMLButtonElement>('check-run');
  const statusElement = element('check-status');
  const resultElement = element('check-result');
  const details = element('check-details');
  const events = new AbortController();
  let language = initialLanguage;
  let status: TranslationKey = 'testRunning';
  let geometryKey: TranslationKey | undefined;
  let renderer: ColorRenderer | undefined;
  let busy = false;
  let disposed = false;
  let generation = 0;
  let frame = 0;
  let frameCount = 0;
  let frameStart = 0;
  let videoCheck: VideoCheck | undefined;
  let videoChecked = false;
  let videoAbort: AbortController | undefined;

  const configuration = () => ({
    type: typeSelect.value as CvdType,
    strength: Number(strengthInput.value) / 100,
  });

  function updateLanguage(): void {
    statusElement.textContent = dictionaries[language][status];
    element('geometry-result').textContent = geometryKey ? dictionaries[language][geometryKey] : '';
    cpuCanvas.setAttribute('aria-label', dictionaries[language].testCpu);
    gpuCanvas.setAttribute('aria-label', dictionaries[language].testGpu);
    const d = dictionaries[language];
    element('video-result').textContent = !videoChecked ? '' :
      videoCheck ? d[videoCheck.passed ? 'testVideoPassed' : 'testVideoFailed']
        .replace('{difference}', String(videoCheck.maxDifference)) : d.testVideoUnavailable;
  }

  function setStatus(key: TranslationKey, state: string): void {
    status = key;
    resultElement.dataset.state = state;
    updateLanguage();
  }

  function controls(disabled: boolean): void {
    typeSelect.disabled = disabled;
    strengthInput.disabled = disabled;
    runButton.disabled = disabled || !renderer;
  }

  function stopFrames(): void {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    element('check-fps').textContent = '—';
  }

  function fail(error: unknown): void {
    stopFrames();
    busy = false;
    controls(false);
    details.textContent = error instanceof Error ? error.message : String(error);
    setStatus(error instanceof WebGlUnavailableError ? 'testUnavailable' : 'testError', 'error');
  }

  function drawCpu(): void {
    element('check-strength-value').textContent = strengthInput.value + '%';
    if (!cpu) return;
    const { type, strength } = configuration();
    const pixels = new Uint8ClampedArray(samples.flatMap((rgb) => [
      ...simulateRgb8([rgb[0], rgb[1], rgb[2]], type, strength), 255,
    ]));
    cpu.putImageData(new ImageData(pixels, samples.length, 1), 0, 0);
  }

  function tick(time: number): void {
    frame = 0;
    if (disposed || busy || document.hidden || !renderer) return;
    try {
      renderer.render();
      frameCount++;
      if (time - frameStart >= 1000) {
        element('check-fps').textContent = (1000 * frameCount / (time - frameStart)).toFixed(1);
        frameCount = 0;
        frameStart = time;
      }
      frame = requestAnimationFrame(tick);
    } catch (error) {
      fail(error);
    }
  }

  function preview(): void {
    drawCpu();
    if (!renderer || busy || disposed) return;
    stopFrames();
    renderer.uploadPixels(samplePixels(), samples.length, 1);
    renderer.resize(1280, 720);
    renderer.render(configuration());
    frameCount = 0;
    frameStart = performance.now();
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }

  async function runCheck(): Promise<void> {
    if (!renderer || disposed || busy) return;
    const active = ++generation;
    videoAbort?.abort();
    videoAbort = new AbortController();
    videoChecked = false;
    videoCheck = undefined;
    busy = true;
    controls(true);
    stopFrames();
    element('check-max').textContent = '—';
    element('check-cases').textContent = '—';
    geometryKey = undefined;
    details.textContent = '—';
    setStatus('testRunning', 'running');
    try {
      const result = await checkReference(renderer, () => disposed || active !== generation);
      if (!result || disposed || active !== generation) return;
      element('check-cases').textContent = result.cases + ' / 384';
      element('check-max').textContent = String(result.maxDifference);
      geometryKey = result.orientation && result.split ? 'testGeometryPass' : 'testGeometryFail';
      videoCheck = await checkVideoUpload(renderer, videoAbort.signal);
      if (disposed || active !== generation) return;
      videoChecked = true;
      const passed = result.passed && videoCheck?.passed;
      const failed = !result.passed || (videoCheck !== undefined && !videoCheck.passed);
      setStatus(failed ? 'testFailed' : passed ? 'testPassed' : 'testPartial',
        failed ? 'failed' : passed ? 'passed' : 'partial');
      busy = false;
      controls(false);
      preview();
    } catch (error) {
      if (!disposed && active === generation) fail(error);
    }
  }

  try {
    renderer = new ColorRenderer(gpuCanvas, (state) => {
      if (disposed) return;
      if (state === 'lost') {
        videoAbort?.abort();
        videoChecked = false;
        generation++;
        busy = false;
        controls(true);
        stopFrames();
        element('check-max').textContent = '—';
        element('check-cases').textContent = '—';
        geometryKey = undefined;
        setStatus('testContextLost', 'error');
      } else if (state === 'restored') {
        void runCheck();
      } else {
        fail(new Error('WebGL context restoration failed.'));
      }
    });
    element('check-precision').textContent = renderer.precision;
    element('precision-note').hidden = renderer.precision === 'highp';
  } catch (error) {
    fail(error);
  }
  drawCpu();
  updateLanguage();
  controls(false);
  if (renderer) void runCheck();

  typeSelect.addEventListener('change', () => {
    try { preview(); } catch (error) { fail(error); }
  }, { signal: events.signal });
  strengthInput.addEventListener('input', () => {
    try { preview(); } catch (error) { fail(error); }
  }, { signal: events.signal });
  runButton.addEventListener('click', () => { void runCheck(); }, { signal: events.signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFrames();
    else if (!busy && renderer && resultElement.dataset.state === 'passed') {
      try { preview(); } catch (error) { fail(error); }
    }
  }, { signal: events.signal });

  return {
    setLanguage(next) { language = next; updateLanguage(); },
    dispose() {
      disposed = true;
      generation++;
      videoAbort?.abort();
      stopFrames();
      events.abort();
      renderer?.dispose();
    },
  };
}
