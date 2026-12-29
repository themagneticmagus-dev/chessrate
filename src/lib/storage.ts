import { DEFAULT_SETTINGS, DEFAULT_TIER_THRESHOLDS } from '../data/profiles';
import type {
  AnalyzerSettings,
  GameProfile,
  SessionRecord,
} from '../types/situation';

const KEYS = {
  sessions: 'situation_iq_sessions_v1',
  customProfiles: 'situation_iq_custom_profiles_v1',
  settings: 'situation_iq_settings_v1',
} as const;

export function loadSessions(): SessionRecord[] {
  try {
    const raw = window.localStorage.getItem(KEYS.sessions);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: SessionRecord[]): void {
  try {
    window.localStorage.setItem(KEYS.sessions, JSON.stringify(sessions.slice(0, 50)));
  } catch {
    // Ignore storage quota limitations gracefully
  }
}

export function loadCustomProfiles(): GameProfile[] {
  try {
    const raw = window.localStorage.getItem(KEYS.customProfiles);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GameProfile[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomProfiles(profiles: GameProfile[]): void {
  try {
    window.localStorage.setItem(KEYS.customProfiles, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota limitations
  }
}

export function loadSettings(): AnalyzerSettings {
  try {
    const raw = window.localStorage.getItem(KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AnalyzerSettings>;
    const validModel =
      parsed.model === 'gemini-helium' || parsed.model === 'gemini-3.5-flash-lite'
        ? parsed.model
        : DEFAULT_SETTINGS.model;
    const validWidth =
      parsed.maxCaptureWidth === 960 ||
      parsed.maxCaptureWidth === 1280 ||
      parsed.maxCaptureWidth === 1600
        ? parsed.maxCaptureWidth
        : DEFAULT_SETTINGS.maxCaptureWidth;
    const rawQuality = typeof parsed.jpegQuality === 'number' ? parsed.jpegQuality : DEFAULT_SETTINGS.jpegQuality;
    const validQuality = Number.isFinite(rawQuality)
      ? Math.max(0.4, Math.min(0.95, rawQuality))
      : DEFAULT_SETTINGS.jpegQuality;
    const rawCooldown =
      typeof parsed.cooldownSeconds === 'number' ? parsed.cooldownSeconds : DEFAULT_SETTINGS.cooldownSeconds;
    const validCooldown = Number.isFinite(rawCooldown)
      ? Math.max(0, Math.min(30, rawCooldown))
      : DEFAULT_SETTINGS.cooldownSeconds;
    const rawStart =
      typeof parsed.startingRating === 'number' ? parsed.startingRating : DEFAULT_SETTINGS.startingRating;
    const validStart = Number.isFinite(rawStart)
      ? Math.max(0, Math.min(3000, rawStart))
      : DEFAULT_SETTINGS.startingRating;

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      model: validModel,
      maxCaptureWidth: validWidth,
      jpegQuality: validQuality,
      cooldownSeconds: validCooldown,
      startingRating: validStart,
      tierThresholds:
        Array.isArray(parsed.tierThresholds) && parsed.tierThresholds.length === 8
          ? parsed.tierThresholds
          : DEFAULT_TIER_THRESHOLDS,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AnalyzerSettings): void {
  try {
    window.localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota limitations
  }
}

export function clearAllStoredData(): void {
  try {
    window.localStorage.removeItem(KEYS.sessions);
    window.localStorage.removeItem(KEYS.customProfiles);
    window.localStorage.removeItem(KEYS.settings);
  } catch {
    // Ignore
  }
}
