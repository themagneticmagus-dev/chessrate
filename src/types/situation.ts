export type AppView = 'monitor' | 'statistics' | 'profiles' | 'history' | 'settings';

export type OverlayCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type FeedbackTone = 'positive' | 'neutral' | 'warning' | 'critical';

export type MoveRating =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'neutral';

export type FeedbackVerbosity = 'all' | 'notable' | 'mistakes';

export type SensitivityLevel = 'low' | 'balanced' | 'high';

export type ModelChoice = 'gemini-helium' | 'gemini-3.5-flash-lite';

export interface CropRegion {
  x: number; // 0..1 normalized
  y: number;
  w: number;
  h: number;
}

export interface ProfileMetricDefinition {
  key: string;
  label: string;
  description: string;
}

export interface GameProfile {
  id: string;
  name: string;
  genre: string;
  description: string;
  detectionHints: string[];
  focusInstructions: string;
  metrics: ProfileMetricDefinition[];
  isCustom?: boolean;
  isUniversal?: boolean;
}

export interface MetricScore {
  key: string;
  label: string;
  score: number; // 0..100
  note: string;
}

export interface SituationAnalysis {
  detectedApp: string;
  detectedGenre: string;
  suggestedProfileId: string;
  confidence: number; // 0..100
  isUncertain: boolean;
  uncertaintyReason: string;
  situationSummary: string;
  observedFacts: string[];
  interpretation: string;
  feedbackTitle: string;
  feedbackMessage: string;
  feedbackTone: FeedbackTone;
  moveRating?: MoveRating;
  isMistake: boolean;
  isBestDecision: boolean;
  performanceDelta: number;
  rating: number; // generalized 0..2600+ scale
  overallScore: number; // 0..100
  metrics: MetricScore[];
  ocrHighlights: string[];
  improvementTip: string;
}

export interface AnalysisEvent extends SituationAnalysis {
  id: string;
  eventNumber: number;
  timestamp: number;
  profileId: string;
  profileName: string;
  previousRating: number;
  sourceLabel: string;
}

export interface RatingTierThreshold {
  id: string;
  label: string;
  min: number;
  max: number | null; // null = infinity (e.g. 2400+)
  colorClass: string;
  bgClass: string;
  borderClass: string;
}

export interface PostSessionReport {
  overallRating: number;
  tierLabel: string;
  totalScore: number;
  bestMoment: string;
  worstMoment: string;
  biggestMistake: string;
  bestDecision: string;
  mostImpressiveAction: string;
  weakestCategory: string;
  strongestCategory: string;
  recommendations: string[];
  summary: string;
}

export interface SessionRecord {
  id: string;
  startedAt: number;
  endedAt: number;
  profileId: string;
  profileName: string;
  detectedApps: string[];
  startingRating: number;
  endingRating: number;
  averageScore: number;
  events: AnalysisEvent[];
  report?: PostSessionReport;
}

export interface AnalyzerSettings {
  autoWatch: boolean;
  cooldownSeconds: number;
  sensitivity: SensitivityLevel;
  feedbackVerbosity: FeedbackVerbosity;
  autoSwitchProfile: boolean;
  maxCaptureWidth: 960 | 1280 | 1600;
  jpegQuality: number;
  blurPreview: boolean;
  pauseWhenHidden: boolean;
  soundEnabled: boolean;
  model: ModelChoice;
  startingRating: number;
  tierThresholds: RatingTierThreshold[];
}
