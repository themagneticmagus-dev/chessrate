import type {
  AnalyzerSettings,
  GameProfile,
  RatingTierThreshold,
} from '../types/situation';

export const DEFAULT_TIER_THRESHOLDS: RatingTierThreshold[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    min: 0,
    max: 400,
    colorClass: 'text-[#a89f94]',
    bgClass: 'bg-[#a89f94]/14',
    borderClass: 'border-[#a89f94]/30',
  },
  {
    id: 'novice',
    label: 'Novice',
    min: 400,
    max: 800,
    colorClass: 'text-[#c9bfb2]',
    bgClass: 'bg-[#c9bfb2]/14',
    borderClass: 'border-[#c9bfb2]/30',
  },
  {
    id: 'developing',
    label: 'Developing',
    min: 800,
    max: 1200,
    colorClass: 'text-[#9ab8c2]',
    bgClass: 'bg-[#9ab8c2]/15',
    borderClass: 'border-[#9ab8c2]/30',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    min: 1200,
    max: 1600,
    colorClass: 'text-[#e5a23a]',
    bgClass: 'bg-[#e5a23a]/15',
    borderClass: 'border-[#e5a23a]/30',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    min: 1600,
    max: 2000,
    colorClass: 'text-[#7cd09a]',
    bgClass: 'bg-[#7cd09a]/15',
    borderClass: 'border-[#7cd09a]/30',
  },
  {
    id: 'expert',
    label: 'Expert',
    min: 2000,
    max: 2200,
    colorClass: 'text-[#c5a8e0]',
    bgClass: 'bg-[#c5a8e0]/15',
    borderClass: 'border-[#c5a8e0]/30',
  },
  {
    id: 'master',
    label: 'Master',
    min: 2200,
    max: 2400,
    colorClass: 'text-[#f0c068]',
    bgClass: 'bg-[#f0c068]/15',
    borderClass: 'border-[#f0c068]/30',
  },
  {
    id: 'exceptional',
    label: 'Exceptional',
    min: 2400,
    max: null,
    colorClass: 'text-[#eb8a7c]',
    bgClass: 'bg-[#eb8a7c]/15',
    borderClass: 'border-[#eb8a7c]/30',
  },
];

export function resolveTier(
  rating: number,
  thresholds: RatingTierThreshold[] = DEFAULT_TIER_THRESHOLDS,
): RatingTierThreshold {
  const safeRating = Number.isFinite(rating) ? Math.max(0, rating) : 0;
  for (let i = thresholds.length - 1; i >= 0; i--) {
    const t = thresholds[i];
    if (safeRating >= t.min) {
      return t;
    }
  }
  return thresholds[0] ?? DEFAULT_TIER_THRESHOLDS[0];
}

