import type { ChamberRules, CustomLevelSpec } from './editor';

export type InputBitmask = number;

export const INPUT_NONE = 0;
export const INPUT_LEFT = 1;
export const INPUT_RIGHT = 2;
export const INPUT_JUMP = 4;
/** Bow: tap to loose a level shot, hold 15+ ticks and release for 45° up. */
export const INPUT_FIRE = 8;
/** Bow: cycle the nocked arrow type (Stun ↔ Resonance). */
export const INPUT_SWAP = 16;
/**
 * The Gaol Chain: press to throw the hook (45° up with Jump held), tap while
 * holding to tie off or let go, hold to reel in (`chain.ts`).
 */
export const INPUT_CHAIN = 32;
/** Movement bits only (counterfeits and shades copy movement, never tools). */
export const INPUT_MOVE_MASK = INPUT_LEFT | INPUT_RIGHT | INPUT_JUMP;

export type GhostKeyframe = {
  tick: number;
  x: number;
  y: number;
};

export type GhostRun = {
  id: string;
  author: string;
  levelId: string;
  attemptNumber: number;
  inputs: number[];
  keyframes: GhostKeyframe[];
  durationTicks: number;
  moves: number;
  roleLabel: string;
  skinId: string;
  /**
   * daily-086 (`LevelDef.recordedLineups`): the echoes that replayed while
   * this one was recorded, in slot order. Each keeps its own line-up, one
   * level deeper; nothing below that (`recordedLineup` in `strains.ts`).
   */
  recordedWith?: GhostRun[];
};

export type SkinId =
  | 'hooded-runner'
  | 'cyber-cat'
  | 'chrono-mage'
  | 'void-knight'
  | 'crowned-sovereign'
  | 'clockwork-automaton'
  | 'pumpkin-trickster'
  | 'midnight-witch'
  | 'ember-scout'
  | 'tide-runner'
  | 'frost-warden'
  | 'bloom-keeper'
  | 'starfall-fox'
  | 'brass-hare'
  | 'pocket-golem';

export type UpgradeId =
  | 'second-echo-slot'
  | 'meridian-bow'
  | 'quiver-4'
  | 'gaol-chain'
  | 'gaol-chain-1'
  | 'ratchet-grip'
  | 'echo-vault'
  | 'resonance-arrow'
  | 'chain-2'
  | 'anchor-arrow'
  | 'tempered-links'
  | 'chain-3'
  | 'heavy-arrow'
  | 'quick-release';

export type SpoilId =
  | 'ember-tip'
  | 'lull-feather'
  | 'spare-quiver'
  | 'riveted-link'
  | 'clarity-salt'
  | 'aegis-pip'
  | 'hourglass-grain'
  | 'frost-arrow'
  | 'spark-arrow'
  | 'snare-arrow'
  | 'rift-fragment';

export type BossRelicId =
  | 'gearbreaker-bolts'
  | 'hushing-arrow'
  | 'wardens-shackle'
  | 'sundial-aegis'
  | 'purifiers-bell'
  | 'stillwater-hourglass'
  | 'riot-horn'
  | 'tidebreaker-harpoon'
  | 'echo-banner'
  | 'paradox-lens'
  | 'frostlock-arrow'
  | 'chrono-lance'
  | 'crown-of-echoes';

export type Loadout = {
  bossRelic?: BossRelicId;
  spoil?: SpoilId;
};

/**
 * One committed phase of a multi-phase chamber (stage 150): the clones and
 * runner inputs that cleared it, plus the shade that hunted the runner.
 */
export type SegmentRun = {
  ghostRuns: GhostRun[];
  winningInputs: number[];
  shadeInputs?: number[];
};

export type RelicId =
  | 'echo-hourglass'
  | 'time-shard'
  | 'astral-compass'
  | 'clockwork-key'
  | 'arcane-grimoire'
  | 'foundry-core'
  | 'starlight-lens'
  | 'phantom-lantern'
  | 'alchemical-vial'
  | 'sovereign-crown'
  | 'pendulum-sigil'
  | 'lodestone-heart'
  | 'mirror-charm'
  | 'tide-pearl'
  | 'frost-medallion'
  | 'moonbloom-seed';

export type PlayerProfile = {
  username: string;
  streak: number;
  lastPlayedDate?: string;
  spiritInk: number;
  mapFragments: number;
  starsByLevel: Record<string, number>;
  bestTimeMsByLevel: Record<string, number>;
  bestAttemptsByLevel: Record<string, number>;
  unlockedRelics: RelicId[];
  unlockedSkins: SkinId[];
  selectedSkin: SkinId;
  /** Finished the guided first-run tutorial. */
  tutorialDone: boolean;
  /** Verified escapes across every chamber (drives flair). */
  totalClears: number;
  /** Player turned off streak/clear flair on the subreddit. */
  flairOptOut: boolean;
  /** Last flair text this app applied ('' if none). */
  flairText: string;
  /** Gold fragment ids collected across chambers (unlocks Vaults). */
  goldFragments?: string[];
  /** In-chamber Spirit Ink cache ids collected (granted once each). */
  collectedInkCaches?: string[];
  /** Permanent tool/story upgrades unlocked by campaign milestones & bosses. */
  unlockedUpgrades?: UpgradeId[];
  /** Daily Satchel Spoils charges remaining. */
  satchelSpoils?: Partial<Record<SpoilId, number>>;
  /** Weekly Boss Relics uses remaining (spent on assisted boss clears). */
  bossRelicUses?: Partial<Record<BossRelicId, number>>;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  levelId: string;
  attempts: number;
  timeMs: number;
  moves: number;
  stars: number;
  skinId: SkinId;
  ghostRuns: GhostRun[];
  winningInputs: number[];
  /** Multi-phase chambers: every committed phase (the last one is also ghostRuns/winningInputs). */
  segments?: SegmentRun[];
};

