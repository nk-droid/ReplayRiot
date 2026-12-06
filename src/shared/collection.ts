import type { PlayerProfile, RelicId, SkinId } from './api';
import type { LevelDef } from './levels';

export type SkinMeta = {
  id: SkinId;
  name: string;
  desc: string;
  accent: string;
  unlockHint?: string;
  kind?: 'skin' | 'character';
  theme?: 'halloween';
};

export type RelicMeta = {
  name: string;
  desc: string;
  unlockHint?: string;
  /** Cell in the 3-column, 2-row collection relic atlas. */
  atlasIndex?: number;
};

export const STARTER_SKINS: SkinId[] = [
  'hooded-runner',
  'cyber-cat',
  'chrono-mage',
  'void-knight',
];

export type RewardSkinId = Exclude<
  SkinId,
  'hooded-runner' | 'cyber-cat' | 'chrono-mage' | 'void-knight'
>;

export const REWARD_SKINS: RewardSkinId[] = [
  'crowned-sovereign',
  'clockwork-automaton',
  'pumpkin-trickster',
  'midnight-witch',
  'ember-scout',
  'tide-runner',
  'frost-warden',
  'bloom-keeper',
  'starfall-fox',
  'brass-hare',
  'pocket-golem',
];

export const SKIN_SHEETS: Record<
  RewardSkinId,
  { rawKey: string; url: string }
> = {
  'crowned-sovereign': {
    rawKey: 'raw-skin-crowned-sovereign',
    url: 'assets/sprites/skin-crowned-sovereign-sheet.jpg',
  },
  'clockwork-automaton': {
    rawKey: 'raw-skin-clockwork-automaton',
    url: 'assets/sprites/skin-clockwork-automaton-sheet.jpg',
  },
  'pumpkin-trickster': {
    rawKey: 'raw-skin-pumpkin-trickster',
    url: 'assets/sprites/skin-pumpkin-trickster-sheet.jpg',
  },
  'midnight-witch': {
    rawKey: 'raw-skin-midnight-witch',
    url: 'assets/sprites/skin-midnight-witch-sheet.jpg',
  },
  'ember-scout': {
    rawKey: 'raw-skin-ember-scout',
    url: 'assets/sprites/skin-ember-scout-sheet.jpg',
  },
  'tide-runner': {
    rawKey: 'raw-skin-tide-runner',
    url: 'assets/sprites/skin-tide-runner-sheet.jpg',
  },
  'frost-warden': {
    rawKey: 'raw-skin-frost-warden',
    url: 'assets/sprites/skin-frost-warden-sheet.jpg',
  },
  'bloom-keeper': {
    rawKey: 'raw-skin-bloom-keeper',
    url: 'assets/sprites/skin-bloom-keeper-sheet.jpg',
  },
  'starfall-fox': {
    rawKey: 'raw-skin-starfall-fox',
    url: 'assets/sprites/skin-starfall-fox-sheet.jpg',
  },
  'brass-hare': {
    rawKey: 'raw-skin-brass-hare',
    url: 'assets/sprites/skin-brass-hare-sheet.jpg',
  },
  'pocket-golem': {
    rawKey: 'raw-skin-pocket-golem',
    url: 'assets/sprites/skin-pocket-golem-sheet.jpg',
  },
};

/** Exact base/clone matches prevent one skin’s prefix from matching another. */
export const rewardSkinForVariant = (variant: string): RewardSkinId | null =>
  REWARD_SKINS.find(
    (id) =>
      variant === id ||
      variant === `${id}-ghost-cyan` ||
      variant === `${id}-ghost-purple`
  ) ?? null;

