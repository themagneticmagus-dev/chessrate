import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Camera,
  ExternalLink,
  Maximize2,
  Minimize2,
  MonitorUp,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdvantageBar, formatEval } from './components/AdvantageBar';
import { HistoryLedger } from './components/HistoryLedger';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ResultModal } from './components/ResultModal';
import { StreamOverlay } from './components/StreamOverlay';
import { playRatingTone, playWoodClick } from './lib/audio';
import type {
  MoveEvaluation,
  MoveRating,
  MoveRecord,
  OverlayCorner,
} from './types/evaluator';

const STORAGE_KEY = 'tempo_stream_evaluator_v2';
const AUTO_INTERVALS = [5, 8, 15] as const;

interface PersistedState {
  records: MoveRecord[];
  currentEval: number;
  soundEnabled: boolean;
  corner: OverlayCorner;
  goal: string;
}

interface DocumentPiPApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

function getDocumentPiP(): DocumentPiPApi | null {
  if (typeof window === 'undefined') return null;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPiPApi })
    .documentPictureInPicture;
  return api && typeof api.requestWindow === 'function' ? api : null;
}

function loadPersisted(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        records: [],
        currentEval: 0,
        soundEnabled: true,
        corner: 'top-right',
        goal: '',
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const validCorners: OverlayCorner[] = [
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
    ];
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      currentEval:
        typeof parsed.currentEval === 'number' && Number.isFinite(parsed.currentEval)
          ? parsed.currentEval
          : 0,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      corner:
        parsed.corner && validCorners.includes(parsed.corner) ? parsed.corner : 'top-right',
      goal: typeof parsed.goal === 'string' ? parsed.goal : '',
    };
  } catch {
    return {
      records: [],
      currentEval: 0,
      soundEnabled: true,
      corner: 'top-right',
      goal: '',
    };
  }
}

function cloneStylesToWindow(targetWin: Window): void {
  const head = targetWin.document.head;
  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      if (sheet.href) {
        const link = targetWin.document.createElement('link');
        link.rel = 'stylesheet';
        link.href = sheet.href;
        head.appendChild(link);
      } else if (sheet.cssRules) {
        const style = targetWin.document.createElement('style');
        style.textContent = Array.from(sheet.cssRules)
          .map((rule) => rule.cssText)
          .join('\n');
        head.appendChild(style);
      }
    } catch {
      // Ignore cross-origin stylesheet restrictions
    }
  });
  targetWin.document.body.style.margin = '0';
  targetWin.document.body.style.backgroundColor = '#14161b';
  targetWin.document.body.style.color = '#f3f4f6';
  targetWin.document.body.style.overflow = 'hidden';
}

const CORNER_OPTIONS: Array<{ id: OverlayCorner; label: string; title: string }> = [
  { id: 'top-left', label: 'TL', title: 'Top left' },
  { id: 'top-right', label: 'TR', title: 'Top right' },
  { id: 'bottom-left', label: 'BL', title: 'Bottom left' },
  { id: 'bottom-right', label: 'BR', title: 'Bottom right' },
];