export const BUILT_IN_PROFILES: GameProfile[] = [
  {
    id: 'auto',
    name: 'Auto-detect',
    genre: 'Any game or app',
    description:
      'Figures out what’s on your screen and picks the right notes to give on the fly.',
    detectionHints: ['any game', 'any application', 'desktop'],
    focusInstructions:
      'Identify the visible game or application first. Select only performance metrics that genuinely make sense for the visible activity. Never force unrelated metrics (do not score aim in a menu or strategy in a pure rhythm screen).',
    isUniversal: true,
    metrics: [
      { key: 'decision_making', label: 'Decision-Making', description: 'Quality of choices relative to visible options.' },
      { key: 'situational_awareness', label: 'Situational Awareness', description: 'Reading threats, UI cues, timers, and context.' },
      { key: 'positioning', label: 'Positioning', description: 'Spatial safety, angles, or layout organization.' },
      { key: 'efficiency', label: 'Efficiency', description: 'Cleanliness and value per action or second.' },
      { key: 'resource_management', label: 'Resource Management', description: 'Smart handling of health, currency, energy, or time.' },
      { key: 'mechanical_skill', label: 'Mechanical Skill', description: 'Execution precision when observable.' },
      { key: 'risk_assessment', label: 'Risk Assessment', description: 'Balancing upside against visible danger.' },
    ],
  },
  {
    id: 'roblox',
    name: 'Roblox',
    genre: 'All kinds of games',
    description:
      'Works across obbies, fighting games, survival, Doors, and PvP lobbies inside Roblox.',
    detectionHints: ['roblox', 'robux', 'obby', 'blox fruits', 'doors', 'bedwars', 'arsenal'],
    focusInstructions:
      'Identify the specific Roblox experience if visible. Evaluate combat decisions, player positioning relative to enemies/hazards, dodging/movement timing, survival discipline, health/stamina awareness, and whether the player should engage or retreat.',
    metrics: [
      { key: 'decision_making', label: 'Combat Decisions', description: 'Choosing when to engage, block, or retreat.' },
      { key: 'positioning', label: 'Positioning', description: 'Safe spacing, angles, and hazard avoidance.' },
      { key: 'situational_awareness', label: 'Danger Awareness', description: 'Spotting threats, ambushes, and escape routes.' },
      { key: 'mechanical_skill', label: 'Movement & Dodging', description: 'Fluid evasion and timing during encounters.' },
      { key: 'resource_management', label: 'Survival & Health', description: 'Managing HP, tools, cooldowns, and stamina.' },
      { key: 'adaptability', label: 'Adaptability', description: 'Adjusting approach to unexpected threats.' },
    ],
  },
  {
    id: 'limbus',
    name: 'Limbus Company',
    genre: 'Turn-based RPG',
    description:
      'Watches clashes, skill picks, Sin affinities, enemy weaknesses, E.G.O. spend, and boss attacks.',
    detectionHints: ['limbus company', 'sinner', 'clash', 'sanity', 'e.g.o', 'abnormality', 'stagger'],
    focusInstructions:
      'Focus on turn-based tactical reads: clash probability/win indicators, skill selection vs. enemy slash/pierce/blunt and Sin weaknesses/resistances, SP (Sanity) management, E.G.O. resource spending, Stagger thresholds, dangerous unopposed attacks, and chaining skills efficiently. Distinguish actual UI text from visual effects.',
    metrics: [
      { key: 'decision_making', label: 'Skill & Clash Selection', description: 'Picking optimal skills against clash threats.' },
      { key: 'situational_awareness', label: 'Weakness & Threat Read', description: 'Recognizing resistances, stagger, and fatal attacks.' },
      { key: 'resource_management', label: 'Sin & E.G.O. Economy', description: 'Spending Sin affinities and SP responsibly.' },
      { key: 'efficiency', label: 'Turn Efficiency', description: 'Maximizing damage and stagger progress per turn.' },
      { key: 'risk_assessment', label: 'Clash Risk Read', description: 'Avoiding low-odds fatal clashes and unopposed hits.' },
      { key: 'consistency', label: 'Team Synergy', description: 'Keeping Sinner roles and status stacks coordinated.' },
    ],
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    genre: 'Sandbox & survival',
    description:
      'Looks at health, gear, mobs, caving safety, smart inventory habits, and how your builds come together.',
    detectionHints: ['minecraft', 'hearts', 'hotbar', 'creeper', 'nether', 'diamond', 'crafting'],
    focusInstructions:
      'Read hearts, hunger, armor, hotbar tools, biome/lighting danger, mobs, and block layout. Evaluate survival choices (torches, food, shield, escape), resource efficiency, combat positioning, exploration risk, and building technique/proportions when constructing.',
    metrics: [
      { key: 'resource_management', label: 'Resource Management', description: 'Tool durability, food, armor, and hotbar organization.' },
      { key: 'situational_awareness', label: 'Hazard Awareness', description: 'Spotting mobs, lava, darkness, and fall risks.' },
      { key: 'decision_making', label: 'Survival Decisions', description: 'Smart priorities during combat, mining, or nightfall.' },
      { key: 'positioning', label: 'Combat & Movement', description: 'Spacing, cover, water-bucket/block safety.' },
      { key: 'efficiency', label: 'Build & Craft Quality', description: 'Structure, palette, depth, or mining efficiency.' },
      { key: 'risk_assessment', label: 'Risk Assessment', description: 'Avoiding reckless losses of gear or inventory.' },
    ],
  },
  {
    id: 'fps',
    name: 'Shooters',
    genre: 'First-person shooter',
    description:
      'Calls out angles, cover use, crosshair discipline, reload timing, and who to shoot first.',
    detectionHints: ['valorant', 'counter-strike', 'cs2', 'overwatch', 'apex', 'call of duty', 'ammo', 'killfeed'],
    focusInstructions:
      'Evaluate observable positioning, cover usage, peeking angles, crosshair placement, target selection, ammo/reload timing, utility usage, minimap awareness, and tactical risk. Do not invent exact shot accuracy percentages if unseen.',
    metrics: [
      { key: 'positioning', label: 'Positioning & Cover', description: 'Angles, off-angles, and exposure management.' },
      { key: 'mechanical_skill', label: 'Aim & Crosshair', description: 'Visible crosshair discipline and movement control.' },
      { key: 'decision_making', label: 'Target Selection', description: 'Engaging the highest-value visible threat.' },
      { key: 'situational_awareness', label: 'Map & Threat Read', description: 'Tracking killfeed, minimap, and flanks.' },
      { key: 'resource_management', label: 'Utility & Ammo', description: 'Reload timing, abilities, and economy discipline.' },
      { key: 'risk_assessment', label: 'Peeking Risk', description: 'Avoiding unnecessary multi-angle swings.' },
    ],
  },
  {
    id: 'fighting',
    name: 'Fighters',
    genre: '1v1 competitive',
    description:
      'Tracks spacing, patience on defense, meter spending, and punish opportunities.',
    detectionHints: ['street fighter', 'tekken', 'guilty gear', 'smash', 'round', 'ko', 'combo'],
    focusInstructions:
      'Focus on neutral spacing, corner pressure, health lead discipline, super/meter economy, visible blocking/punish timing, and adaptation between rounds.',
    metrics: [
      { key: 'positioning', label: 'Spacing & Footsies', description: 'Controlling range and corner position.' },
      { key: 'decision_making', label: 'Neutral Decisions', description: 'Risk-reward on pokes, jumps, and commitments.' },
      { key: 'mechanical_skill', label: 'Execution & Timing', description: 'Clean punish conversions and reactions when visible.' },
      { key: 'resource_management', label: 'Meter Management', description: 'Spending drive/super bars at decisive moments.' },
      { key: 'adaptability', label: 'Adaptability', description: 'Adjusting to opponent habits.' },
      { key: 'consistency', label: 'Defense & Patience', description: 'Blocking safely without panicking.' },
    ],
  },
  {
    id: 'strategy',
    name: 'Strategy',
    genre: 'RTS, 4X & tactics',
    description:
      'Notices unspent resources, map vision, unit positioning, and when you’re playing too greedy.',
    detectionHints: ['starcraft', 'civilization', 'age of empires', 'tft', 'league', 'gold', 'minimap', 'turn'],
    focusInstructions:
      'Evaluate resource banking vs. spending, map/objective control, unit formations, scouting information, idle builders/units, and macro efficiency.',
    metrics: [
      { key: 'resource_management', label: 'Economy & Macro', description: 'Income growth and avoiding unspent bottlenecks.' },
      { key: 'decision_making', label: 'Strategic Calls', description: 'Tech paths, expansions, and fight selection.' },
      { key: 'positioning', label: 'Unit Positioning', description: 'Formations, high ground, and flanks.' },
      { key: 'situational_awareness', label: 'Map Control', description: 'Vision, objectives, and threat tracking.' },
      { key: 'efficiency', label: 'Action Efficiency', description: 'Minimizing wasted moves or idle units.' },
      { key: 'risk_assessment', label: 'Risk Assessment', description: 'Balancing greed against defense.' },
    ],
  },
  {
    id: 'rhythm',
    name: 'Rhythm',
    genre: 'Timing & flow',
    description:
      'Follows combo streaks, hit judgments, stamina, and dense chart sections.',
    detectionHints: ['osu', 'friday night funkin', 'beat saber', 'arcaea', 'combo', 'perfect', 'miss'],
    focusInstructions:
      'Read visible accuracy %, combo counts, judgment labels (Perfect/Great/Miss), health/drain bar, and chart density. Evaluate consistency and note reading without inventing unseen millisecond offsets.',
    metrics: [
      { key: 'accuracy', label: 'Timing Accuracy', description: 'Visible judgment precision and hit quality.' },
      { key: 'consistency', label: 'Combo Consistency', description: 'Maintaining steady chains without breaks.' },
      { key: 'mechanical_skill', label: 'Execution Control', description: 'Clean handling of dense patterns.' },
      { key: 'situational_awareness', label: 'Pattern Reading', description: 'Tracking upcoming density changes.' },
      { key: 'efficiency', label: 'Flow & Stamina', description: 'Sustaining performance through long sections.' },
    ],
  },
  {
    id: 'survival',
    name: 'Survival',
    genre: 'Supplies & danger',
    description:
      'Keeps an eye on hunger, health, shelter, inventory space, and risky trips out.',
    detectionHints: ['rust', 'subnautica', 'terraria', 'don\'t starve', 'valheim', 'forest', 'hunger', 'thirst'],
    focusInstructions:
      'Focus on vitals (health, hunger, thirst, oxygen, temperature), inventory load, crafting priorities, shelter/light safety, and escaping dangerous encounters.',
    metrics: [
      { key: 'resource_management', label: 'Vitals & Supplies', description: 'Food, water, oxygen, and key material reserves.' },
      { key: 'situational_awareness', label: 'Threat Reading', description: 'Monitoring environmental and enemy hazards.' },
      { key: 'risk_assessment', label: 'Expedition Risk', description: 'Knowing when to retreat with loot safely.' },
      { key: 'decision_making', label: 'Priority Calls', description: 'Balancing crafting, healing, and exploration.' },
      { key: 'efficiency', label: 'Base & Route Efficiency', description: 'Clean progression with minimal wasted effort.' },
    ],
  },
  {
    id: 'non-gaming',
    name: 'Work & apps',
    genre: 'Code, design & writing',
    description:
      'Spots visible bugs, cluttered layouts, confusing wording, and smoother ways to get things done.',
    detectionHints: ['vscode', 'figma', 'chrome', 'docs', 'sheets', 'terminal', 'blender', 'photoshop'],
    focusInstructions:
      'Adapt coaching to non-gaming software: spot visible bugs, messy layouts, unclear copy, inefficient workflows, tab clutter, or strong clean architecture/design choices.',
    metrics: [
      { key: 'efficiency', label: 'Workflow Efficiency', description: 'Clean, direct steps with minimal friction.' },
      { key: 'decision_making', label: 'Approach Quality', description: 'Sound design, code, or communication choices.' },
      { key: 'situational_awareness', label: 'Error & Detail Spot', description: 'Catching visible issues or edge cases.' },
      { key: 'positioning', label: 'Organization & Clarity', description: 'Readable layout, hierarchy, or structure.' },
      { key: 'consistency', label: 'Consistency', description: 'Cohesive style, naming, and execution.' },
    ],
  },
];

export const DEFAULT_SETTINGS: AnalyzerSettings = {
  autoWatch: true,
  cooldownSeconds: 2,
  sensitivity: 'balanced',
  feedbackVerbosity: 'all',
  autoSwitchProfile: true,
  maxCaptureWidth: 960,
  jpegQuality: 0.7,
  blurPreview: false,
  pauseWhenHidden: true,
  soundEnabled: true,
  model: 'gemini-3.5-flash-lite',
  startingRating: 1000,
  tierThresholds: DEFAULT_TIER_THRESHOLDS,
};

export function findProfile(
  profileId: string,
  customProfiles: GameProfile[],
): GameProfile {
  return (
    customProfiles.find((p) => p.id === profileId) ??
    BUILT_IN_PROFILES.find((p) => p.id === profileId) ??
    BUILT_IN_PROFILES[0]
  );
}
