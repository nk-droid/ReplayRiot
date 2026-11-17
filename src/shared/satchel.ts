import type { BossRelicId, Loadout, PlayerProfile, SpoilId } from './api';
import { isRecord } from './guards';
import type { LevelDef } from './levels';

export type SpoilMeta = {
  id: SpoilId;
  name: string;
  category:
    | 'offense'
    | 'interrupt'
    | 'quiver'
    | 'chain'
    | 'corruption'
    | 'defense'
    | 'window'
    | 'progression';
  summary: string;
  chargesPerReward: number;
  stackCap: number;
};

export type BossRelicMeta = {
  id: BossRelicId;
  name: string;
  category:
    | 'damage'
    | 'interrupt'
    | 'control'
    | 'defense'
    | 'corruption'
    | 'window'
    | 'anti-time'
    | 'info';
  strength: string;
  summary: string;
  usesPerReward: number;
  stackCap: number;
};

export const SPOILS: Record<SpoilId, SpoilMeta> = {
  'ember-tip': {
    id: 'ember-tip',
    name: 'Ember Tip',
    category: 'offense',
    summary:
      'Arrows burn deeper: +1 extra non-Phase-Break seal on a weak-point hit.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'lull-feather': {
    id: 'lull-feather',
    name: 'Lull Feather',
    category: 'interrupt',
    summary: 'Silences an enemy or interrupts one boss attack cast.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'spare-quiver': {
    id: 'spare-quiver',
    name: 'Spare Quiver',
    category: 'quiver',
    summary: 'Adds +1 extra Stun Arrow to your starting quiver.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'riveted-link': {
    id: 'riveted-link',
    name: 'Riveted Link',
    category: 'chain',
    summary:
      'Reinforces tied chains: +25% tether duration before enemies rip free.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'clarity-salt': {
    id: 'clarity-salt',
    name: 'Clarity Salt',
    category: 'corruption',
    summary: 'Shields echoes from one corruption exposure this run.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'aegis-pip': {
    id: 'aegis-pip',
    name: 'Aegis Pip',
    category: 'defense',
    summary: 'Absorbs one non-pit hazard or boss strike during a run.',
    chargesPerReward: 1,
    stackCap: 3,
  },
  'hourglass-grain': {
    id: 'hourglass-grain',
    name: 'Hourglass Grain',
    category: 'window',
    summary: 'Extends boss stagger and weak-point expose windows by +20%.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'frost-arrow': {
    id: 'frost-arrow',
    name: 'Frost Arrow',
    category: 'interrupt',
    summary: 'Chills limbs and joints on hit (+20% stagger window).',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'spark-arrow': {
    id: 'spark-arrow',
    name: 'Spark Arrow',
    category: 'chain',
    summary:
      'Energizes arc switches and conducts briefly through struck targets.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'snare-arrow': {
    id: 'snare-arrow',
    name: 'Snare Arrow',
    category: 'offense',
    summary: 'Pins a struck patrol in place for 1.5 s.',
    chargesPerReward: 2,
    stackCap: 4,
  },
  'rift-fragment': {
    id: 'rift-fragment',
    name: 'Rift Fragment',
    category: 'progression',
    summary: 'Banked silver map shard to unlock later regions earlier.',
    chargesPerReward: 1,
    stackCap: 99,
  },
};

export const BOSS_RELICS: Record<BossRelicId, BossRelicMeta> = {
  'gearbreaker-bolts': {
    id: 'gearbreaker-bolts',
    name: 'Gearbreaker Bolts',
    category: 'damage',
    strength: 'High',
    summary:
      'Brass bolts deal +1 bonus non-Phase-Break seal on weak-point hits (fly straight in magnetic fields).',
    usesPerReward: 2,
    stackCap: 4,
  },
  'hushing-arrow': {
    id: 'hushing-arrow',
    name: 'Hushing Arrow',
    category: 'interrupt',
    strength: 'Medium',
    summary: 'Interrupts a boss chant or ranged draw on contact.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'wardens-shackle': {
    id: 'wardens-shackle',
    name: "Warden's Shackle",
    category: 'control',
    strength: 'Medium',
    summary:
      'Heavy iron shackle: +50% tether hold duration and magnetic immunity.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'sundial-aegis': {
    id: 'sundial-aegis',
    name: 'Sundial Aegis',
    category: 'defense',
    strength: 'Medium',
    summary: 'Absorbs one lethal trap, arrow, or boss strike per attempt.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'purifiers-bell': {
    id: 'purifiers-bell',
    name: "Purifier's Bell",
    category: 'corruption',
    strength: 'Medium',
    summary: 'Cleanses nearby corrupted echoes and staves off static buildup.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'stillwater-hourglass': {
    id: 'stillwater-hourglass',
    name: 'Stillwater Hourglass',
    category: 'window',
    strength: 'Medium-High',
    summary:
      'Slows the sands on vulnerability: +35% boss stagger & expose duration.',
    usesPerReward: 2,
    stackCap: 4,
  },
  'riot-horn': {
    id: 'riot-horn',
    name: 'Riot Horn',
    category: 'interrupt',
    strength: 'Medium',
    summary:
      'Shatters a boss windup or resets magnetic polarity for one pulse.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'tidebreaker-harpoon': {
    id: 'tidebreaker-harpoon',
    name: 'Tidebreaker Harpoon',
    category: 'window',
    strength: 'Medium',
    summary:
      'Deep-barbed chain head adds +50% hold time on tethered boss parts.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'echo-banner': {
    id: 'echo-banner',
    name: 'Echo Banner',
    category: 'anti-time',
    strength: 'High',
    summary:
      'Anchors echoes through time powers and adds +20% boss stagger duration.',
    usesPerReward: 2,
    stackCap: 4,
  },
  'paradox-lens': {
    id: 'paradox-lens',
    name: 'Paradox Lens',
    category: 'info',
    strength: 'Low',
    summary: 'Reveals hidden weak-point windows and telegraph trajectories.',
    usesPerReward: 5,
    stackCap: 10,
  },
  'frostlock-arrow': {
    id: 'frostlock-arrow',
    name: 'Frostlock Arrow',
    category: 'interrupt',
    strength: 'Medium',
    summary: 'Freezes extended flails, shears, or charging limbs on contact.',
    usesPerReward: 3,
    stackCap: 6,
  },
  'chrono-lance': {
    id: 'chrono-lance',
    name: 'Chrono Lance',
    category: 'damage',
    strength: 'High',
    summary:
      'Piercing temporal shaft deals +1 extra non-Phase-Break seal on staggers.',
    usesPerReward: 2,
    stackCap: 4,
  },
  'crown-of-echoes': {
    id: 'crown-of-echoes',
    name: 'Crown of Echoes',
    category: 'anti-time',
    strength: 'High',
    summary: 'Extends stagger windows by +35% and leaves a golden echo trail.',
    usesPerReward: 3,
    stackCap: 6,
  },
};

export const isAssistedLoadout = (loadout?: Loadout): boolean =>
  Boolean(loadout?.bossRelic || loadout?.spoil);

export const hasAegisShield = (loadout?: Loadout): boolean =>
  loadout?.bossRelic === 'sundial-aegis' || loadout?.spoil === 'aegis-pip';

export const tetherBonusMultiplier = (loadout?: Loadout): number => {
  let mult = 1;
  if (
    loadout?.bossRelic === 'wardens-shackle' ||
    loadout?.bossRelic === 'tidebreaker-harpoon'
  ) {
    mult *= 1.5;
  }
  if (loadout?.spoil === 'riveted-link') {
    mult *= 1.25;
  }
  return mult;
};

/**
 * Stagger / expose window stretch. A relic and a spoil window bonus don't
 * stack (`rewards_and_balance.md` §2): the larger one applies.
 */
export const damageWindowMultiplier = (loadout?: Loadout): number => {
  let relic = 1;
  if (
    loadout?.bossRelic === 'stillwater-hourglass' ||
    loadout?.bossRelic === 'crown-of-echoes'
  ) {
    relic = 1.35;
  } else if (loadout?.bossRelic === 'echo-banner') {
    relic = 1.2;
  }
  const spoil =
    loadout?.spoil === 'hourglass-grain' || loadout?.spoil === 'frost-arrow'
      ? 1.2
      : 1;
  return Math.max(relic, spoil);
};

export const sealHitBonus = (loadout?: Loadout): number => {
  let bonus = 0;
  if (
    loadout?.bossRelic === 'gearbreaker-bolts' ||
    loadout?.bossRelic === 'chrono-lance'
  ) {
    bonus += 1;
  }
  if (loadout?.spoil === 'ember-tip') {
    bonus += 1;
  }
  return bonus;
};

export const extraQuiverArrows = (loadout?: Loadout): number =>
  loadout?.spoil === 'spare-quiver' ? 1 : 0;

export const claritySaltActive = (loadout?: Loadout): boolean =>
  loadout?.spoil === 'clarity-salt' || loadout?.bossRelic === 'purifiers-bell';

/**
 * The loadout the server replays a run with: only known items the player
 * still has charges for, a relic only on a boss stage, and nothing outside
 * the campaign (dailies and player-made chambers are item-free,
 * `reward_system.md`). Anything else is dropped, so the run is verified
 * (and ranked) as a Pure clear.
 */
export const sanitizeLoadout = (
  raw: unknown,
  context: {
    campaign: boolean;
    boss: boolean;
    spoils?: Partial<Record<SpoilId, number>> | undefined;
    relics?: Partial<Record<BossRelicId, number>> | undefined;
  }
): Loadout | undefined => {
  if (!context.campaign || !isRecord(raw)) return undefined;
  const spoil = Object.values(SPOILS).find((m) => m.id === raw.spoil)?.id;
  const relic = context.boss
    ? Object.values(BOSS_RELICS).find((m) => m.id === raw.bossRelic)?.id
    : undefined;
  const spoilOk =
    spoil && (context.spoils?.[spoil] ?? 0) > 0 ? spoil : undefined;
  const relicOk =
    relic && (context.relics?.[relic] ?? 0) > 0 ? relic : undefined;
  if (!spoilOk && !relicOk) return undefined;
  return {
    ...(spoilOk ? { spoil: spoilOk } : {}),
    ...(relicOk ? { bossRelic: relicOk } : {}),
  };
};

/** Profile key for an ink cache: cache ids are only unique per chamber. */
export const inkCacheKey = (levelId: string, cacheId: string): string =>
  `${levelId}/${cacheId}`;

/**
 * Banks the secrets a server-verified run picked up: the chamber's Gold
 * Fragment (stored by chamber id) and each Spirit Ink cache, each once ever.
 * Only ids the chamber defines count.
 */
export const awardRunSecrets = (
  profile: Pick<
    PlayerProfile,
    'goldFragments' | 'collectedInkCaches' | 'spiritInk'
  >,
  level: Pick<LevelDef, 'id' | 'goldFragment' | 'inkCaches'>,
  verified: { goldFragmentCollected?: boolean; collectedInkCaches?: string[] }
): { goldFragmentEarned: string | null; inkCachesEarned: string[] } => {
  let goldFragmentEarned: string | null = null;
  if (verified.goldFragmentCollected && level.goldFragment) {
    const goldList = (profile.goldFragments ??= []);
    if (!goldList.includes(level.id)) {
      goldList.push(level.id);
      goldFragmentEarned = level.id;
    }
  }
  const inkCachesEarned: string[] = [];
  const caches = level.inkCaches ?? [];
  for (const cacheId of new Set(verified.collectedInkCaches ?? [])) {
    const def = caches.find((x) => x.id === cacheId);
    if (!def) continue;
    const cacheList = (profile.collectedInkCaches ??= []);
    const key = inkCacheKey(level.id, cacheId);
    // Bare ids are how the first build stored them; still count as taken.
    if (cacheList.includes(key) || cacheList.includes(cacheId)) continue;
    cacheList.push(key);
    profile.spiritInk += def.amount;
    inkCachesEarned.push(cacheId);
  }
  return { goldFragmentEarned, inkCachesEarned };
};
