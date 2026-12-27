import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Camera,
  Crop,
  ExternalLink,
  HelpCircle,
  Maximize2,
  Minimize2,
  MonitorUp,
  Pause,
  Play,
  RefreshCw,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { HistoryView } from './components/HistoryView';
import { LiveOverlay } from './components/LiveOverlay';
import { MoveRatingIcon, deriveMoveRating } from './components/MoveRatingIcon';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ProfilesView } from './components/ProfilesView';
import { RegionSelector } from './components/RegionSelector';
import { SettingsView } from './components/SettingsView';
import { StatisticsView } from './components/StatisticsView';
import { BUILT_IN_PROFILES, findProfile, resolveTier } from './data/profiles';
import { playCaptureTick, playFeedbackTone } from './lib/audio';
import {
  clearAllStoredData,
  loadCustomProfiles,
  loadSessions,
  loadSettings,
  saveCustomProfiles,
  saveSessions,
  saveSettings,
} from './lib/storage';
import type {
  AnalysisEvent,
  AnalyzerSettings,
  AppView,
  CropRegion,
  GameProfile,
  OverlayCorner,
  PostSessionReport,
  SessionRecord,
  SituationAnalysis,
} from './types/situation';

const SAMPLE_WIDTH = 48;
const SAMPLE_HEIGHT = 27;
const SAMPLE_POLL_MS = 650;

const SENSITIVITY_THRESHOLDS = {
  low: { action: 6.5, settle: 5.5 },
  balanced: { action: 3.2, settle: 4.5 },
  high: { action: 1.8, settle: 4.0 },
} as const;

const CORNER_OPTIONS: Array<{ id: OverlayCorner; label: string; title: string }> = [
  { id: 'top-left', label: 'TL', title: 'Top Left' },
  { id: 'top-right', label: 'TR', title: 'Top Right' },
  { id: 'bottom-left', label: 'BL', title: 'Bottom Left' },
  { id: 'bottom-right', label: 'BR', title: 'Bottom Right' },
];

interface DocumentPiPApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

function getDocumentPiP(): DocumentPiPApi | null {
  if (typeof window === 'undefined') return null;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPiPApi })
    .documentPictureInPicture;
  return api && typeof api.requestWindow === 'function' ? api : null;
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
  targetWin.document.body.style.backgroundColor = '#141312';
  targetWin.document.body.style.color = '#f2ede4';
  targetWin.document.body.style.overflow = 'hidden';
}

