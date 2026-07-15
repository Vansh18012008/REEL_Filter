// ─────────────────────────────────────────────────────────────────────────────
//  CanvasCompositor
//  Renders the live camera feed and applies filter effects inside a quadrilateral
//  formed by the four detected fingertip landmarks.
// ─────────────────────────────────────────────────────────────────────────────

export const FILTER_MODES = [
  'neon-wireframe-face',
  'charcoal-sketch',
  'thermal-vision',
  'permanent-glitchcore-grid',
  'neon-hazard-grid',
  'cyber-blood-grid',
  'toxic-sludge-grid',
  'ghost-static-grid',
  'infrared-film',
  'diagonal-rainbow-distortion',
  'clean',
] as const;

export type FilterMode = (typeof FILTER_MODES)[number];

export interface Point {
  x: number; // normalised 0-1
  y: number; // normalised 0-1
}

// ─────────────────────────────────────────────────────────────────────────────

export class CanvasCompositor {
  // ── rendering surfaces ──────────────────────────────────────────────────────
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  // Scratch canvas for CPU-based pixel kernels (Sobel etc.)
  private readonly processCanvas: HTMLCanvasElement;
  private readonly processCtx: CanvasRenderingContext2D;

  // Pre-generated texture canvases (built once per resize)
  private readonly staticCanvas: HTMLCanvasElement;

  // ── state ───────────────────────────────────────────────────────────────────
  private currentFilter: FilterMode = 'clean';
  private frameCount = 0;

  // Smoothed landmark positions (normalised)
  private points: Point[] = [];
  private readonly LERP_FACTOR = 0.7; // higher = more responsive

  // Pinch gesture
  private isPinched = false;
  private lastPinchTime = 0;
  private onPinchCallback: (() => void) | null = null;
  private readonly PINCH_THRESHOLD = 0.055; // normalised distance
  private readonly PINCH_COOLDOWN_MS = 500;

  // Frame history (rgb-split-shatter)
  private historyFrames: ImageData[] = [];

  // ─────────────────────────────────────────────────────────────────────────────

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Could not obtain 2D context from canvas');
    this.ctx = ctx;

    this.processCanvas = document.createElement('canvas');
    const pCtx = this.processCanvas.getContext('2d', { willReadFrequently: true });
    if (!pCtx) throw new Error('Could not obtain 2D context from processCanvas');
    this.processCtx = pCtx;

