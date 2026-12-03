import { simulateImage } from '../color/image.ts';
import type { CvdType } from '../color/cvd.ts';
import type { StillImage } from './decode.ts';

/** Static-image-only fallback. Cache the simulation so divider drags only composite. */
export class CpuImageRenderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly original = document.createElement('canvas');
  private readonly simulated = document.createElement('canvas');
  private image?: StillImage;
  private applied = '';

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable.');
    this.context = context;
  }

  setImage(image: StillImage): void {
    this.image = image;
    this.applied = '';
    for (const canvas of [this.canvas, this.original, this.simulated]) {
      canvas.width = image.width; canvas.height = image.height;
    }
    const original = this.original.getContext('2d');
    if (!original) throw new Error('Canvas 2D is unavailable.');
    original.putImageData(new ImageData(image.pixels, image.width, image.height), 0, 0);
  }

  render(type: CvdType, strength: number, split: number): void {
    const image = this.image;
    if (!image) throw new Error('No still image.');
    const { width, height } = image;
    this.context.clearRect(0, 0, width, height);
    if (strength === 0 || split === 1) {
      this.context.drawImage(this.original, 0, 0);
      return;
    }
    const key = type + ':' + strength;
    if (key !== this.applied) {
      const pixels = simulateImage(image.pixels, width, height, type, strength);
      const simulated = this.simulated.getContext('2d');
      if (!simulated) throw new Error('Canvas 2D is unavailable.');
      simulated.putImageData(new ImageData(pixels, width, height), 0, 0);
      this.applied = key;
    }
    this.context.drawImage(this.simulated, 0, 0);
    // Same pixel-centre comparison as v_uv.x < u_split in the shader.
    const columns = Math.max(0, Math.min(width, Math.ceil(split * width - 0.5)));
    if (columns) this.context.drawImage(this.original, 0, 0, columns, height, 0, 0, columns, height);
  }

  dispose(): void {
    this.image = undefined;
    for (const canvas of [this.canvas, this.original, this.simulated]) { canvas.width = 1; canvas.height = 1; }
  }
}
