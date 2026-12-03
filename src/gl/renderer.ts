import { fragmentShader, vertexShader } from './shaders.ts';
import { prepareSettings, tritanUniforms, type RenderSettings } from './parameters.ts';

interface Resources {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  texture: WebGLTexture;
  uniforms: Record<string, WebGLUniformLocation>;
}

export class WebGlUnavailableError extends Error {}

/** A WebGL 1 CPU-reference-compatible renderer for top-left-origin RGBA pixels. */
export class ColorRenderer {
  readonly precision: 'highp' | 'mediump';
  private readonly gl: WebGLRenderingContext;
  private resources?: Resources;
  private pixels?: { data: Uint8Array<ArrayBuffer>; width: number; height: number };
  private settings: RenderSettings = { type: 'deutan', strength: 1 };
  private applied = '';
  private disposed = false;
  private lost = false;
  private hasSource = false;
  private maximumTexture = 0;
  private maximumImage = 0;

  /** Photo uploads must also fit the output drawing buffer. */
  get imageLimit(): number { return this.maximumImage; }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onContextState?: (state: 'lost' | 'restored' | 'error') => void,
  ) {
    const gl = canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: false, antialias: false,
      depth: false, stencil: false, preserveDrawingBuffer: false,
    });
    if (!gl) throw new WebGlUnavailableError('WebGL is unavailable.');
    this.gl = gl;
    this.precision = (gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision ?? 0) > 0
      ? 'highp' : 'mediump';
    this.initialize();
    canvas.addEventListener('webglcontextlost', this.contextLost);
    canvas.addEventListener('webglcontextrestored', this.contextRestored);
  }

  private contextLost = (event: Event): void => {
    event.preventDefault();
    this.lost = true;
    this.hasSource = false;
    this.resources = undefined;
    this.applied = '';
    this.onContextState?.('lost');
  };

  private contextRestored = (): void => {
    if (this.disposed) return;
    this.lost = false;
    try {
      this.initialize();
      if (this.pixels) {
        this.uploadTexture(this.pixels.data, this.pixels.width, this.pixels.height);
        this.hasSource = true;
      }
      this.onContextState?.('restored');
    } catch {
      this.onContextState?.('error');
    }
  };

  private compile(kind: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(kind);
    if (!shader) throw new Error('Cannot allocate shader.');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) ?? 'Shader compilation failed.';
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  private initialize(): void {
    const gl = this.gl;
    let vertex: WebGLShader | undefined;
    let fragment: WebGLShader | undefined;
    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!program || !buffer || !texture) {
      if (program) gl.deleteProgram(program);
      if (buffer) gl.deleteBuffer(buffer);
      if (texture) gl.deleteTexture(texture);
      throw new Error('Cannot allocate WebGL resources.');
    }
    try {
      vertex = this.compile(gl.VERTEX_SHADER, vertexShader(this.precision));
      fragment = this.compile(gl.FRAGMENT_SHADER, fragmentShader(this.precision));
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? 'Shader link failed.');
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      // UV y=0 is the first source row and appears at the top of the canvas.
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1, 0, 1,  1, -1, 1, 1, -1, 1, 0, 0,
        -1, 1, 0, 0,  1, -1, 1, 1,  1, 1, 1, 0,
      ]), gl.STATIC_DRAW);
      for (const [name, offset] of [['a_position', 0], ['a_uv', 8]] as const) {
        const attribute = gl.getAttribLocation(program, name);
        if (attribute < 0) throw new Error('Missing shader attribute: ' + name);
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 16, offset);
      }
      const uniforms: Record<string, WebGLUniformLocation> = {};
      for (const name of [
        'u_source', 'u_machado', 'u_rgbToLms', 'u_lmsToRgb',
        'u_plane1', 'u_plane2', 'u_normal', 'u_tritan', 'u_strength', 'u_split',
      ]) {
        const location = gl.getUniformLocation(program, name);
        if (location === null) throw new Error('Missing shader uniform: ' + name);
        uniforms[name] = location;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.disable(gl.DITHER);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1i(uniforms.u_source, 0);
      gl.uniformMatrix3fv(uniforms.u_rgbToLms, false, tritanUniforms.rgbToLms);
      gl.uniformMatrix3fv(uniforms.u_lmsToRgb, false, tritanUniforms.lmsToRgb);
      gl.uniform3fv(uniforms.u_plane1, tritanUniforms.plane1);
      gl.uniform3fv(uniforms.u_plane2, tritanUniforms.plane2);
      gl.uniform3fv(uniforms.u_normal, tritanUniforms.normal);
      this.resources = { program, buffer, texture, uniforms };
      this.maximumTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
      this.maximumImage = Math.min(this.maximumTexture, viewport[0], viewport[1]);
      this.applied = '';
    } catch (error) {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
      throw error;
    } finally {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
    }
  }

  private ready(): Resources {
    if (this.disposed) throw new Error('Renderer has been disposed.');
    if (this.lost || this.gl.isContextLost()) throw new Error('WebGL context is lost.');
    if (!this.resources) throw new Error('Renderer is not initialized.');
    return this.resources;
  }

  private uploadTexture(data: Uint8Array<ArrayBuffer>, width: number, height: number): void {
    const { texture } = this.ready();
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Typed-array uploads contain encoded sRGB bytes; no implicit gamma decoding.
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }

  uploadPixels(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number): void {
    this.ready();
    const maximum = this.maximumTexture;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
        width > maximum || height > maximum || pixels.length !== width * height * 4) {
      throw new RangeError('Invalid RGBA texture dimensions or data length.');
    }
    const data = new Uint8Array(pixels);
    this.uploadTexture(data, width, height);
    this.pixels = { data, width, height };
    this.hasSource = true;
  }

  /** Upload a decoded video frame directly. Retains neither the video nor a frame copy. */
  uploadSource(video: HTMLVideoElement): void {
    const { texture } = this.ready();
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight ||
        video.videoWidth > this.maximumTexture || video.videoHeight > this.maximumTexture) {
      throw new RangeError('Video frame is unavailable or exceeds texture limits.');
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    this.pixels = undefined;
    this.hasSource = true;
  }

  /** Snapshot the LAST uploaded video texture, before the camera can advance or stop.
   * Capture unprocessed bytes so frozen controls never apply a simulation twice. */
  captureOriginal(): Uint8Array {
    const previous = { ...this.settings };
    try {
      this.render({ ...previous, strength: 0, split: 0 });
      return this.readPixels();
    } finally { this.render(previous); }
  }

  clearSource(): void {
    this.pixels = undefined;
    this.hasSource = false;
  }

  resize(width: number, height: number): void {
    this.ready();
    const limits = this.gl.getParameter(this.gl.MAX_VIEWPORT_DIMS) as Int32Array;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
        width > limits[0] || height > limits[1]) throw new RangeError('Invalid output dimensions.');
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    if (this.gl.drawingBufferWidth !== width || this.gl.drawingBufferHeight !== height) {
      throw new Error('The requested drawing buffer size is unavailable.');
    }
    this.gl.viewport(0, 0, width, height);
  }

  render(settings: RenderSettings = this.settings): void {
    const { program, texture, uniforms } = this.ready();
    if (!this.hasSource) throw new Error('No source texture has been uploaded.');
    const gl = this.gl;
    const key = settings.type + ':' + settings.strength + ':' + (settings.split ?? 0);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (key !== this.applied) {
      const prepared = prepareSettings(settings);
      gl.uniformMatrix3fv(uniforms.u_machado, false, prepared.matrix);
      gl.uniform1i(uniforms.u_tritan, prepared.tritan ? 1 : 0);
      gl.uniform1f(uniforms.u_strength, prepared.strength);
      gl.uniform1f(uniforms.u_split, prepared.split);
      this.applied = key;
      this.settings = { ...settings };
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  /** Read immediately after render(), before yielding. Returned rows start at the top. */
  readPixels(): Uint8Array {
    this.ready();
    const gl = this.gl;
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
    const raw = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('GPU readback failed.');
    const output = new Uint8Array(raw.length);
    const stride = width * 4;
    for (let row = 0; row < height; row++) {
      output.set(raw.subarray(row * stride, (row + 1) * stride), (height - 1 - row) * stride);
    }
    return output;
  }

  dispose(): void {
    if (this.disposed) return;
    this.canvas.removeEventListener('webglcontextlost', this.contextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.contextRestored);
    if (this.resources) {
      this.gl.deleteProgram(this.resources.program);
      this.gl.deleteBuffer(this.resources.buffer);
      this.gl.deleteTexture(this.resources.texture);
    }
    this.resources = undefined;
    this.pixels = undefined;
    this.hasSource = false;
    this.disposed = true;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
