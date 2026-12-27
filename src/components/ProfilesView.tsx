import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { BUILT_IN_PROFILES } from '../data/profiles';
import type { GameProfile } from '../types/situation';

interface ProfilesViewProps {
  activeProfileId: string;
  detectedApp: string | null;
  customProfiles: GameProfile[];
  onSelectProfile: (id: string) => void;
  onAddCustomProfile: (profile: GameProfile) => void;
  onDeleteCustomProfile: (id: string) => void;
}

export function ProfilesView({
  activeProfileId,
  detectedApp,
  customProfiles,
  onSelectProfile,
  onAddCustomProfile,
  onDeleteCustomProfile,
}: ProfilesViewProps) {
  const [name, setName] = useState('');
  const [genre, setGenre] = useState('');
  const [hints, setHints] = useState('');
  const [focus, setFocus] = useState('');
  const [metricsInput, setMetricsInput] = useState(
    'Decision-Making, Positioning, Situational Awareness, Resource Management',
  );
  const [formOpen, setFormOpen] = useState(false);

  const allProfiles = [...BUILT_IN_PROFILES, ...customProfiles];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const metricLabels = metricsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 7);

    const newProfile: GameProfile = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      genre: genre.trim() || 'Custom Game',
      description: focus.trim() || `Custom analysis profile for ${trimmedName}.`,
      detectionHints: hints
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      focusInstructions:
        focus.trim() ||
        `Evaluate gameplay decisions, positioning, awareness, and efficiency in ${trimmedName}.`,
      isCustom: true,
      metrics: (metricLabels.length > 0 ? metricLabels : ['Decision-Making', 'Efficiency']).map(
        (label) => ({
          key: label.toLowerCase().replace(/\W+/g, '_'),
          label,
          description: `Custom performance metric: ${label}.`,
        }),
      ),
    };

    onAddCustomProfile(newProfile);
    onSelectProfile(newProfile.id);
    setName('');
    setGenre('');
    setHints('');
    setFocus('');
    setFormOpen(false);
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#f2ede4] tracking-tight">
            Game profiles
          </h2>
          <p className="mt-1.5 text-sm text-[#b4aba0] max-w-xl">
            Pick one yourself, or leave it on Auto-detect and it’ll switch as you jump between games.
            {detectedApp && (
              <>
                <span className="mx-1.5 text-[#847b71]" aria-hidden="true">·</span>
                <span>
                  Last seen: <span className="text-[#f2ede4]">{detectedApp}</span>
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#e5a23a] hover:bg-[#edb252] text-[#181410] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {formOpen ? 'Cancel' : 'Add custom game'}
        </button>
      </div>

      {/* Custom Profile Creator */}
      {formOpen && (
        <form
          onSubmit={handleCreate}
          className="py-6 border-y border-[#e5a23a]/30 space-y-4 max-w-3xl"
        >
          <h3 className="font-display text-xl font-medium text-[#f2ede4]">
            Add a game or app
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cp-name" className="block text-xs font-medium text-[#d4ccc2] mb-1.5">
                Name
              </label>
              <input
                id="cp-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Elden Ring, Balatro, Blender..."
                className="w-full rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3.5 py-2 text-sm text-[#f2ede4] placeholder:text-[#847b71] focus:outline-none focus:border-[#e5a23a]/70"
              />
            </div>
            <div>
              <label htmlFor="cp-genre" className="block text-xs font-medium text-[#d4ccc2] mb-1.5">
                Type or genre
              </label>
              <input
                id="cp-genre"
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Deckbuilder, action RPG..."
                className="w-full rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3.5 py-2 text-sm text-[#f2ede4] placeholder:text-[#847b71] focus:outline-none focus:border-[#e5a23a]/70"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cp-hints" className="block text-xs font-medium text-[#d4ccc2] mb-1.5">
              Words that help spot it <span className="text-[#847b71] font-normal">(comma-separated)</span>
            </label>
            <input
              id="cp-hints"
              type="text"
              value={hints}
              onChange={(e) => setHints(e.target.value)}
              placeholder="joker, blinds, chips, mult"
              className="w-full rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3.5 py-2 text-sm text-[#f2ede4] placeholder:text-[#847b71] focus:outline-none focus:border-[#e5a23a]/70"
            />
          </div>

          <div>
            <label htmlFor="cp-metrics" className="block text-xs font-medium text-[#d4ccc2] mb-1.5">
              Things to keep score on <span className="text-[#847b71] font-normal">(comma-separated)</span>
            </label>
            <input
              id="cp-metrics"
              type="text"
              value={metricsInput}
              onChange={(e) => setMetricsInput(e.target.value)}
              className="w-full rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3.5 py-2 text-sm text-[#f2ede4] placeholder:text-[#847b71] focus:outline-none focus:border-[#e5a23a]/70"
            />
          </div>

          <div>
            <label htmlFor="cp-focus" className="block text-xs font-medium text-[#d4ccc2] mb-1.5">
              What should I pay attention to?
            </label>
            <textarea
              id="cp-focus"
              rows={3}
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="Tell me what matters most when watching this game or app..."
              className="w-full resize-none rounded-lg bg-[#1c1a18] border border-[#f2ede4]/12 px-3.5 py-2 text-sm text-[#f2ede4] placeholder:text-[#847b71] focus:outline-none focus:border-[#e5a23a]/70"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#f2ede4] hover:bg-white text-[#181410] text-xs font-semibold transition-colors cursor-pointer"
            >
              Save & switch to it
            </button>
          </div>
        </form>
      )}

      {/* Open editorial list grid — subtle hairline cards, single depth */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8 border-t border-[#f2ede4]/10 pt-8">
        {allProfiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          return (
            <div
              key={profile.id}
              className={`pb-6 border-b flex flex-col justify-between gap-4 transition-colors ${
                isActive ? 'border-[#e5a23a]/70' : 'border-[#f2ede4]/10'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-medium text-[#f2ede4] truncate">
                      {profile.name}
                    </h3>
                    <p className="text-xs text-[#847b71] mt-0.5">
                      {profile.genre}
                      {profile.isCustom && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-[#e5a23a]">Custom</span>
                        </>
                      )}
                    </p>
                  </div>
                  {profile.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomProfile(profile.id)}
                      aria-label={`Delete ${profile.name} profile`}
                      className="p-1.5 rounded-md text-[#847b71] hover:text-[#eb8a7c] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[#b4aba0]">
                  {profile.description}
                </p>

                <p className="mt-3 text-xs text-[#847b71] leading-relaxed">
                  {profile.metrics.map((m) => m.label).join(' · ')}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectProfile(profile.id)}
                className={`self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#e5a23a]/16 text-[#f0c068] border border-[#e5a23a]/40'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] text-[#f2ede4] border border-[#f2ede4]/10'
                }`}
              >
                {isActive && <Check className="w-3.5 h-3.5" />}
                {isActive ? 'Using this' : 'Use profile'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