export const RELIC_META: Record<RelicId, RelicMeta> = {
  'echo-hourglass': {
    name: 'Echo Hourglass',
    desc: 'A fragment of time that remembers your past attempts across the Clocktower.',
    unlockHint: 'Beat Lv 1 to unlock',
  },
  'time-shard': {
    name: 'Chrono Prism Shard',
    desc: 'Refracts a single runner into synchronized cyan and violet echoes.',
    unlockHint: 'Beat Lv 58 to unlock',
  },
  'astral-compass': {
    name: 'Astral Relay Compass',
    desc: 'Aligns community ghost timelines across the Relay Tower.',
    unlockHint: 'Beat Lv 21 to unlock',
  },
  'clockwork-key': {
    name: 'Grand Sovereign Key',
    desc: 'Forged in the Clockmaker’s Workshop and won from the Lagwarden; it quiets the tower’s old sentinels.',
    unlockHint: 'Beat Lv 16 to unlock',
  },
  'arcane-grimoire': {
    name: 'Arcane Grimoire',
    desc: 'Suspended spellbook inscribed with repeating relay incantations.',
    unlockHint: 'Beat Lv 80 to unlock',
  },
  'foundry-core': {
    name: 'Foundry Core',
    desc: 'A blazing molten gear heart harvested from the Gearwork Foundry.',
    unlockHint: 'Beat Lv 44 to unlock',
  },
  'starlight-lens': {
    name: 'Starlight Lens',
    desc: 'The Stoneheart Knight’s visor lens, still holding the Pendulum Gallery’s starlight.',
    unlockHint: 'Beat Lv 36 to unlock',
  },
  'phantom-lantern': {
    name: 'Phantom Lantern',
    desc: 'The Lantern Shepherd’s lamp, which guides echoes through the dark of the Crystal Caverns.',
    unlockHint: 'Beat Lv 110 to unlock',
  },
  'alchemical-vial': {
    name: 'Alchemical Vial',
    desc: 'Dual-helix spirit ink distilled in the Bellringer’s bell-forge in the Bell Sanctum.',
    unlockHint: 'Beat Lv 102 to unlock',
  },
  'sovereign-crown': {
    name: 'Sovereign Crown',
    desc: 'The apex crown of time recovered from the Final Sanctum.',
    unlockHint: 'Beat Lv 150 to unlock',
  },
  'pendulum-sigil': {
    name: 'Pendulum Sigil',
    desc: 'A golden pendulum that keeps the rooftops in time with the tower.',
    unlockHint: 'Beat Lv 24 to unlock',
    atlasIndex: 0,
  },
  'lodestone-heart': {
    name: 'Lodestone Heart',
    desc: 'The Magnet Prior’s iron heart, its pull finally quiet.',
    unlockHint: 'Beat Lv 51 to unlock',
    atlasIndex: 1,
  },
  'mirror-charm': {
    name: 'Mirror Charm',
    desc: 'A silver looking glass that remembers every reflected path.',
    unlockHint: 'Beat Lv 68 to unlock',
    atlasIndex: 2,
  },
  'tide-pearl': {
    name: 'Tide Pearl',
    desc: 'A pearl recovered from the harbor when the Slowtide Abbot fell silent.',
    unlockHint: 'Beat Lv 88 to unlock',
    atlasIndex: 3,
  },
  'frost-medallion': {
    name: 'Frost Medallion',
    desc: 'A Frozen Spire snowflake holding the choir’s last clear note.',
    unlockHint: 'Beat Lv 118 to unlock',
    atlasIndex: 4,
  },
  'moonbloom-seed': {
    name: 'Moonbloom Seed',
    desc: 'A living seed of the Conservatory, freed from the Duchess’s veil.',
    unlockHint: 'Beat Lv 126 to unlock',
    atlasIndex: 5,
  },
};

