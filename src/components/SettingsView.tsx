import { DEFAULT_SETTINGS, DEFAULT_TIER_THRESHOLDS } from '../data/profiles';
import type {
  AnalyzerSettings,
  FeedbackVerbosity,
  ModelChoice,
  SensitivityLevel,
} from '../types/situation';

interface SettingsViewProps {
  settings: AnalyzerSettings;
  onChange: (next: AnalyzerSettings) => void;
  onClearAllData: () => void;
}

export function SettingsView({
  settings,
  onChange,
  onClearAllData,
}: SettingsViewProps) {
  const patch = <K extends keyof AnalyzerSettings>(key: K, value: AnalyzerSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const updateTierMin = (index: number, minVal: number) => {
    const next = settings.tierThresholds.map((t, i) => {
      if (i === index) return { ...t, min: Math.max(0, minVal) };
      if (i === index - 1) return { ...t, max: Math.max(0, minVal) };
      return t;
    });
    patch('tierThresholds', next);
  };

  return (
    <div className="space-y-10 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f2ede4] tracking-tight">
            Settings
          </h2>
          <p className="mt-1.5 text-sm text-[#b4aba0]">
            Adjust how often it checks your screen, how ratings work, and what gets saved.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange(DEFAULT_SETTINGS)}
          className="px-3.5 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-[#f2ede4]/12 text-xs font-medium text-[#d4ccc2] hover:text-[#f2ede4] transition-colors cursor-pointer"
        >
          Reset to defaults
        </button>
      </div>

      {/* Timing & Capture */}
      <section className="pt-8 border-t border-[#f2ede4]/10 space-y-6">
        <h3 className="font-display text-xl font-medium text-[#f2ede4]">
          Screen checks
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-medium text-[#b4aba0] mb-2">
              How big a change triggers a check
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/10">
              {(['low', 'balanced', 'high'] as SensitivityLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => patch('sensitivity', lvl)}
                  className={`py-2 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                    settings.sensitivity === lvl
                      ? 'bg-[#e5a23a] text-[#181410] font-semibold'
                      : 'text-[#b4aba0] hover:text-[#f2ede4]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b4aba0] mb-2">
              Wait between checks
            </label>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/10">
              {[2, 4, 8, 15].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => patch('cooldownSeconds', sec)}
                  className={`py-2 rounded-md font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                    settings.cooldownSeconds === sec
                      ? 'bg-[#e5a23a] text-[#181410] font-semibold'
                      : 'text-[#b4aba0] hover:text-[#f2ede4]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b4aba0] mb-2">
              Screenshot width
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/10">
              {([960, 1280, 1600] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => patch('maxCaptureWidth', w)}
                  className={`py-2 rounded-md font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                    settings.maxCaptureWidth === w
                      ? 'bg-[#f2ede4] text-[#181410] font-semibold'
                      : 'text-[#b4aba0] hover:text-[#f2ede4]'
                  }`}
                >
                  {w}px
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b4aba0] mb-2">
              Notes to show in feed
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/10">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'notable', label: 'Notable' },
                  { id: 'mistakes', label: 'Slip-ups' },
                ] as Array<{ id: FeedbackVerbosity; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch('feedbackVerbosity', opt.id)}
                  className={`py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    settings.feedbackVerbosity === opt.id
                      ? 'bg-[#f2ede4] text-[#181410] font-semibold'
                      : 'text-[#b4aba0] hover:text-[#f2ede4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Speed vs Detail (no internal model IDs exposed) */}
      <section className="pt-8 border-t border-[#f2ede4]/10 space-y-4">
        <h3 className="font-display text-xl font-medium text-[#f2ede4]">
          Speed vs. detail
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(
            [
              {
                id: 'gemini-3.5-flash-lite',
                label: 'Quick (default)',
                desc: 'Fastest replies with minimal delay — built for live screen checks during matches.',
              },
              {
                id: 'gemini-helium',
                label: 'Thorough',
                desc: 'Better at reading tiny UI text and subtle plays while staying snappy.',
              },
            ] as Array<{ id: ModelChoice; label: string; desc: string }>
          ).map((m) => {
            const active = settings.model === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => patch('model', m.id)}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1c1a18] border-[#e5a23a]/60'
                    : 'bg-transparent border-[#f2ede4]/12 hover:border-[#f2ede4]/25'
                }`}
              >
                <p className={`text-sm font-semibold ${active ? 'text-[#f0c068]' : 'text-[#f2ede4]'}`}>
                  {m.label}
                </p>
                <p className="mt-1 text-xs text-[#b4aba0] leading-relaxed">{m.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Configurable Rating Scale */}
      <section className="pt-8 border-t border-[#f2ede4]/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-medium text-[#f2ede4]">
              Rating scale
            </h3>
            <p className="text-xs text-[#847b71] mt-0.5">
              General tiers for tracking progress — not official chess Elo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => patch('tierThresholds', DEFAULT_TIER_THRESHOLDS)}
            className="text-xs text-[#e5a23a] hover:text-[#f0c068] cursor-pointer"
          >
            Reset tiers
          </button>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="start-rating-input" className="text-sm text-[#d4ccc2]">
            Start new sessions at
          </label>
          <input
            id="start-rating-input"
            type="number"
            min={0}
            max={2600}
            step={50}
            value={settings.startingRating}
            onChange={(e) => patch('startingRating', Math.max(0, Number(e.target.value) || 0))}
            className="w-28 rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3 py-1.5 font-mono text-sm tabular-nums text-[#f2ede4]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4 pt-2">
          {settings.tierThresholds.map((tier, idx) => (
            <div
              key={tier.id}
              className="pb-3 border-b border-[#f2ede4]/10 space-y-1.5"
            >
              <span className={`text-xs font-medium ${tier.colorClass}`}>
                {tier.label}
              </span>
              <div className="flex items-center gap-1.5 font-mono text-xs text-[#847b71] tabular-nums">
                <input
                  type="number"
                  disabled={idx === 0}
                  value={tier.min}
                  step={50}
                  onChange={(e) => updateTierMin(idx, Number(e.target.value) || 0)}
                  className="w-16 rounded bg-[#1c1a18] border border-[#f2ede4]/10 px-1.5 py-0.5 text-[#f2ede4] disabled:opacity-50"
                />
                <span>{tier.max === null ? '+' : `– ${tier.max}`}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy & Extras */}
      <section className="pt-8 border-t border-[#f2ede4]/10 space-y-4">
        <h3 className="font-display text-xl font-medium text-[#f2ede4]">
          Privacy & extras
        </h3>

        <div className="divide-y divide-[#f2ede4]/8">
          {(
            [
              {
                key: 'autoSwitchProfile',
                title: 'Switch game profiles automatically',
                desc: 'Changes the active profile on its own when it’s fairly sure what you’re playing.',
              },
              {
                key: 'blurPreview',
                title: 'Blur the preview here',
                desc: 'Keeps the preview blurred in this window while still reading the screen.',
              },
              {
                key: 'pauseWhenHidden',
                title: 'Pause when you leave this tab',
                desc: 'Saves battery and avoids unnecessary checks while you’re doing something else.',
              },
              {
                key: 'soundEnabled',
                title: 'Quiet sound cues',
                desc: 'Plays a soft chime for strong calls and warnings.',
              },
            ] as const
          ).map((item) => {
            const enabled = settings[item.key];
            return (
              <div
                key={item.key}
                className="py-4 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-medium text-[#f2ede4]">{item.title}</p>
                  <p className="text-xs text-[#847b71] mt-0.5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => patch(item.key, !enabled)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    enabled
                      ? 'bg-[#e5a23a] text-[#181410]'
                      : 'bg-[#1c1a18] text-[#847b71] border border-[#f2ede4]/12'
                  }`}
                >
                  {enabled ? 'On' : 'Off'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-6 border-t border-[#f2ede4]/10 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#847b71]">
            Sessions and custom games only live in this browser — nothing gets uploaded to an account.
          </p>
          <button
            type="button"
            onClick={onClearAllData}
            className="px-4 py-2 rounded-lg bg-[#d96b5c]/14 hover:bg-[#d96b5c]/24 border border-[#d96b5c]/35 text-xs font-medium text-[#eb8a7c] transition-colors cursor-pointer whitespace-nowrap"
          >
            Clear saved data
          </button>
        </div>
      </section>
    </div>
  );
}
