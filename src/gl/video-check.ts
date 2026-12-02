import type { ColorRenderer } from './renderer.ts';
import { CVD_TYPES } from '../color/cvd.ts';
import { samples } from './reference-check.ts';

export interface VideoCheck { maxDifference: number; passed: boolean }

/** A synthetic still video, never a camera request. Compare the SAME decoded frame. */
export async function checkVideoUpload(
  renderer: ColorRenderer, signal: AbortSignal,
): Promise<VideoCheck | undefined> {
  const source = document.createElement('canvas');
  source.width = 256;
  source.height = 64;
  const paint = source.getContext('2d');
  if (!paint || !source.captureStream || signal.aborted) return;
  const draw = () => {
    samples.forEach((rgb, i) => {
      paint.fillStyle = `rgb(${rgb.join(',')})`;
      paint.fillRect(i * 16, 0, 16, 48);
      paint.fillStyle = `rgb(${[...rgb].reverse().join(',')})`;
      paint.fillRect(i * 16, 48, 16, 16);
    });
  };
  const video = document.createElement('video');
  video.className = 'source-video';
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  document.body.append(video);
  let stream: MediaStream | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let abort = () => {};
  let decoded = false;
  try {
    stream = source.captureStream(30);
    video.srcObject = stream;
    draw();
    tick = setInterval(draw, 30);
    const interrupted = new Promise<never>((_resolve, reject) => {
      abort = () => reject(new Error('Video check cancelled.'));
      signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => reject(new Error('Video check timed out.')), 4000);
    });
    await Promise.race([video.play(), interrupted]);
    if (signal.aborted || video.readyState < 2) return;
    video.pause();
    decoded = true;
    // Taking bytes after video decoding avoids comparing against pre-codec colors.
    paint.drawImage(video, 0, 0, source.width, source.height);
    const bytes = paint.getImageData(0, 0, source.width, source.height).data;
    let maxDifference = 0;
    renderer.resize(source.width, source.height);
    for (const type of CVD_TYPES) {
      for (const strength of [0, 0.53, 1]) {
        renderer.uploadPixels(bytes, source.width, source.height);
        renderer.render({ type, strength });
        const pixels = renderer.readPixels();
        renderer.uploadSource(video);
        renderer.render({ type, strength });
        const fromVideo = renderer.readPixels();
        for (let i = 0; i < pixels.length; i++) {
          maxDifference = Math.max(maxDifference, Math.abs(pixels[i] - fromVideo[i]));
        }
      }
    }
    return { maxDifference, passed: maxDifference <= 1 };
  } catch (error) {
    // Unsupported synthetic capture/playback is unverified, never a false pass.
    if (decoded && !signal.aborted) throw error;
    return;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (tick !== undefined) clearInterval(tick);
    signal.removeEventListener('abort', abort);
    stream?.getTracks().forEach((track) => track.stop());
    video.pause();
    video.srcObject = null;
    video.remove();
  }
}