    this.staticCanvas  = document.createElement('canvas');
  }

  // ── public API ──────────────────────────────────────────────────────────────

  public setFilterMode(mode: FilterMode): void {
    this.currentFilter = mode;
  }

  public setOnPinch(callback: () => void): void {
    this.onPinchCallback = callback;
  }

  /** Called whenever the video dimensions change. */
  public resize(width: number, height: number): void {
    this.canvas.width  = width;
    this.canvas.height = height;
    // processCanvas at full resolution for sharp edge-detection masks
    this.processCanvas.width  = width;
    this.processCanvas.height = height;
    this.historyFrames = []; // invalidate history on resize
    this.generateTextures(width, height);
  }

  /** Receive new landmark positions from the hand tracker. */
  public updateLandmarks(newPoints: Point[]): void {
    if (newPoints.length !== 4) return;

    if (this.points.length !== 4) {
      // First frame — snap directly
      this.points = newPoints.map((p) => ({ ...p }));
    } else {
      // Lerp toward new positions for smooth masks
      for (let i = 0; i < 4; i++) {
        this.points[i].x = this.lerp(this.points[i].x, newPoints[i].x, this.LERP_FACTOR);
        this.points[i].y = this.lerp(this.points[i].y, newPoints[i].y, this.LERP_FACTOR);
      }
    }
    this.detectPinch();
  }

  public clearLandmarks(): void {
    this.points   = [];
    this.isPinched = false;
  }

  /** Main entry point — called every animation frame. */
  public render(video: HTMLVideoElement, handCount: number): void {
    this.frameCount++;
    const { width: w, height: h } = this.canvas;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    // 1. Draw the clean camera feed as the base layer
    ctx.drawImage(video, 0, 0, w, h);

    // 2. Accumulate history
    this.accumulateHistory(video);

    // 3. Apply filter inside the quad
    if (handCount >= 2 && this.points.length === 4 && this.currentFilter !== 'clean') {
      ctx.save();
      this.clipToQuad(w, h);
      const bbox = this.getBBox(w, h);
      this.applyFilterEffect(video, w, h, bbox);
      ctx.restore();
    }
  }

  // ── private helpers ─────────────────────────────────────────────────────────

  private lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  }

  /** Sort the four points into a consistent clockwise winding order. */
  private sortPointsCW(): Point[] {
    const cx = this.points.reduce((s, p) => s + p.x, 0) / 4;
    const cy = this.points.reduce((s, p) => s + p.y, 0) / 4;
    return [...this.points].sort(
      (a, b) =>
        Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
    );
  }

  /** Clip the current canvas context to the convex quad of the four fingertips. */
  private clipToQuad(w: number, h: number): void {
    const sorted = this.sortPointsCW();
    this.ctx.beginPath();
    this.ctx.moveTo(sorted[0].x * w, sorted[0].y * h);
    for (let i = 1; i < 4; i++) {
      this.ctx.lineTo(sorted[i].x * w, sorted[i].y * h);
    }
    this.ctx.closePath();
    this.ctx.clip();
  }

  private getBBox(w: number, h: number): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (const p of this.points) {
      const px = p.x * w, py = p.y * h;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return { minX, minY, maxX, maxY };
  }

  private detectPinch(): void {
    if (this.points.length !== 4) return;
    const cx = this.points.reduce((s, p) => s + p.x, 0) / 4;
    const cy = this.points.reduce((s, p) => s + p.y, 0) / 4;
    const maxDist = Math.max(...this.points.map((p) => Math.hypot(p.x - cx, p.y - cy)));
    const pinched = maxDist < this.PINCH_THRESHOLD;
    if (pinched && !this.isPinched) {
      const now = performance.now();
      if (now - this.lastPinchTime > this.PINCH_COOLDOWN_MS) {
        this.lastPinchTime = now;
        this.onPinchCallback?.();
      }
    }
    this.isPinched = pinched;
  }

  /** Store a copy of the current frame for time-based effects. */
  private accumulateHistory(_video: HTMLVideoElement): void {
    if (this.historyFrames.length > 0) this.historyFrames = [];
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  Texture generation
  // ─────────────────────────────────────────────────────────────────────────────

  private generateTextures(w: number, h: number): void {
    this.buildStaticTexture(w, h);
  }

  private buildStaticTexture(w: number, h: number): void {
    this.staticCanvas.width  = w;
    this.staticCanvas.height = h;
    const ctx  = this.staticCanvas.getContext('2d')!;
    const data = ctx.createImageData(w, h);
    for (let i = 0; i < data.data.length; i += 4) {
      const v = Math.random() > 0.5 ? 200 : 0;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
      data.data[i + 3] = 180;
    }
    ctx.putImageData(data, 0, 0);
  }


  // ─────────────────────────────────────────────────────────────────────────────
  //  Sobel edge-detection kernel (runs on the CPU)
  // ─────────────────────────────────────────────────────────────────────────────

  private runSobel(
    video: HTMLVideoElement,
    bx: number, by: number, bw: number, bh: number,
  ): void {
    if (bw <= 0 || bh <= 0) return;

    // Full resolution Sobel for crisp, sharp edges
    this.processCanvas.width  = bw;
    this.processCanvas.height = bh;
    this.processCtx.drawImage(video, bx, by, bw, bh, 0, 0, bw, bh);

    const img  = this.processCtx.getImageData(0, 0, bw, bh);
    const src  = img.data;
    const out  = new Uint8ClampedArray(src.length);

    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const i = (y * bw + x) * 4;
        const r  = (px: number, py: number) => src[((py * bw) + px) * 4];
        const gx = -r(x-1,y-1) + r(x+1,y-1) - 2*r(x-1,y) + 2*r(x+1,y) - r(x-1,y+1) + r(x+1,y+1);
        const gy = -r(x-1,y-1) - 2*r(x,y-1) - r(x+1,y-1) + r(x-1,y+1) + 2*r(x,y+1) + r(x+1,y+1);
        // Amplify magnitude for sharper, more visible edges
        const mag = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 1.8);
        out[i] = out[i+1] = out[i+2] = mag;
        out[i+3] = 255;
      }
    }
    img.data.set(out);
    this.processCtx.putImageData(img, 0, 0);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  Filter implementations
  // ─────────────────────────────────────────────────────────────────────────────

  private applyFilterEffect(
    video: HTMLVideoElement,
    w: number, h: number,
    bbox: { minX: number; minY: number; maxX: number; maxY: number },
  ): void {
    const ctx = this.ctx;
    const { minX: bx, minY: by } = bbox;
    const bw = bbox.maxX - bbox.minX;
    const bh = bbox.maxY - bbox.minY;

    switch (this.currentFilter) {
      // ── Neon Wireframe ───────────────────────────────────────────────────────
      case 'neon-wireframe-face':
        ctx.fillStyle = '#000';
        ctx.fillRect(bx, by, bw, bh);
        this.runSobel(video, Math.floor(bx), Math.floor(by), Math.ceil(bw), Math.ceil(bh));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.processCanvas, 0, 0, this.processCanvas.width, this.processCanvas.height, bx, by, bw, bh);
        ctx.imageSmoothingEnabled = true;
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = 'rgba(255,0,255,0.55)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        break;


      // ── Permanent Glitchcore Grid ────────────────────────────────────────────
      case 'permanent-glitchcore-grid':
        ctx.drawImage(video, 0, 0, w, h);
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = 'rgba(0,255,255,0.25)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(255,0,255,0.5)';
        ctx.lineWidth = 1;
        for (let i = bx; i < bbox.maxX; i += 36) {
          ctx.beginPath();
          ctx.moveTo(i + Math.sin(this.frameCount * 0.08) * 8, by);
          ctx.lineTo(i, bbox.maxY);
          ctx.stroke();
        }
        for (let j = by; j < bbox.maxY; j += 36) {
          ctx.beginPath();
          ctx.moveTo(bx, j);
          ctx.lineTo(bbox.maxX, j + Math.cos(this.frameCount * 0.08) * 8);
          ctx.stroke();
        }
        // Permanent inversion flash (original glitchcore style)
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#fff';
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1;
        break;

      // ── Neon Hazard Grid ──────────────────────────────────────────────────────
      case 'neon-hazard-grid':
        ctx.drawImage(video, 0, 0, w, h);
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = 'rgba(255,50,0,0.3)'; // Red-orange overlay
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(0,0,0,0.8)'; // Black grid
        ctx.lineWidth = 2;
        for (let i = bx; i < bbox.maxX; i += 40) {
          ctx.beginPath();
          ctx.moveTo(i + Math.sin(this.frameCount * 0.1) * 10, by);
          ctx.lineTo(i, bbox.maxY);
          ctx.stroke();
        }
        for (let j = by; j < bbox.maxY; j += 40) {
          ctx.beginPath();
          ctx.moveTo(bx, j);
          ctx.lineTo(bbox.maxX, j + Math.cos(this.frameCount * 0.1) * 10);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#ffff00'; // Yellow difference flash
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1;
        break;

      // ── Cyber Blood Grid ──────────────────────────────────────────────────────
      case 'cyber-blood-grid':
        ctx.drawImage(video, 0, 0, w, h);
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = 'rgba(0,0,100,0.4)'; // Dark blue overlay
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(255,0,0,0.6)'; // Red grid
        ctx.lineWidth = 1;
        for (let i = bx; i < bbox.maxX; i += 30) {
          ctx.beginPath();
          ctx.moveTo(i + Math.sin(this.frameCount * 0.15) * 6, by);
          ctx.lineTo(i, bbox.maxY);
          ctx.stroke();
        }
        for (let j = by; j < bbox.maxY; j += 30) {
          ctx.beginPath();
          ctx.moveTo(bx, j);
          ctx.lineTo(bbox.maxX, j + Math.cos(this.frameCount * 0.15) * 6);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#ff0000'; // Red difference flash
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1;
        break;

      // ── Toxic Sludge Grid ─────────────────────────────────────────────────────
      case 'toxic-sludge-grid':
        ctx.drawImage(video, 0, 0, w, h);
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = 'rgba(128,0,255,0.3)'; // Purple overlay
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(0,255,0,0.5)'; // Green grid
        ctx.lineWidth = 1.5;
        for (let i = bx; i < bbox.maxX; i += 45) {
          ctx.beginPath();
          ctx.moveTo(i + Math.sin(this.frameCount * 0.05) * 12, by);
          ctx.lineTo(i, bbox.maxY);
          ctx.stroke();
        }
        for (let j = by; j < bbox.maxY; j += 45) {
          ctx.beginPath();
          ctx.moveTo(bx, j);
          ctx.lineTo(bbox.maxX, j + Math.cos(this.frameCount * 0.05) * 12);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#00ff00'; // Green difference flash
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1;
        break;

      // ── Ghost Static Grid ─────────────────────────────────────────────────────
      case 'ghost-static-grid':
        ctx.drawImage(video, 0, 0, w, h);
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; // White overlay
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(0,255,255,0.4)'; // Cyan grid
        ctx.lineWidth = 1;
        for (let i = bx; i < bbox.maxX; i += 20) {
          ctx.beginPath();
          ctx.moveTo(i + Math.sin(this.frameCount * 0.2) * 4, by);
          ctx.lineTo(i, bbox.maxY);
          ctx.stroke();
        }
        for (let j = by; j < bbox.maxY; j += 20) {
          ctx.beginPath();
          ctx.moveTo(bx, j);
          ctx.lineTo(bbox.maxX, j + Math.cos(this.frameCount * 0.2) * 4);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'difference';
        ctx.fillStyle = '#00ffff'; // Cyan difference flash
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineWidth = 1;
        break;

      // ── Charcoal Sketch ──────────────────────────────────────────────────────
      case 'charcoal-sketch':
        ctx.fillStyle = '#f5f0e8';
        ctx.fillRect(bx, by, bw, bh);
        this.runSobel(video, Math.floor(bx), Math.floor(by), Math.ceil(bw), Math.ceil(bh));
        ctx.filter = 'invert(100%) grayscale(100%) contrast(350%)';
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.processCanvas, 0, 0, this.processCanvas.width, this.processCanvas.height, bx, by, bw, bh);
        ctx.imageSmoothingEnabled = true;
        ctx.filter = 'none';
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.35;
        ctx.drawImage(this.staticCanvas, 0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        break;

      // ── Thermal Vision ───────────────────────────────────────────────────────
      case 'thermal-vision': {
        ctx.filter = 'grayscale(100%) contrast(320%) brightness(115%)';
        ctx.drawImage(video, 0, 0, w, h);
        ctx.filter = 'none';
        ctx.globalCompositeOperation = 'multiply';
        const tGrad = ctx.createLinearGradient(0, 0, 0, h);
        tGrad.addColorStop(0,   '#ffffff');
        tGrad.addColorStop(0.2, '#ffff00');
        tGrad.addColorStop(0.45,'#ff6600');
        tGrad.addColorStop(0.6, '#ff0000');
        tGrad.addColorStop(0.8, '#6600ff');
        tGrad.addColorStop(1,   '#000033');
        ctx.fillStyle = tGrad;
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }

      // ── Infrared Film ────────────────────────────────────────────────────────
      case 'infrared-film':
        ctx.filter = 'invert(100%) hue-rotate(180deg) saturate(350%) contrast(160%) brightness(88%)';
        ctx.drawImage(video, 0, 0, w, h);
        ctx.filter = 'none';
        break;

      // ── Diagonal Rainbow Distortion ──────────────────────────────────────────
      case 'diagonal-rainbow-distortion': {
        ctx.filter = 'grayscale(100%) contrast(260%) brightness(118%)';
        ctx.drawImage(video, 0, 0, w, h);
        ctx.filter = 'none';
        const rGrad = ctx.createLinearGradient(bx, by, bbox.maxX, bbox.maxY);
        rGrad.addColorStop(0,   '#ffff00');
        rGrad.addColorStop(0.2, '#00ff44');
        rGrad.addColorStop(0.4, '#0044ff');
        rGrad.addColorStop(0.6, '#9900cc');
        rGrad.addColorStop(0.8, '#ff66aa');
        rGrad.addColorStop(1,   '#ff1100');
        ctx.globalCompositeOperation = 'color';
        ctx.fillStyle = rGrad;
        ctx.fillRect(bx, by, bw, bh);
        // Subtle offset ghost for "distortion" feel
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.2;
        ctx.drawImage(video, 8, -8, w, h);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        break;
      }

      default:
        break;
    }
  }
}