export default function App() {
  const initial = useMemo(() => loadPersisted(), []);

  const [records, setRecords] = useState<MoveRecord[]>(initial.records);
  const [currentEval, setCurrentEval] = useState<number>(initial.currentEval);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initial.soundEnabled);
  const [corner, setCorner] = useState<OverlayCorner>(initial.corner);
  const [goal, setGoal] = useState<string>(initial.goal);

  // Stream / screenshot state
  const [isSharing, setIsSharing] = useState(false);
  const [staticImageUrl, setStaticImageUrl] = useState<string | null>(null);
  const [autoEval, setAutoEval] = useState(false);
  const [intervalSec, setIntervalSec] = useState<number>(8);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Evaluation state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<MoveRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSignatureRef = useRef<Uint8Array | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const inFlightRef = useRef(false);

  const latestRecord = records.length > 0 ? records[records.length - 1] : null;
  const hasSource = isSharing || staticImageUrl !== null;

  // Persist user history & overlay preferences
  useEffect(() => {
    try {
      const data: PersistedState = { records, currentEval, soundEnabled, corner, goal };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota issues
    }
  }, [records, currentEval, soundEnabled, corner, goal]);

  // Attach live stream to <video> when mounted
  useEffect(() => {
    const video = videoRef.current;
    if (video && streamRef.current && isSharing) {
      video.srcObject = streamRef.current;
      void video.play().catch(() => {});
    }
  }, [isSharing]);

  // Track fullscreen changes
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Cleanup stream and PiP window on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
    };
  }, []);

  const stopScreenShare = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsSharing(false);
    setAutoEval(false);
    lastSignatureRef.current = null;
  }, []);

  const evaluateFrameData = useCallback(
    async (imageBase64: string, mimeType: 'image/jpeg' | 'image/png' | 'image/webp') => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setIsAnalyzing(true);
      setOverlayVisible(true);
      setErrorMessage(null);
      if (soundEnabled) playWoodClick();

      try {
        const res = await fetch('/api/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64,
            mimeType,
            goal: goal.trim() || undefined,
            previousEval: currentEval,
            history: records.slice(-4).map((r) => ({
              action: r.action,
              rating: r.rating,
              evalScore: r.evalScore,
            })),
          }),
        });

        const data = (await res.json()) as Partial<MoveEvaluation> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not evaluate this screen frame.');
        }
        if (!data.rating || typeof data.evalScore !== 'number' || !data.explanation) {
          throw new Error('Received an incomplete evaluation from the server.');
        }

        const evalDelta =
          typeof data.evalDelta === 'number'
            ? data.evalDelta
            : Math.round((data.evalScore - currentEval) * 10) / 10;

        const record: MoveRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          moveNumber: records.length + 1,
          action: data.action || 'Screen move analyzed',
          rating: data.rating,
          previousEval: currentEval,
          evalScore: data.evalScore,
          evalDelta,
          explanation: data.explanation,
          bestMove: data.bestMove || 'Tighter next move',
          timestamp: Date.now(),
          goal: goal.trim() || undefined,
        };

        setRecords((prev) => [...prev, record]);
        setCurrentEval(data.evalScore);
        setOverlayVisible(true);
        if (soundEnabled) playRatingTone(record.rating);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Unable to analyze this screen frame.';
        setErrorMessage(msg);
      } finally {
        setIsAnalyzing(false);
        inFlightRef.current = false;
      }
    },
    [currentEval, goal, records, soundEnabled],
  );

  // Sample video frame and detect whether content meaningfully changed
  const captureAndEvaluate = useCallback(
    async (force = false) => {
      if (inFlightRef.current) return;

      // Static uploaded/pasted image fallback
      if (!isSharing && staticImageUrl) {
        const match = staticImageUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
        const rawMime = match?.[1];
        const safeMime: 'image/jpeg' | 'image/png' | 'image/webp' =
          rawMime === 'image/png' || rawMime === 'image/webp' ? rawMime : 'image/jpeg';
        await evaluateFrameData(staticImageUrl, safeMime);
        return;
      }

      const video = videoRef.current;
      if (!video || !isSharing || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      // Compute tiny 32x18 luma signature to skip duplicate static frames during auto-eval
      const sigCanvas = document.createElement('canvas');
      sigCanvas.width = 32;
      sigCanvas.height = 18;
      const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });
      if (sigCtx) {
        sigCtx.drawImage(video, 0, 0, 32, 18);
        const pixels = sigCtx.getImageData(0, 0, 32, 18).data;
        const signature = new Uint8Array(32 * 18);
        for (let i = 0; i < signature.length; i++) {
          const offset = i * 4;
          signature[i] = Math.round(
            pixels[offset] * 0.299 + pixels[offset + 1] * 0.587 + pixels[offset + 2] * 0.114,
          );
        }

        if (!force && lastSignatureRef.current) {
          let totalDiff = 0;
          for (let i = 0; i < signature.length; i++) {
            totalDiff += Math.abs(signature[i] - lastSignatureRef.current[i]);
          }
          const avgDiff = totalDiff / signature.length;
          if (avgDiff < 2.2) {
            return; // Screen barely moved — wait for the next real action
          }
        }
        lastSignatureRef.current = signature;
      }

      // Downscale frame for snappy Gemini analysis (max width 1280px)
      const scale = Math.min(1, 1280 / video.videoWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      await evaluateFrameData(dataUrl, 'image/jpeg');
    },
    [evaluateFrameData, isSharing, staticImageUrl],
  );

  // Auto-eval interval loop
  useEffect(() => {
    if (!autoEval || !isSharing) return;
    const id = window.setInterval(() => {
      void captureAndEvaluate(false);
    }, intervalSec * 1000);
    return () => window.clearInterval(id);
  }, [autoEval, isSharing, intervalSec, captureAndEvaluate]);

  // Keyboard shortcut: Space to capture frame when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isInput || selectedRecord) return;
      if (e.code === 'Space' && hasSource && !inFlightRef.current) {
        e.preventDefault();
        void captureAndEvaluate(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasSource, selectedRecord, captureAndEvaluate]);

  // Paste screenshot fallback (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          stopScreenShare();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setStaticImageUrl(reader.result);
              setErrorMessage(null);
              const mime =
                file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
              void evaluateFrameData(reader.result, mime);
            }
          };
          reader.readAsDataURL(file);
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [evaluateFrameData, stopScreenShare]);

  const handleStartScreenShare = async () => {
    setErrorMessage(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setErrorMessage(
        'Screen sharing is not supported in this browser view. Upload or paste a screenshot instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 15, max: 30 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setStaticImageUrl(null);
      lastSignatureRef.current = null;
      setIsSharing(true);
      setOverlayVisible(true);

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          stopScreenShare();
        });
      }

      // Trigger first live evaluation shortly after stream renders
      window.setTimeout(() => {
        void captureAndEvaluate(true);
      }, 900);
    } catch (err: unknown) {
      const errorName = err instanceof Error ? err.name : '';
      if (errorName === 'NotAllowedError') {
        setErrorMessage(
          'Screen share permission was cancelled or blocked by this frame. Open in a standalone tab, or upload/paste a screenshot.',
        );
      } else {
        setErrorMessage(
          'Could not start screen sharing. Try uploading or pasting a screenshot instead.',
        );
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopScreenShare();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setStaticImageUrl(reader.result);
        setErrorMessage(null);
        const mime =
          file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
        void evaluateFrameData(reader.result, mime);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      setErrorMessage('Fullscreen mode is blocked in this preview frame.');
    }
  };

  const handleTogglePopout = async () => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      pipWindowRef.current = null;
      setPipContainer(null);
      return;
    }

    const pipApi = getDocumentPiP();
    if (!pipApi) {
      setErrorMessage(
        'Pop-out overlay windows require Chrome or Edge on desktop. You can still use Fullscreen View right here.',
      );
      return;
    }

    try {
      const win = await pipApi.requestWindow({ width: 390, height: 245 });
      cloneStylesToWindow(win);
      const rootDiv = win.document.createElement('div');
      rootDiv.style.width = '100%';
      rootDiv.style.height = '100%';
      win.document.body.appendChild(rootDiv);
      win.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        setPipContainer(null);
      });
      pipWindowRef.current = win;
      setPipContainer(rootDiv);
    } catch {
      setErrorMessage('Could not open the pop-out overlay window.');
    }
  };

  const handleResetSession = () => {
    setRecords([]);
    setCurrentEval(0);
    setSelectedRecord(null);
    setErrorMessage(null);
    lastSignatureRef.current = null;
  };

  const accuracySummary = useMemo(() => {
    if (records.length === 0) return null;
    const weights: Record<MoveRating, number> = {
      brilliant: 100,
      great: 96,
      best: 92,
      inaccuracy: 65,
      mistake: 35,
      blunder: 10,
    };
    const total = records.reduce((acc, r) => acc + weights[r.rating], 0);
    return Math.round(total / records.length);
  }, [records]);

  return (
    <div className="min-h-screen bg-[#14161b] text-stone-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#14161b]/90 backdrop-blur-md border-b border-white/8">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#stream"
            className="font-display text-xl font-semibold tracking-tight text-stone-100 whitespace-nowrap shrink-0"
          >
            Tempo
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-400">
            <a
              href="#stream"
              className="hover:text-stone-100 transition-colors whitespace-nowrap shrink-0"
            >
              Stream
            </a>
            <a
              href="#history"
              className="hover:text-stone-100 transition-colors whitespace-nowrap shrink-0"
            >
              History
            </a>
            <a
              href="#scale"
              className="hover:text-stone-100 transition-colors whitespace-nowrap shrink-0"
            >
              Scale
            </a>
          </nav>

          <button
            type="button"
            onClick={handleResetSession}
            className="px-4 py-2 text-xs font-semibold text-stone-200 bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Reset Session
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-9 sm:py-12 space-y-14">
        <section id="stream" className="scroll-mt-24 space-y-6">
          {/* Concise Editorial Intro */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-stone-100 leading-[1.08] text-balance">
                Share your screen. Get rated live.
              </h1>
              <p className="mt-3 text-base text-stone-400 leading-relaxed">
                Capture any game, editor, or tab with a floating chess-style rating overlay ready for streaming or screen recording.
              </p>
            </div>

            {records.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-stone-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                <span>
                  {records.length} {records.length === 1 ? 'move' : 'moves'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Eval {formatEval(currentEval)}</span>
                {accuracySummary !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Avg {accuracySummary}%</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Mobile horizontal advantage bar */}
          <div className="md:hidden">
            <AdvantageBar
              score={currentEval}
              lastDelta={latestRecord?.evalDelta ?? null}
              orientation="horizontal"
            />
          </div>

          {/* Error banner */}
          {errorMessage && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-500/12 border border-red-500/30 text-sm text-red-200"
              role="alert"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="p-1 text-red-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Main Broadcast Stage: Advantage Bar + 16:9 Screen Feed + Floating Overlay */}
          <div className="flex items-stretch gap-5">
            <div className="hidden md:flex">
              <AdvantageBar
                score={currentEval}
                lastDelta={latestRecord?.evalDelta ?? null}
                orientation="vertical"
                heightClass="h-full min-h-[380px]"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-4">
              {/* 16:9 Stream Container */}
              <div
                ref={stageRef}
                className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#101216] border border-white/12 shadow-2xl"
              >
                {isSharing ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-contain bg-black"
                  />
                ) : staticImageUrl ? (
                  <img
                    src={staticImageUrl}
                    alt="Uploaded screen frame"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                    <MonitorUp className="w-10 h-10 text-stone-400 mb-4" strokeWidth={1.5} />
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-100">
                      Ready to share
                    </h2>
                    <p className="mt-2 text-sm text-stone-400 max-w-md leading-relaxed">
                      Share a window, game, or tab to display the live chess rating overlay directly on top of your feed. You can also drop or paste a screenshot.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleStartScreenShare()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-100 hover:bg-white text-slate-950 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <MonitorUp className="w-4 h-4" />
                        Share Screen
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-sm font-medium text-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Upload className="w-4 h-4" />
                        Upload Screenshot
                      </button>
                    </div>
                  </div>
                )}

                {/* Live Floating Chess Rating Overlay */}
                {overlayVisible && (
                  <StreamOverlay
                    record={latestRecord}
                    isAnalyzing={isAnalyzing}
                    corner={corner}
                    onDismiss={() => setOverlayVisible(false)}
                  />
                )}

                {/* Subtle fullscreen exit button */}
                {isFullscreen && (
                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black/70 hover:bg-black/85 border border-white/15 text-xs font-medium text-stone-200 backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    Exit Fullscreen
                  </button>
                )}
              </div>

              {/* Stream Control Bar */}
              <div className="rounded-xl bg-[#1c1f26] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                {/* Left: Primary stream actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {isSharing ? (
                    <button
                      type="button"
                      onClick={stopScreenShare}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-red-500/18 hover:bg-red-500/28 border border-red-500/35 text-xs font-semibold text-red-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Stop Sharing
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleStartScreenShare()}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-stone-100 hover:bg-white text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <MonitorUp className="w-3.5 h-3.5" />
                      Share Screen
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!hasSource || isAnalyzing}
                    onClick={() => void captureAndEvaluate(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-stone-100 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {isAnalyzing ? 'Analyzing...' : 'Analyze Frame'}
                  </button>

                  {/* Auto-Eval segmented switch */}
                  <div className="inline-flex items-center gap-1 pl-1 pr-1.5 py-1 rounded-lg bg-[#14161b] border border-white/8">
                    <button
                      type="button"
                      disabled={!isSharing}
                      onClick={() => setAutoEval((prev) => !prev)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                        autoEval
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'text-stone-400 hover:text-stone-100'
                      }`}
                    >
                      {autoEval ? 'Auto On' : 'Auto Off'}
                    </button>
                    {AUTO_INTERVALS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setIntervalSec(sec)}
                        className={`px-2 py-1 rounded-md font-mono text-[11px] tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          intervalSec === sec
                            ? 'bg-white/14 text-stone-100 font-semibold'
                            : 'text-stone-500 hover:text-stone-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Right: Overlay placement & broadcast tools */}
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[#14161b] border border-white/8"
                    aria-label="Overlay corner"
                  >
                    {CORNER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.title}
                        onClick={() => {
                          setCorner(opt.id);
                          setOverlayVisible(true);
                        }}
                        className={`px-2 py-1 rounded-md font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          corner === opt.id
                            ? 'bg-stone-100 text-slate-950 font-bold'
                            : 'text-stone-400 hover:text-stone-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleTogglePopout()}
                    title="Open floating overlay window"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      pipContainer
                        ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                        : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-stone-300 hover:text-stone-100'
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {pipContainer ? 'Close Pop-out' : 'Pop-out'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleFullscreen()}
                    title="Fullscreen stream view"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-stone-300 hover:text-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>

                  <PWAInstallButton />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload screenshot"
                    className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-stone-300 hover:text-stone-100 transition-colors cursor-pointer shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSoundEnabled((prev) => !prev)}
                    aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                    className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-stone-300 hover:text-stone-100 transition-colors cursor-pointer shrink-0"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Optional activity note so AI judges the right context */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                <label
                  htmlFor="activity-goal-input"
                  className="text-xs font-medium text-stone-400 whitespace-nowrap shrink-0"
                >
                  Activity context
                </label>
                <input
                  id="activity-goal-input"
                  type="text"
                  maxLength={300}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Optional: e.g., Playing chess online, live coding React, editing a pitch deck..."
                  className="flex-1 rounded-lg bg-[#1c1f26] border border-white/10 px-3.5 py-2 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-stone-300/60 transition-colors"
                />
                {hasSource && (
                  <span className="text-[11px] text-stone-500 whitespace-nowrap shrink-0 hidden sm:inline">
                    Press Space to rate frame
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Hidden file input for screenshot uploads */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileUpload}
            className="hidden"
          />
        </section>

        {/* Move Ledger & Classification Scale */}
        <HistoryLedger records={records} onSelectRecord={setSelectedRecord} />
      </main>

      <footer className="border-t border-white/8 py-6">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <span>Tempo · Live stream move rating overlay</span>
          <span>Local review history stored in your browser</span>
        </div>
      </footer>

      {/* Detailed modal when clicking any past move in the Move Ledger */}
      {selectedRecord && (
        <ResultModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
        />
      )}

      {/* Document Picture-in-Picture floating overlay portal */}
      {pipContainer &&
        createPortal(
          <StreamOverlay
            record={latestRecord}
            isAnalyzing={isAnalyzing}
            standalone
          />,
          pipContainer,
        )}
      {/* Offline connectivity banner */}
      <OfflineIndicator />
    </div>
  );
}