export type CommunityGhost = {
  id: string;
  username: string;
  levelId: string;
  title: string;
  roleLabel: string;
  upvotes: number;
  ghostRun: GhostRun;
};

export type DailyBoardEntry = {
  username: string;
  clones: number;
  timeMs: number;
  stars: number;
};

/** Present when the post is an automatic daily Relay Chain challenge. */
export type DailyChallenge = {
  date: string;
  dayNumber: number;
  levelId: string;
};

export type DailyInfo = {
  date: string;
  levelId: string;
  /** Community ghost locked into clone slot 1 for this chamber today. */
  relay: CommunityGhost | null;
  board: DailyBoardEntry[];
  runners: number;
  finalized?: boolean;
};

export type DailySelectionResponse = {
  type: 'daily-selection';
  challenge: DailyChallenge;
  daily: DailyInfo | null;
  ranked: boolean;
};

/** Present when the post is a player-made chamber. */
export type CustomLevelInfo = {
  id: string;
  title: string;
  creator: string;
  spec: CustomLevelSpec;
  parClones: number;
  parTimeMs: number;
  clears: number;
  /** 'echo' once published under solid, mortal clones; absent = classic. */
  rules?: ChamberRules;
  /** The creator's verified run: proof the chamber is solvable. */
  solution: {
    ghostRuns: GhostRun[];
    winningInputs: number[];
  };
};

export type PostKind = 'daily' | 'custom' | 'chamber' | 'none';

/** Stored as Reddit postData (<= 2KB) so the feed splash can render context instantly. */
export type ReplayRiotPostData =
  | {
      kind: 'daily';
      date: string;
      levelId: string;
      levelTitle: string;
      relayAuthor: string;
      levelSubtitle?: string;
      levelDayLabel?: string;
      levelBg?: string;
      usesRelay?: boolean;
    }
  | { kind: 'custom'; levelId: string; title: string; creator: string };

export type InitResponse = {
  type: 'init';
  /** Server UTC date controls daily releases, independent of the device clock. */
  dailyDate: string;
  /** Exact dated challenge represented by this post, independent of today. */
  postDailyChallenge?: DailyChallenge | null;
  postId: string;
  username: string;
  /** The chamber this post is about, or today's relay chamber; null if neither. */
  dailyLevelId: string | null;
  playersToday: number;
  communityGoalProgress: number;
  profile: PlayerProfile;
  leaderboard: LeaderboardEntry[];
  communityGhosts: CommunityGhost[];
  postKind: PostKind;
  daily: DailyInfo | null;
  customLevel: CustomLevelInfo | null;
  /** Published Reddit user challenges (live Redis chambers plus seeded community picks). */
  customLevels?: CustomLevelInfo[];
  /** Title of today's scheduled Daily Challenge for context-aware feed cards. */
  todayDailyTitle?: string;
  todayDailySubtitle?: string;
  todayDailyDayLabel?: string;
  todayDailyBg?: string;
};

export type ErrorResponse = {
  status: 'error';
  message: string;
};

export type SubmitRunRequest = {
  levelId: string;
  challengeDate?: string;
  attempts: number;
  timeMs: number;
  moves: number;
  stars: number;
  skinId: SkinId;
  ghostRuns: GhostRun[];
  winningInputs: number[];
  loadout?: Loadout;
};

export type SubmitRunResponse = {
  type: 'submit-run';
  profile: PlayerProfile;
  leaderboard: LeaderboardEntry[];
  inkEarned: number;
  fragmentEarned: number;
  newlyUnlockedRelic: RelicId | null;
  newlyUnlockedSkin: SkinId | null;
  goldFragmentEarned?: string | null;
  inkCachesEarned?: string[];
  newlyUnlockedUpgrade?: UpgradeId | null;
  assistedClear?: boolean;
  /** Server-verified stats from replaying the run (authoritative). */
  attempts: number;
  timeMs: number;
  stars: number;
  /** Daily Relay Chain standing, when this run counted for today's board. */
  daily: { rank: number | null; runners: number; qualified: boolean } | null;
  /** Flair text now shown on the subreddit, if it changed. */
  flair: string | null;
};

export type PublishLevelRequest = {
  title: string;
  spec: CustomLevelSpec;
  ghostRuns: GhostRun[];
  winningInputs: number[];
};

export type PublishLevelResponse = {
  type: 'publish-level';
  levelId: string;
  postId: string;
  postUrl: string;
};

export type FlairPreferenceRequest = {
  optOut: boolean;
};

export type FlairPreferenceResponse = {
  type: 'flair-preference';
  profile: PlayerProfile;
};

export type TutorialCompleteResponse = {
  type: 'tutorial-complete';
  profile: PlayerProfile;
};

export type ShareGhostRequest = {
  levelId: string;
  title: string;
  roleLabel: string;
  ghostRun: GhostRun;
};

export type ShareGhostResponse = {
  type: 'share-ghost';
  communityGhosts: CommunityGhost[];
  commentPosted?: boolean;
};

export type UpvoteGhostRequest = {
  ghostId: string;
};

export type UpvoteGhostResponse = {
  type: 'upvote-ghost';
  communityGhosts: CommunityGhost[];
};

export type PostVictoryCommentRequest = {
  levelId: string;
  attempts: number;
  timeMs: number;
  moves: number;
  stars: number;
};

export type PostVictoryCommentResponse = {
  type: 'post-victory-comment';
  posted: boolean;
};

export type SelectSkinRequest = {
  skinId: SkinId;
};

export type SelectSkinResponse = {
  type: 'select-skin';
  profile: PlayerProfile;
};
