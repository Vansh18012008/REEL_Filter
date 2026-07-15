import React, { useEffect, useRef, useState, useCallback } from 'react';
import { HandTracker } from '../engine/HandTracker';
import { CanvasCompositor, type FilterMode } from '../engine/CanvasCompositor';
import './CameraView.css';

interface CameraViewProps {
  filterMode: FilterMode;
  onHandsDetected: (count: number) => void;
  onCanvasReady: (canvas: HTMLCanvasElement) => void;
  onCycleFilter: () => void;
}

export const CameraView: React.FC<CameraViewProps> = ({
  filterMode,
  onHandsDetected,
  onCanvasReady,
  onCycleFilter,
}) => {
  const videoRef      = useRef<HTMLVideoElement>(null);
  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const trackerRef    = useRef<HandTracker | null>(null);
  const compositorRef = useRef<CanvasCompositor | null>(null);
  const rafRef        = useRef<number>(0);
  const streamRef     = useRef<MediaStream | null>(null);

  const lastDetectRef    = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastRenderRef    = useRef<number>(0);
  const handCountRef     = useRef<number>(0);
  const mountedRef       = useRef<boolean>(true);

  const [error, setError]       = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const toggleCamera = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  }, []);

  // ── Render loop ─────────────────────────────────────────────────────────────
  // NOTE: We intentionally don't check video.paused — mobile autoplay may
  // briefly report paused even while frames are streaming.
  const renderLoop = useCallback(() => {
    rafRef.current = requestAnimationFrame(renderLoop);

    const video      = videoRef.current;
    const canvas     = canvasRef.current;
    const tracker    = trackerRef.current;
    const compositor = compositorRef.current;

    if (!video || !canvas || !tracker?.ready || !compositor) return;
    // readyState >= 2 means at least the current frame is available
    if (video.readyState < 2) return;

    // Match canvas to video dimensions for sharp masks
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      compositor.resize(video.videoWidth, video.videoHeight);
    }

    const now = performance.now();

    // Throttle render to ~30 fps to reduce GPU pressure
    if (now - lastRenderRef.current < 33) return;
    lastRenderRef.current = now;

    // AI detection at ~25 fps, ONLY if video frame changed (prevents duplicate-frame crash on PC)
    if (now - lastDetectRef.current > 40 && video.currentTime !== lastVideoTimeRef.current) {
      lastDetectRef.current = now;
      lastVideoTimeRef.current = video.currentTime;
      const result = tracker.detect(video, now);

      if (result?.landmarks?.length) {
        const count = result.landmarks.length;
        handCountRef.current = count;
        onHandsDetected(count);

        if (count >= 2) {
          const h1 = result.landmarks[0];
          const h2 = result.landmarks[1];
          compositor.updateLandmarks([
            { x: h1[4].x, y: h1[4].y },
            { x: h1[8].x, y: h1[8].y },
            { x: h2[4].x, y: h2[4].y },
            { x: h2[8].x, y: h2[8].y },
          ]);
        } else {
          compositor.clearLandmarks();
        }
      } else {
        handCountRef.current = 0;
        onHandsDetected(0);
        compositor.clearLandmarks();
      }
    }

    compositor.render(video, handCountRef.current);
  }, [onHandsDetected]);

  // ── Camera + engine init ─────────────────────────────────────────────────────
  useEffect(() => {
    mountedRef.current = true;

    const init = async () => {
      setIsLoading(true);
      setError(null);

      // Release any previous stream
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
          });
        } catch {
          console.warn('1080p failed, trying 720p…');
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
          } catch {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode },
              audio: false,
            });
          }
        }

        if (!mountedRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;

        const video = videoRef.current!;
        video.srcObject = stream;
        // Don't await play() — let the browser handle it; onPlay fires when ready
        video.play().catch(() => {/* silent — some browsers block programmatic play */});

        // Initialise tracker (only once across camera flips)
        if (!trackerRef.current) {
          const tracker = new HandTracker();
          await tracker.initialize();
          if (!mountedRef.current) return;
          trackerRef.current = tracker;
        }

        // Initialise compositor (only once)
        if (canvasRef.current && !compositorRef.current) {
          compositorRef.current = new CanvasCompositor(canvasRef.current);
          onCanvasReady(canvasRef.current);
        }

        compositorRef.current?.setOnPinch(onCycleFilter);
        compositorRef.current?.setFilterMode(filterMode);

        setIsLoading(false);

        // Start the render loop
        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(renderLoop);

      } catch (err: unknown) {
        const e = err as { name?: string; message?: string };
        let msg = e.message ?? 'Failed to access camera';
        if (e.name === 'NotReadableError') msg = 'Camera in use by another app. Close it and refresh.';
        if (e.name === 'NotAllowedError')  msg = 'Camera permission denied. Allow access in browser settings.';
        console.error('Camera init error:', err);
        setError(msg);
      }
    };

    init();

    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
    // Re-run only when the camera is flipped
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode]);

  // Sync filter changes without re-mounting
  useEffect(() => { compositorRef.current?.setFilterMode(filterMode); }, [filterMode]);
  useEffect(() => { compositorRef.current?.setOnPinch(onCycleFilter); }, [onCycleFilter]);

  // Cleanup RAF on unmount
  useEffect(() => () => { cancelAnimationFrame(rafRef.current); }, []);

  return (
    <div className="camera-view-container" onClick={onCycleFilter}>
      {error && <div className="camera-error">⚠️ {error}</div>}
      {isLoading && !error && (
        <div className="camera-loading">
          <span className="loading-spinner" />
          Initializing AR Engine…
        </div>
      )}

      <button className="flip-camera-btn" onClick={toggleCamera} aria-label="Flip Camera">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
             strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 16v-1a4 4 0 0 0-4-4H8" />
          <polyline points="11 15 8 11 11 7" />
          <path d="M3 8v1a4 4 0 0 0 4 4h9" />
          <polyline points="13 9 16 13 13 17" />
        </svg>
      </button>

      <div className="camera-wrapper">
        {/*
          IMPORTANT: Must NOT be display:none — browsers pause frame decoding on
          hidden videos, which starves the AI detector of live frames.
          Use opacity:0 + absolute positioning instead (see CameraView.css).
        */}
        <video
          ref={videoRef}
          className="hidden-video"
          playsInline
          autoPlay
          muted
          onPlay={() => {
            // Re-kick RAF if it died while waiting for video to start
            cancelAnimationFrame(rafRef.current);
            rafRef.current = requestAnimationFrame(renderLoop);
          }}
        />
        <canvas
          ref={canvasRef}
          className={`compositor-canvas${isLoading ? ' hidden' : ''}`}
        />
      </div>
    </div>
  );
};