export const SKIN_META: SkinMeta[] = [
  {
    id: 'hooded-runner',
    name: 'Hooded Runner',
    desc: 'White clocktower hood & crimson scarf.',
    accent: '#ff2a55',
  },
  {
    id: 'cyber-cat',
    name: 'Neon Cyber-Cat',
    desc: 'Glowing cyan visor goggles & neon ears.',
    accent: '#00f5d4',
  },
  {
    id: 'chrono-mage',
    name: 'Chrono Mage',
    desc: 'Arcane violet spire hat & golden eyes.',
    accent: '#ffbe0b',
  },
  {
    id: 'void-knight',
    name: 'Void Rift Knight',
    desc: 'Crystalline shadow helm & starlight cloak.',
    accent: '#4cc9f0',
  },
  {
    id: 'crowned-sovereign',
    name: 'Crowned Sovereign',
    desc: 'The crown of the last hour, worn openly.',
    accent: '#ffd166',
    unlockHint: 'Beat Lv 150 to unlock',
    kind: 'character',
  },
  {
    id: 'clockwork-automaton',
    name: 'Clockwork Automaton',
    desc: 'Brass mainspring chassis & a blue lens eye.',
    accent: '#e3b85a',
    unlockHint: 'Beat Lv 8 to unlock',
  },
  {
    id: 'pumpkin-trickster',
    name: 'Pumpkin Trickster',
    desc: 'A cheerful jack-o’-lantern and a purple patchwork cape.',
    accent: '#ff962b',
    unlockHint: 'Beat Lv 16 to unlock',
    kind: 'skin',
    theme: 'halloween',
  },
  {
    id: 'midnight-witch',
    name: 'Midnight Witch',
    desc: 'A crooked plum hat, silver stars and a burnt-orange scarf.',
    accent: '#c77dff',
    unlockHint: 'Beat Lv 21 to unlock',
    kind: 'skin',
    theme: 'halloween',
  },
  {
    id: 'ember-scout',
    name: 'Ember Scout',
    desc: 'A forge-orange hood, brass armor and a crimson scarf.',
    accent: '#ff963d',
    unlockHint: 'Beat Lv 44 to unlock',
    kind: 'skin',
  },
  {
    id: 'tide-runner',
    name: 'Tide Runner',
    desc: 'A navy sailor’s hood, shell clasp and turquoise scarf.',
    accent: '#4ddbea',
    unlockHint: 'Beat Lv 88 to unlock',
    kind: 'skin',
  },
  {
    id: 'frost-warden',
    name: 'Frost Warden',
    desc: 'A fur-lined ice hood and a cobalt winter cloak.',
    accent: '#9bdeff',
    unlockHint: 'Beat Lv 118 to unlock',
    kind: 'skin',
  },
  {
    id: 'bloom-keeper',
    name: 'Bloom Keeper',
    desc: 'A petal hood, moon-gold trim and a rose-pink scarf.',
    accent: '#ed99de',
    unlockHint: 'Beat Lv 124 to unlock',
    kind: 'skin',
  },
  {
    id: 'starfall-fox',
    name: 'Starfall Fox',
    desc: 'A stargazing fox courier with a tiny midnight cape.',
    accent: '#ffb86b',
    unlockHint: 'Beat Lv 3 to unlock',
    kind: 'character',
  },
  {
    id: 'brass-hare',
    name: 'Brass Hare',
    desc: 'A clockwork rabbit with long brass ears and a blue heart.',
    accent: '#e6bf73',
    unlockHint: 'Beat Lv 12 to unlock',
    kind: 'character',
  },
  {
    id: 'pocket-golem',
    name: 'Pocket Golem',
    desc: 'A little stone guardian carrying a bright crystal heart.',
    accent: '#9ed9fa',
    unlockHint: 'Beat Lv 36 to unlock',
    kind: 'character',
  },
];

export const RELIC_IDS = Object.keys(RELIC_META).filter(
  (id): id is RelicId => id in RELIC_META
);

export const grantCollectionReward = (
  profile: PlayerProfile,
  level: Pick<LevelDef, 'rewardSkinId' | 'rewardRelicId'>
): { newlyUnlockedSkin: SkinId | null; newlyUnlockedRelic: RelicId | null } => {
  let newlyUnlockedSkin: SkinId | null = null;
  let newlyUnlockedRelic: RelicId | null = null;
  if (
    level.rewardSkinId &&
    !profile.unlockedSkins.includes(level.rewardSkinId)
  ) {
    profile.unlockedSkins.push(level.rewardSkinId);
    newlyUnlockedSkin = level.rewardSkinId;
  }
  if (
    level.rewardRelicId &&
    !profile.unlockedRelics.includes(level.rewardRelicId)
  ) {
    profile.unlockedRelics.push(level.rewardRelicId);
    newlyUnlockedRelic = level.rewardRelicId;
  }
  return { newlyUnlockedSkin, newlyUnlockedRelic };
};

/** Credit existing clears when new collection rewards are added to a chamber. */
export const restoreCollectionRewards = (
  profile: PlayerProfile,
  levels: readonly Pick<LevelDef, 'id' | 'rewardSkinId' | 'rewardRelicId'>[]
): void => {
  for (const level of levels) {
    if ((profile.starsByLevel[level.id] ?? 0) > 0) {
      grantCollectionReward(profile, level);
    }
  }
};
