import { useState, useCallback, useRef } from 'react';
import { UserProvider, useUser } from './context/UserContext';
import { LoginPage } from './components/login/LoginPage';
import { CameraView } from './components/CameraView';
import { FilterLabel } from './components/FilterLabel';
import { StatusBar } from './components/StatusBar';
import { FILTER_MODES, type FilterMode } from './engine/CanvasCompositor';
import './App.css';

// ─── Main App (shown after login) ─────────────────────────────────────────────

function AppCore() {
  const { currentUser, logout } = useUser();

  const [filterIndex, setFilterIndex] = useState(0);
  const [handCount, setHandCount] = useState(0);
  const [isRecording, setIsRecording] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);

  const filterMode: FilterMode = FILTER_MODES[filterIndex];

  const cycleFilter = useCallback(() => {
    setFilterIndex((prev) => (prev + 1) % FILTER_MODES.length);
  }, []);

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement) => {
    canvasRef.current = canvas;
  }, []);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
    } else {
      if (canvasRef.current) {
        try {
          // Capture at native canvas FPS
          const stream = canvasRef.current.captureStream(60);

          // Try codecs in descending quality — near-lossless bitrates
          const codecCandidates = [
            { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 50_000_000 },
            { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 30_000_000 },
            { mimeType: 'video/webm',             videoBitsPerSecond: 20_000_000 },
          ];

          let recorder: MediaRecorder | null = null;
          for (const opts of codecCandidates) {
            if (MediaRecorder.isTypeSupported(opts.mimeType)) {
              recorder = new MediaRecorder(stream, opts);
              console.log(`[Record] Using ${opts.mimeType} @ ${opts.videoBitsPerSecond / 1_000_000} Mbps`);
              break;
            }
          }
          if (!recorder) {
            recorder = new MediaRecorder(stream);
            console.warn('[Record] Fallback: no preferred codec supported');
          }

          recordedChunksRef.current = [];

          // Collect chunks every 100ms for smooth accumulation
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedChunksRef.current.push(e.data);
          };

          recorder.onstop = () => {
            const mimeType = recorder?.mimeType || 'video/webm';
            const blob = new Blob(recordedChunksRef.current, { type: mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            document.body.appendChild(a);
            a.style.display = 'none';
            a.href = url;
            a.download = `ReelFilters-${currentUser ?? 'user'}-${new Date().getTime()}.webm`;
            a.click();
            setTimeout(() => {
              URL.revokeObjectURL(url);
              document.body.removeChild(a);
            }, 1000);
          };

          // timeslice = 100ms → data arrives in real-time, not all at the end
          recorder.start(100);
          mediaRecorderRef.current = recorder;
          setIsRecording(true);
        } catch (e) {
          console.error('Failed to start recording:', e);
          alert('Recording is not supported in this browser.');
        }
      }
    }
  }, [isRecording, currentUser]);

  return (
    <div className="app-container">
      {/* User badge + logout */}
      {currentUser && (
        <div className="app-user-bar">
          <span className="app-user-badge">
            <span className="app-user-avatar">{currentUser.charAt(0).toUpperCase()}</span>
            {currentUser}
          </span>
          <button
            id="logout-btn"
            className="app-logout-btn"
            onClick={logout}
            title="Switch user"
            aria-label="Log out"
          >
            Switch user
          </button>
        </div>
      )}

      <main className="main-content">
        <CameraView
          filterMode={filterMode}
          onHandsDetected={setHandCount}
          onCanvasReady={handleCanvasReady}
          onCycleFilter={cycleFilter}
        />

        <FilterLabel filterMode={filterMode} />

        <div className="floating-status">
          <StatusBar
            handCount={handCount}
            isRecording={isRecording}
            onToggleRecord={handleToggleRecord}
          />
        </div>
      </main>
    </div>
  );
}

// ─── Root (handles login gate) ────────────────────────────────────────────────

function AppRouter() {
  const { currentUser } = useUser();

  // isLoggedIn drives which screen is visible
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(!!currentUser);

  function handleLogin() {
    setIsLoggedIn(true);
  }

  if (!isLoggedIn) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return <AppCore />;
}

// ─── App entry (wraps everything in UserProvider) ─────────────────────────────

function App() {
  return (
    <UserProvider>
      <AppRouter />
    </UserProvider>
  );
}

export default App;