export default function App() {
  const [view, setView] = useState<AppView>('monitor');
  const [settings, setSettings] = useState<AnalyzerSettings>(() => loadSettings());
  const [customProfiles, setCustomProfiles] = useState<GameProfile[]>(() => loadCustomProfiles());
  const [sessions, setSessions] = useState<SessionRecord[]>(() => loadSessions());

  // Active session state
  const [activeProfileId, setActiveProfileId] = useState<string>('auto');
  const [sessionStartedAt, setSessionStartedAt] = useState<number>(() => Date.now());
  const [events, setEvents] = useState<AnalysisEvent[]>([]);
  const [currentRating, setCurrentRating] = useState<number>(settings.startingRating);
  const [contextNote, setContextNote] = useState<string>('');

  // Capture & overlay state
  const [isSharing, setIsSharing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [staticImageUrl, setStaticImageUrl] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [cropRegion, setCropRegion] = useState<CropRegion | null>(null);
  const [selectingRegion, setSelectingRegion] = useState(false);
  const [corner, setCorner] = useState<OverlayCorner>('top-right');
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [motionDetected, setMotionDetected] = useState(false);

  // Async state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSignatureRef = useRef<Uint8Array | null>(null);
  const prevSampleRef = useRef<Uint8Array | null>(null);
  const pendingActionSinceRef = useRef<number | null>(null);
  const lastEvalFinishedAtRef = useRef<number>(0);
  const inFlightRef = useRef(false);
  const pipWindowRef = useRef<Window | null>(null);

  const allProfiles = useMemo(
    () => [...BUILT_IN_PROFILES, ...customProfiles],
    [customProfiles],
  );
  const activeProfile = useMemo(
    () => findProfile(activeProfileId, customProfiles),
    [activeProfileId, customProfiles],
  );
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const currentTier = useMemo(
    () => resolveTier(currentRating, settings.tierThresholds),
    [currentRating, settings.tierThresholds],
  );
  const hasSource = isSharing || staticImageUrl !== null;

  const visibleFeed = useMemo(() => {
    const rev = [...events].reverse();
    if (settings.feedbackVerbosity === 'notable') {
      return rev.filter((e) => e.isBestDecision || e.isMistake || Math.abs(e.performanceDelta) >= 15);
    }
    if (settings.feedbackVerbosity === 'mistakes') {
      return rev.filter((e) => e.isMistake || e.feedbackTone === 'critical' || e.isBestDecision);
    }
    return rev;
  }, [events, settings.feedbackVerbosity]);

  // Persist settings, custom profiles, sessions
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveCustomProfiles(customProfiles), [customProfiles]);
  useEffect(() => saveSessions(sessions), [sessions]);

  // Sync starting rating when session has no events yet
  useEffect(() => {
    if (events.length === 0) {
      setCurrentRating(settings.startingRating);
    }
  }, [settings.startingRating, events.length]);

  // Attach MediaStream to <video>
  useEffect(() => {
    const video = videoRef.current;
    if (video && streamRef.current && isSharing) {
      video.srcObject = streamRef.current;
      void video.play().catch(() => {});
    }
  }, [isSharing, view]);

  // Fullscreen listener
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Cleanup on unmount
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
    setIsPaused(false);
    setMotionDetected(false);
    setSelectingRegion(false);
    lastSignatureRef.current = null;
    prevSampleRef.current = null;
    pendingActionSinceRef.current = null;
  }, []);

  const drawCroppedFrame = useCallback(
    (
      source: HTMLVideoElement | HTMLImageElement,
      natW: number,
      natH: number,
      targetW: number,
      targetH: number,
      ctx: CanvasRenderingContext2D,
    ) => {
      const r = cropRegion ?? { x: 0, y: 0, w: 1, h: 1 };
      ctx.drawImage(
        source,
        r.x * natW,
        r.y * natH,
        r.w * natW,
        r.h * natH,
        0,
        0,
        targetW,
        targetH,
      );
    },
    [cropRegion],
  );

  const analyzeImage = useCallback(
    async (
      imageBase64: string,
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
      label: string,
    ) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setIsAnalyzing(true);
      setOverlayVisible(true);
      setErrorMessage(null);
      if (settings.soundEnabled) playCaptureTick();

      try {
        const res = await fetch('/api/analyze-situation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64,
            mimeType,
            model: settings.model,
            previousRating: currentRating,
            contextNote: contextNote.trim() || undefined,
            activeProfile: {
              id: activeProfile.id,
              name: activeProfile.name,
              genre: activeProfile.genre,
              focusInstructions: activeProfile.focusInstructions,
              metrics: activeProfile.metrics,
            },
            availableProfiles: allProfiles.map((p) => ({
              id: p.id,
              name: p.name,
              genre: p.genre,
              detectionHints: p.detectionHints,
            })),
            recentEvents: events.slice(-4).map((e) => ({
              detectedApp: e.detectedApp,
              situationSummary: e.situationSummary,
              rating: e.rating,
            })),
          }),
        });

        const data = (await res.json()) as Partial<SituationAnalysis> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not analyze this frame.');
        }

        const nextRating = typeof data.rating === 'number' ? data.rating : currentRating;
        const delta =
          typeof data.performanceDelta === 'number' ? data.performanceDelta : nextRating - currentRating;

        const suggestedId = data.suggestedProfileId || 'auto';
        const autoSwitched =
          settings.autoSwitchProfile &&
          !data.isUncertain &&
          (data.confidence ?? 0) >= 75 &&
          suggestedId !== 'auto' &&
          suggestedId !== activeProfileId &&
          allProfiles.some((p) => p.id === suggestedId);

        const resolvedProfile = autoSwitched
          ? findProfile(suggestedId, customProfiles)
          : activeProfile;

        if (autoSwitched) {
          setActiveProfileId(suggestedId);
        }

        const event: AnalysisEvent = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          eventNumber: events.length + 1,
          timestamp: Date.now(),
          profileId: resolvedProfile.id,
          profileName: resolvedProfile.name,
          previousRating: currentRating,
          sourceLabel: label,
          detectedApp: data.detectedApp || 'Unknown',
          detectedGenre: data.detectedGenre || 'General',
          suggestedProfileId: suggestedId,
          confidence: data.confidence ?? 50,
          isUncertain: Boolean(data.isUncertain),
          uncertaintyReason: data.uncertaintyReason || '',
          situationSummary: data.situationSummary || 'Analyzing current situation.',
          observedFacts: Array.isArray(data.observedFacts) ? data.observedFacts : [],
          interpretation: data.interpretation || '',
          feedbackTitle: data.feedbackTitle || 'Situation read',
          feedbackMessage: data.feedbackMessage || '',
          feedbackTone: data.feedbackTone || 'neutral',
          isMistake: Boolean(data.isMistake),
          isBestDecision: Boolean(data.isBestDecision),
          performanceDelta: delta,
          rating: nextRating,
          overallScore: data.overallScore ?? 50,
          metrics: Array.isArray(data.metrics) ? data.metrics : [],
          ocrHighlights: Array.isArray(data.ocrHighlights) ? data.ocrHighlights : [],
          improvementTip: data.improvementTip || '',
        };

        setEvents((prev) => [...prev, event]);
        setCurrentRating(nextRating);
        if (settings.soundEnabled && !event.isUncertain) {
          playFeedbackTone(event.feedbackTone);
        }
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to analyze screen frame.');
      } finally {
        setIsAnalyzing(false);
        setMotionDetected(false);
        lastEvalFinishedAtRef.current = Date.now();
        inFlightRef.current = false;
      }
    },
    [
      activeProfile,
      activeProfileId,
      allProfiles,
      contextNote,
      currentRating,
      customProfiles,
      events,
      settings.autoSwitchProfile,
      settings.model,
      settings.soundEnabled,
    ],
  );

  const captureAndAnalyze = useCallback(
    async (force = false) => {
      if (inFlightRef.current) return;
      if (isPaused && !force) return;

      if (!isSharing && staticImageUrl) {
        const match = staticImageUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
        const rawMime = match?.[1];
        const safeMime: 'image/jpeg' | 'image/png' | 'image/webp' =
          rawMime === 'image/png' || rawMime === 'image/webp' ? rawMime : 'image/jpeg';
        await analyzeImage(staticImageUrl, safeMime, sourceLabel || 'Uploaded screenshot');
        return;
      }

      const video = videoRef.current;
      if (!video || !isSharing || video.videoWidth === 0 || video.videoHeight === 0) return;

      const sigCanvas = document.createElement('canvas');
      sigCanvas.width = SAMPLE_WIDTH;
      sigCanvas.height = SAMPLE_HEIGHT;
      const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });
      if (sigCtx) {
        drawCroppedFrame(video, video.videoWidth, video.videoHeight, SAMPLE_WIDTH, SAMPLE_HEIGHT, sigCtx);
        const pixels = sigCtx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
        const signature = new Uint8Array(SAMPLE_WIDTH * SAMPLE_HEIGHT);
        for (let i = 0; i < signature.length; i++) {
          const offset = i * 4;
          signature[i] = Math.round(
            pixels[offset] * 0.299 + pixels[offset + 1] * 0.587 + pixels[offset + 2] * 0.114,
          );
        }

        const threshold = SENSITIVITY_THRESHOLDS[settings.sensitivity].action;
        if (!force && lastSignatureRef.current) {
          let sum = 0;
          for (let i = 0; i < signature.length; i++) {
            sum += Math.abs(signature[i] - lastSignatureRef.current[i]);
          }
          if (sum / signature.length < threshold) return;
        }
        lastSignatureRef.current = signature;
        prevSampleRef.current = signature;
      }
      pendingActionSinceRef.current = null;

      const cropW = video.videoWidth * (cropRegion?.w ?? 1);
      const cropH = video.videoHeight * (cropRegion?.h ?? 1);
      const scale = Math.min(1, settings.maxCaptureWidth / Math.max(1, cropW));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(cropW * scale));
      canvas.height = Math.max(1, Math.round(cropH * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      drawCroppedFrame(video, video.videoWidth, video.videoHeight, canvas.width, canvas.height, ctx);
      const dataUrl = canvas.toDataURL('image/jpeg', settings.jpegQuality);
      await analyzeImage(dataUrl, 'image/jpeg', sourceLabel || 'Shared screen');
    },
    [
      analyzeImage,
      cropRegion,
      drawCroppedFrame,
      isPaused,
      isSharing,
      settings.jpegQuality,
      settings.maxCaptureWidth,
      settings.sensitivity,
      sourceLabel,
      staticImageUrl,
    ],
  );

  // Continuous motion/action detector for live screen sharing
  useEffect(() => {
    if (!settings.autoWatch || !isSharing || isPaused) {
      setMotionDetected(false);
      pendingActionSinceRef.current = null;
      return;
    }

    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = SAMPLE_WIDTH;
    probeCanvas.height = SAMPLE_HEIGHT;
    const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
    if (!probeCtx) return;

    const avgDiff = (a: Uint8Array, b: Uint8Array) => {
      let s = 0;
      for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
      return s / a.length;
    };

    const id = window.setInterval(() => {
      if (settings.pauseWhenHidden && document.hidden) return;
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
      if (inFlightRef.current) return;

      drawCroppedFrame(video, video.videoWidth, video.videoHeight, SAMPLE_WIDTH, SAMPLE_HEIGHT, probeCtx);
      const pixels = probeCtx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
      const sample = new Uint8Array(SAMPLE_WIDTH * SAMPLE_HEIGHT);
      for (let i = 0; i < sample.length; i++) {
        const offset = i * 4;
        sample[i] = Math.round(
          pixels[offset] * 0.299 + pixels[offset + 1] * 0.587 + pixels[offset + 2] * 0.114,
        );
      }

      const baseline = lastSignatureRef.current;
      const prev = prevSampleRef.current;
      prevSampleRef.current = sample;
      if (!baseline) return;

      const { action: actionThresh, settle: settleThresh } = SENSITIVITY_THRESHOLDS[settings.sensitivity];
      const diffFromLast = avgDiff(sample, baseline);
      const diffFromPrev = prev ? avgDiff(sample, prev) : 0;
      const now = Date.now();
      const cooldownOk = now - lastEvalFinishedAtRef.current >= settings.cooldownSeconds * 1000;

      if (diffFromLast >= actionThresh) {
        if (pendingActionSinceRef.current === null) pendingActionSinceRef.current = now;
        setMotionDetected(true);
        const elapsed = now - pendingActionSinceRef.current;
        const settled = diffFromPrev < settleThresh || elapsed >= 1300;
        if (settled && cooldownOk) {
          pendingActionSinceRef.current = null;
          setMotionDetected(false);
          void captureAndAnalyze(true);
        }
      } else {
        pendingActionSinceRef.current = null;
        setMotionDetected(false);
      }
    }, SAMPLE_POLL_MS);

    return () => window.clearInterval(id);
  }, [
    captureAndAnalyze,
    drawCroppedFrame,
    isPaused,
    isSharing,
    settings.autoWatch,
    settings.cooldownSeconds,
    settings.pauseWhenHidden,
    settings.sensitivity,
  ]);

  // Keyboard shortcut: Space to force-analyze
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT';
      if (isInput || view !== 'monitor') return;
      if (e.code === 'Space' && hasSource && !inFlightRef.current) {
        e.preventDefault();
        void captureAndAnalyze(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [captureAndAnalyze, hasSource, view]);

  // Clipboard image paste (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          stopScreenShare();
          setCropRegion(null);
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setStaticImageUrl(reader.result);
              setSourceLabel('Pasted screenshot');
              const mime =
                file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
              void analyzeImage(reader.result, mime, 'Pasted screenshot');
            }
          };
          reader.readAsDataURL(file);
          return;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [analyzeImage, stopScreenShare]);

  const handleStartOrSwitchShare = async () => {
    setErrorMessage(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setErrorMessage(
        'Screen sharing is unavailable in this embedded preview. Open in a standalone tab, or upload/paste a screenshot.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });

      // Seamlessly replace previous track without losing session ratings/events
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      streamRef.current = stream;
      const [track] = stream.getVideoTracks();
      if (track) {
        setSourceLabel(track.label || 'Shared screen');
        track.addEventListener('ended', () => {
          stopScreenShare();
        });
      }

      setStaticImageUrl(null);
      lastSignatureRef.current = null;
      prevSampleRef.current = null;
      pendingActionSinceRef.current = null;
      setIsSharing(true);
      setIsPaused(false);
      setOverlayVisible(true);
      setView('monitor');

      window.setTimeout(() => {
        void captureAndAnalyze(true);
      }, 900);
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError') {
        setErrorMessage(
          'Screen share permission was cancelled or blocked by this frame. Open in a standalone tab or upload/paste a screenshot.',
        );
      } else {
        setErrorMessage('Could not start screen sharing. Try uploading or pasting a screenshot.');
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopScreenShare();
    setCropRegion(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setStaticImageUrl(reader.result);
        setSourceLabel(file.name);
        setView('monitor');
        const mime =
          file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
        void analyzeImage(reader.result, mime, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const requestSessionReport = async (session: SessionRecord): Promise<PostSessionReport | null> => {
    setIsGeneratingReport(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/session-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileName: session.profileName,
          startingRating: session.startingRating,
          endingRating: session.endingRating,
          model: settings.model,
          events: session.events.map((e) => ({
            detectedApp: e.detectedApp,
            situationSummary: e.situationSummary,
            feedbackTitle: e.feedbackTitle,
            feedbackMessage: e.feedbackMessage,
            rating: e.rating,
            overallScore: e.overallScore,
            performanceDelta: e.performanceDelta,
            isMistake: e.isMistake,
            isBestDecision: e.isBestDecision,
            metrics: e.metrics,
          })),
        }),
      });
      const data = (await res.json()) as Partial<PostSessionReport> & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not generate session report.');
      const tier = resolveTier(session.endingRating, settings.tierThresholds);
      return {
        overallRating: session.endingRating,
        tierLabel: tier.label,
        totalScore: session.averageScore,
        summary: data.summary || 'Session completed.',
        bestMoment: data.bestMoment || 'Not recorded.',
        worstMoment: data.worstMoment || 'Not recorded.',
        biggestMistake: data.biggestMistake || 'None detected.',
        bestDecision: data.bestDecision || 'Not recorded.',
        mostImpressiveAction: data.mostImpressiveAction || 'Not recorded.',
        weakestCategory: data.weakestCategory || 'N/A',
        strongestCategory: data.strongestCategory || 'N/A',
        recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
      };
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate session report.');
      return null;
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleEndAndSaveSession = async () => {
    stopScreenShare();
    if (events.length === 0) {
      setSessionStartedAt(Date.now());
      setCurrentRating(settings.startingRating);
      return;
    }

    const avgScore = Math.round(
      events.reduce((acc, e) => acc + e.overallScore, 0) / events.length,
    );
    const detectedApps = Array.from(
      new Set(events.map((e) => e.detectedApp).filter((a) => a && a !== 'Unknown')),
    );

    const newSession: SessionRecord = {
      id: `session-${Date.now()}`,
      startedAt: sessionStartedAt,
      endedAt: Date.now(),
      profileId: activeProfile.id,
      profileName: activeProfile.name,
      detectedApps,
      startingRating: events[0]?.previousRating ?? settings.startingRating,
      endingRating: currentRating,
      averageScore: avgScore,
      events,
    };

    setSessions((prev) => [newSession, ...prev]);
    setEvents([]);
    setStaticImageUrl(null);
    setSourceLabel('');
    setCropRegion(null);
    setSessionStartedAt(Date.now());
    setCurrentRating(settings.startingRating);
    setView('history');

    const report = await requestSessionReport(newSession);
    if (report) {
      setSessions((prev) =>
        prev.map((s) => (s.id === newSession.id ? { ...s, report } : s)),
      );
    }
  };

  const handleRegenerateReport = async (session: SessionRecord) => {
    const report = await requestSessionReport(session);
    if (report) {
      setSessions((prev) => prev.map((s) => (s.id === session.id ? { ...s, report } : s)));
    }
  };

  const handleToggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      setErrorMessage('Fullscreen is blocked in this preview frame.');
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
      setErrorMessage('Pop-out overlay requires Chrome or Edge on desktop.');
      return;
    }
    try {
      const win = await pipApi.requestWindow({ width: 390, height: 240 });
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
      setErrorMessage('Could not open pop-out overlay window.');
    }
  };

  const handleClearAllData = () => {
    clearAllStoredData();
    setSessions([]);
    setCustomProfiles([]);
    setEvents([]);
    setCurrentRating(1000);
    setActiveProfileId('auto');
  };

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'monitor', label: 'Live' },
    { id: 'statistics', label: 'Stats' },
    { id: 'profiles', label: 'Games' },
    { id: 'history', label: 'Sessions' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="min-h-screen bg-[#141312] text-[#f2ede4] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#141312]/92 backdrop-blur-md border-b border-[#f2ede4]/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('monitor')}
            className="font-display text-xl font-semibold tracking-tight text-[#f2ede4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            GameRate
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[#b4aba0]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === item.id ? 'text-[#f2ede4] font-medium underline underline-offset-8 decoration-[#e5a23a]' : 'hover:text-[#f2ede4]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            disabled={isGeneratingReport}
            onClick={() =>
              events.length > 0 || isSharing
                ? void handleEndAndSaveSession()
                : void handleStartOrSwitchShare()
            }
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              events.length > 0 || isSharing
                ? 'bg-[#d96b5c]/18 hover:bg-[#d96b5c]/28 border border-[#d96b5c]/35 text-[#eb8a7c]'
                : 'bg-[#e5a23a] hover:bg-[#edb252] text-[#181410]'
            }`}
          >
            {isGeneratingReport
              ? 'Writing recap...'
              : events.length > 0
                ? 'Finish session'
                : isSharing
                  ? 'Stop sharing'
                  : 'Share screen'}
          </button>
        </div>

        {/* Mobile quick nav */}
        <div className="md:hidden border-t border-[#f2ede4]/10 px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                view === item.id ? 'text-[#e5a23a] font-semibold' : 'text-[#b4aba0]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-6">
        {errorMessage && (
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#d96b5c]/12 border border-[#d96b5c]/30 text-sm text-[#f3b3a9]"
            role="alert"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 text-[#eb8a7c] shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="p-1 text-[#eb8a7c] hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {view === 'monitor' && (
          <div className="space-y-8">
            {/* Compact Editorial Title Strip */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#f2ede4] leading-tight text-balance">
                  Watch your screen, get honest notes.
                </h1>
                <p className="mt-2 text-sm sm:text-[15px] text-[#b4aba0] leading-relaxed">
                  Share a game, window, or screenshot. You’ll get quick, plain feedback on what’s happening and why a move worked—or didn’t.
                </p>
              </div>
              <div className="flex items-baseline gap-2.5 text-xs text-[#847b71] tabular-nums whitespace-nowrap shrink-0">
                <span className="font-mono text-[#f2ede4] text-xl font-medium">{currentRating}</span>
                <span className={`font-medium ${currentTier.colorClass}`}>{currentTier.label}</span>
                <span aria-hidden="true">·</span>
                <span>{events.length} {events.length === 1 ? 'check' : 'checks'}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left 8 cols: 16:9 Screen Stage + Stream Controls */}
              <div className="lg:col-span-8 space-y-4 min-w-0">
                <div
                  ref={stageRef}
                  className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#0e0d0c] border border-[#f2ede4]/12 shadow-2xl"
                >
                  {isSharing ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-contain bg-black transition-[filter] duration-200 ${
                        settings.blurPreview ? 'blur-xl' : ''
                      }`}
                    />
                  ) : staticImageUrl ? (
                    <img
                      src={staticImageUrl}
                      alt="Captured screen frame"
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-contain bg-black transition-[filter] duration-200 ${
                        settings.blurPreview ? 'blur-xl' : ''
                      }`}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                      <MonitorUp className="w-9 h-9 text-[#e5a23a]/85 mb-3.5" strokeWidth={1.5} />
                      <h2 className="font-display text-2xl font-medium text-[#f2ede4]">
                        Ready whenever you are
                      </h2>
                      <p className="mt-2 text-sm text-[#b4aba0] max-w-md leading-relaxed">
                        Works with Roblox, Limbus Company, Minecraft, shooters, strategy games, rhythm games, or everyday apps. Drop a screenshot or press <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-[#f2ede4]/12 text-[11px] font-mono text-[#f2ede4]">Ctrl+V</kbd> anytime.
                      </p>
                      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => void handleStartOrSwitchShare()}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#e5a23a] hover:bg-[#edb252] text-[#181410] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <MonitorUp className="w-4 h-4" />
                          Share screen
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-[#f2ede4]/12 text-sm font-medium text-[#f2ede4] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Upload className="w-4 h-4" />
                          Upload image
                        </button>
                      </div>
                    </div>
                  )}

                  {hasSource && (
                    <RegionSelector
                      active={selectingRegion}
                      region={cropRegion}
                      onChange={setCropRegion}
                      onDone={() => setSelectingRegion(false)}
                    />
                  )}

                  {overlayVisible && !selectingRegion && (
                    <LiveOverlay
                      event={latestEvent}
                      currentRating={currentRating}
                      thresholds={settings.tierThresholds}
                      isAnalyzing={isAnalyzing}
                      isPaused={isPaused}
                      corner={corner}
                      onDismiss={() => setOverlayVisible(false)}
                    />
                  )}

                  {isFullscreen && (
                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black/75 hover:bg-black/90 border border-[#f2ede4]/15 text-xs font-medium text-[#f2ede4] cursor-pointer"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      Exit fullscreen
                    </button>
                  )}
                </div>

                {/* Controls toolbar — calm matte strip */}
                <div className="py-3 border-y border-[#f2ede4]/10 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleStartOrSwitchShare()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#e5a23a] hover:bg-[#edb252] text-[#181410] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isSharing ? <RefreshCw className="w-3.5 h-3.5" /> : <MonitorUp className="w-3.5 h-3.5" />}
                      {isSharing ? 'Switch window' : 'Share screen'}
                    </button>

                    {isSharing && (
                      <button
                        type="button"
                        onClick={() => setIsPaused((p) => !p)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-[#f2ede4]/12 text-xs font-medium text-[#f2ede4] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        {isPaused ? 'Resume' : 'Pause'}
                      </button>
                    )}

                    {isSharing && (
                      <button
                        type="button"
                        onClick={stopScreenShare}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#d96b5c]/14 hover:bg-[#d96b5c]/24 border border-[#d96b5c]/30 text-xs font-medium text-[#eb8a7c] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        Stop
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!hasSource || isAnalyzing}
                      onClick={() => void captureAndAnalyze(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-[#f2ede4]/12 text-xs font-medium text-[#f2ede4] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {isAnalyzing ? 'Checking...' : 'Check now'}
                    </button>

                    {hasSource && (
                      <button
                        type="button"
                        onClick={() => {
                          if (cropRegion && !selectingRegion) setCropRegion(null);
                          else setSelectingRegion((s) => !s);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          selectingRegion || cropRegion
                            ? 'bg-[#e5a23a]/16 border-[#e5a23a]/40 text-[#f0c068]'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] border-[#f2ede4]/12 text-[#d4ccc2]'
                        }`}
                      >
                        <Crop className="w-3.5 h-3.5" />
                        {selectingRegion ? 'Cancel crop' : cropRegion ? 'Clear crop' : 'Crop area'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, autoWatch: !s.autoWatch }))}
                      className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        settings.autoWatch
                          ? 'bg-[#68be88] text-[#121a15] font-semibold'
                          : 'bg-[#1c1a18] border border-[#f2ede4]/12 text-[#b4aba0] hover:text-[#f2ede4]'
                      }`}
                    >
                      {settings.autoWatch
                        ? isPaused
                          ? 'Auto paused'
                          : motionDetected
                            ? 'Movement seen'
                            : `Auto · ${settings.cooldownSeconds}s`
                        : 'Auto off'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center gap-0.5 pl-2 pr-1 py-1 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/10"
                      aria-label="Note corner position"
                    >
                      <span className="text-[11px] text-[#847b71] mr-1 whitespace-nowrap">
                        Corner
                      </span>
                      {CORNER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          title={`Pin note to ${opt.title}`}
                          onClick={() => {
                            setCorner(opt.id);
                            setOverlayVisible(true);
                          }}
                          className={`px-2 py-1 rounded-md font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                            corner === opt.id
                              ? 'bg-[#f2ede4] text-[#181410] font-semibold'
                              : 'text-[#b4aba0] hover:text-[#f2ede4]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleTogglePopout()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-[#f2ede4]/12 text-xs text-[#d4ccc2] cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Pop out
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      aria-label="Fullscreen stream"
                      className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-[#f2ede4]/12 text-[#d4ccc2] cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Upload image"
                      className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-[#f2ede4]/12 text-[#d4ccc2] cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                    </button>
                    <PWAInstallButton />
                  </div>
                </div>

                {/* Activity note & subtle legend */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <label htmlFor="profile-quick-select" className="text-xs text-[#847b71] whitespace-nowrap shrink-0">
                    Game
                  </label>
                  <select
                    id="profile-quick-select"
                    value={activeProfileId}
                    onChange={(e) => setActiveProfileId(e.target.value)}
                    className="rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3 py-2 text-xs text-[#f2ede4] focus:outline-none focus:border-[#e5a23a]/60"
                  >
                    {allProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={300}
                    value={contextNote}
                    onChange={(e) => setContextNote(e.target.value)}
                    placeholder="Optional note — e.g. Floor 4 boss fight, or trying a new build"
                    className="flex-1 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3.5 py-2 text-xs text-[#f2ede4] placeholder:text-[#847b71] focus:outline-none focus:border-[#e5a23a]/60"
                  />
                </div>
                <p className="text-[11px] text-[#847b71] px-0.5">
                  Corners: <span className="font-mono text-[#b4aba0]">TL</span> top-left · <span className="font-mono text-[#b4aba0]">TR</span> top-right · <span className="font-mono text-[#b4aba0]">BL</span> bottom-left · <span className="font-mono text-[#b4aba0]">BR</span> bottom-right
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  Press <span className="font-mono text-[#b4aba0]">Space</span> to check a frame now.
                </p>
              </div>

              {/* Right 4 cols: Clean open reading column (no stacked dark boxes) */}
              <aside className="lg:col-span-4 space-y-8 lg:pl-2">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#f2ede4]/10">
                    <div>
                      <p className="text-xs text-[#847b71]">On screen</p>
                      <h2 className="font-display text-2xl font-medium text-[#f2ede4] mt-0.5 leading-snug">
                        {latestEvent?.detectedApp || 'Waiting to start'}
                      </h2>
                      <p className="text-xs text-[#b4aba0] mt-0.5">
                        {latestEvent
                          ? `${latestEvent.detectedGenre} · ${latestEvent.confidence}% sure`
                          : `Using ${activeProfile.name}`}
                      </p>
                    </div>
                  </div>

                  {latestEvent?.isUncertain ? (
                    <div className="flex items-start gap-2.5 text-sm text-[#f0c068] py-1">
                      <HelpCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">
                        Hard to read clearly: {latestEvent.uncertaintyReason || 'waiting for a sharper moment on screen.'}
                      </span>
                    </div>
                  ) : latestEvent ? (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-[#847b71]">What’s happening</p>
                          <MoveRatingIcon rating={deriveMoveRating(latestEvent)} size="sm" showLabel />
                        </div>
                        <p className="text-sm text-[#f2ede4] leading-relaxed">
                          {latestEvent.situationSummary}
                        </p>
                      </div>

                      {latestEvent.observedFacts.length > 0 && (
                        <div className="pt-4 border-t border-[#f2ede4]/10 space-y-2">
                          <p className="text-xs font-medium text-[#e5a23a]">
                            What I see
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#d4ccc2] list-disc list-inside">
                            {latestEvent.observedFacts.map((fact, idx) => (
                              <li key={idx} className="leading-relaxed">{fact}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {latestEvent.interpretation && (
                        <div className="pt-4 border-t border-[#f2ede4]/10 space-y-1.5">
                          <p className="text-xs text-[#847b71]">My read</p>
                          <p className="text-xs text-[#d4ccc2] leading-relaxed">
                            {latestEvent.interpretation}
                          </p>
                        </div>
                      )}

                      {latestEvent.metrics.length > 0 && (
                        <div className="pt-4 border-t border-[#f2ede4]/10 space-y-3">
                          <p className="text-xs text-[#847b71]">Breakdown</p>
                          {latestEvent.metrics.map((m) => (
                            <div key={m.key} className="space-y-1">
                              <div className="flex items-baseline justify-between gap-2 text-xs">
                                <span className="text-[#f2ede4] truncate">{m.label}</span>
                                <span className="font-mono tabular-nums text-[#b4aba0] shrink-0">
                                  {m.score}
                                </span>
                              </div>
                              <div className="h-1 w-full rounded-full bg-[#f2ede4]/[0.08] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#e5a23a] origin-left transition-transform duration-500"
                                  style={{ width: '100%', transform: `scaleX(${Math.max(0.02, m.score / 100)})` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-[#847b71] leading-relaxed">
                      Once your screen is shared or you paste a screenshot, live reads and notes will appear right here.
                    </p>
                  )}
                </div>

                {/* Running notes list */}
                <div className="pt-6 border-t border-[#f2ede4]/10 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-medium text-[#f2ede4]">
                      Notes
                    </h3>
                    <span className="text-[11px] text-[#847b71] font-mono tabular-nums">
                      {visibleFeed.length}
                    </span>
                  </div>

                  {visibleFeed.length === 0 ? (
                    <p className="text-xs text-[#847b71] leading-relaxed">
                      New callouts collect here as you play or work.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#f2ede4]/8 max-h-[300px] overflow-y-auto pr-1">
                      {visibleFeed.slice(0, 8).map((ev) => {
                        const toneText =
                          ev.isUncertain
                            ? 'text-[#847b71]'
                            : ev.feedbackTone === 'positive'
                              ? 'text-[#7cd09a]'
                              : ev.feedbackTone === 'critical'
                                ? 'text-[#eb8a7c]'
                                : ev.feedbackTone === 'warning'
                                  ? 'text-[#f0c068]'
                                  : 'text-[#e5a23a]';
                        return (
                          <div key={ev.id} className="py-3.5 first:pt-1 last:pb-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {!ev.isUncertain && (
                                  <MoveRatingIcon rating={deriveMoveRating(ev)} size="sm" />
                                )}
                                <p className={`text-xs font-semibold truncate ${toneText}`}>
                                  {ev.isUncertain ? 'Hard to read' : ev.feedbackTitle}
                                </p>
                              </div>
                              <span
                                className={`font-mono text-[11px] tabular-nums shrink-0 ${
                                  ev.performanceDelta > 0
                                    ? 'text-[#7cd09a]'
                                    : ev.performanceDelta < 0
                                      ? 'text-[#eb8a7c]'
                                      : 'text-[#847b71]'
                                }`}
                              >
                                {ev.performanceDelta > 0 ? '+' : ''}
                                {ev.performanceDelta}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#d4ccc2] leading-relaxed">
                              {ev.isUncertain ? ev.uncertaintyReason : ev.feedbackMessage}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {view === 'statistics' && (
          <StatisticsView
            events={events}
            startingRating={events[0]?.previousRating ?? settings.startingRating}
            currentRating={currentRating}
            thresholds={settings.tierThresholds}
            activeProfileName={activeProfile.name}
          />
        )}

        {view === 'profiles' && (
          <ProfilesView
            activeProfileId={activeProfileId}
            detectedApp={latestEvent?.detectedApp ?? null}
            customProfiles={customProfiles}
            onSelectProfile={(id) => {
              setActiveProfileId(id);
              setView('monitor');
            }}
            onAddCustomProfile={(p) => setCustomProfiles((prev) => [...prev, p])}
            onDeleteCustomProfile={(id) => {
              setCustomProfiles((prev) => prev.filter((p) => p.id !== id));
              if (activeProfileId === id) setActiveProfileId('auto');
            }}
          />
        )}

        {view === 'history' && (
          <HistoryView
            sessions={sessions}
            thresholds={settings.tierThresholds}
            isGeneratingReport={isGeneratingReport}
            onGenerateReport={(s) => void handleRegenerateReport(s)}
            onDeleteSession={(id) => setSessions((prev) => prev.filter((s) => s.id !== id))}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            settings={settings}
            onChange={setSettings}
            onClearAllData={handleClearAllData}
          />
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileUpload}
          className="hidden"
        />
      </main>

      <footer className="border-t border-[#f2ede4]/10 py-6 mt-8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-[#847b71]">
          <span>GameRate · Only watches, never touches your game</span>
          <span>Everything stays saved in this browser</span>
        </div>
      </footer>

      {pipContainer &&
        createPortal(
          <LiveOverlay
            event={latestEvent}
            currentRating={currentRating}
            thresholds={settings.tierThresholds}
            isAnalyzing={isAnalyzing}
            isPaused={isPaused}
            standalone
          />,
          pipContainer,
        )}

      <OfflineIndicator />
    </div>
  );
}
