import { compileShader, createProgram, initTexture } from './glSetup';
import { vertexShaderSource, filterShaders } from './shaders';

export class FilterRenderer {
  private gl: WebGLRenderingContext | null = null;
  private programs: Record<string, WebGLProgram> = {};
  private currentFilter: string = 'Normal';
  
  private positionBuffer: WebGLBuffer | null = null;
  private texCoordBuffer: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;
  
  private intensity: number = 1.0;
  private startTime: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
    if (!this.gl) {
      console.error('WebGL not supported');
      return;
    }
    
    this.startTime = performance.now();
    this.initWebGL();
  }

  private initWebGL() {
    if (!this.gl) return;
    const gl = this.gl;

    const vShader = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource);

    for (const [name, source] of Object.entries(filterShaders)) {
      try {
        const fShader = compileShader(gl, gl.FRAGMENT_SHADER, source);
        const program = createProgram(gl, vShader, fShader);
        this.programs[name] = program;
      } catch (e) {
        console.error(`Failed to compile filter ${name}`, e);
      }
    }

    this.positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1.0, -1.0,
         1.0, -1.0,
        -1.0,  1.0,
        -1.0,  1.0,
         1.0, -1.0,
         1.0,  1.0,
      ]),
      gl.STATIC_DRAW
    );

    this.texCoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        0.0, 0.0,
        1.0, 0.0,
        0.0, 1.0,
        0.0, 1.0,
        1.0, 0.0,
        1.0, 1.0,
      ]),
      gl.STATIC_DRAW
    );

    this.texture = initTexture(gl);
  }

  public setFilter(name: string) {
    if (this.programs[name]) {
      this.currentFilter = name;
    }
  }
  
  public setIntensity(intensity: number) {
    this.intensity = intensity;
  }

  public render(videoElement: HTMLVideoElement | HTMLCanvasElement) {
    if (!this.gl || !this.programs[this.currentFilter]) return;
    const gl = this.gl;

    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    // Use try-catch because on first frame video might not be ready
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoElement);
    } catch(e) {
      return;
    }

    const program = this.programs[this.currentFilter];
    gl.useProgram(program);

    const positionLocation = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionLocation);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const texCoordLocation = gl.getAttribLocation(program, 'a_texCoord');
    gl.enableVertexAttribArray(texCoordLocation);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer);
    gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);

    const timeLocation = gl.getUniformLocation(program, 'u_time');
    const intensityLocation = gl.getUniformLocation(program, 'u_intensity');
    
    gl.uniform1f(timeLocation, (performance.now() - this.startTime) / 1000.0);
    gl.uniform1f(intensityLocation, this.intensity);

    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  
  public destroy() {
    if(this.gl) {
       this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
}
