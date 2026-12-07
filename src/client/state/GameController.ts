import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type CommunityGhost,
  type CustomLevelInfo,
  type DailyInfo,
  type DailyChallenge,
  type DailySelectionResponse,
  type FlairPreferenceResponse,
  type GhostRun,
  type InitResponse,
  type InputBitmask,
  type LeaderboardEntry,
  type PlayerProfile,
  type PostKind,
  type PostVictoryCommentResponse,
  type PublishLevelResponse,
  type RelicId,
  type SegmentRun,
  type SelectSkinResponse,
  type ShareGhostResponse,
  type SkinId,
  type SubmitRunResponse,
  type TutorialCompleteResponse,
  type UpvoteGhostResponse,
} from '../../shared/api';
import { STARTER_SKINS, grantCollectionReward } from '../../shared/collection';
import {
  buildSeedCustomLevels,
  compileCustomLevel,
  createStarterSpec,
  CUSTOM_LEVEL_PREFIX,
  describePlacementProblem,
  EDITOR_MAX_CRATES,
  EDITOR_MAX_LASERS,
  EDITOR_MAX_SPIKES,
  EDITOR_MAX_SPRINGS,
  EDITOR_MAX_SWITCHES,
  EDITOR_THEMES,
  objectAt,
  parseCustomLevelSpec,
  tileAt,
  validateCustomLevelSpec,
  withoutObjectAt,
  withTile,
  type CustomLevelSpec,
  type EditorColor,
  type EditorTile,
} from '../../shared/editor';
import {
  dailyUsesRelay,
  getDailyLevelIdForDate,
  getDailyChallengeForDate,
  getReleasedDailyChallenges,
  sameDailyChallenge,
  formatDailyDayLabel,
  getReleasedDailyLevels,
  isDailyLevelAvailable,
  pickRelayGhost,
  utcDateString,
} from '../../shared/daily';
import { postJson } from '../../shared/http';
import { isRecord } from '../../shared/guards';
import {
  DAILY_LEVELS,
  getLevelById,
  LEVELS,
  segmentMaxClones,
  type LevelDef,
} from '../../shared/levels';
import {
  buildSeedCommunityGhosts,
  buildSeedLeaderboard,
} from '../../shared/presets';
import {
  beaconCarriedCrates,
  lockedSlotCount,
  replayEntryInto,
  ticksToMs,
  type CarriedCrate,
  type SimulationState,
} from '../../shared/simulation';
import {
  nextTutorialStep,
  TUTORIAL_LEVEL_ID,
  type TutorialStep,
} from '../../shared/tutorial';
import { soundManager } from '../audio/SoundManager';

export type VictorySummary = {
  level: LevelDef;
  dailyChallenge?: DailyChallenge;
  attempts: number;
  timeMs: number;
  moves: number;
  stars: number;
  inkEarned: number;
  fragmentEarned: number;
  newlyUnlockedRelic: RelicId | null;
  newlyUnlockedSkin: SkinId | null;
  ghostRuns: GhostRun[];
  winningInputs: number[];
  /** Stage 150: the shade the final phase was played against. */
  shadeInputs?: number[];
  /** Every phase of a multi-phase run (its replay rebuilds beacon crates). */
  segments?: SegmentRun[];
  daily: SubmitRunResponse['daily'];
  flair: string | null;
  verified: boolean;
  /** Why the server refused this run (nothing was saved or granted). */
  rejected?: string;
};

export type AttemptSummary = {
  level: LevelDef;
  attemptNumber: number;
  reason: string;
  wasManualRecord: boolean;
  moves: number;
  timeMs: number;
  recordedGhost: GhostRun;
};

/** play: normal chambers | tutorial: guided first run | edit: chamber editor | verify: creator test run */
export type PlayMode = 'play' | 'tutorial' | 'edit' | 'verify';

export type EditorTool =
  | 'stone'
  | 'ledge'
  | 'switch'
  | 'laser'
  | 'spike'
  | 'crate'
  | 'spring'
  | 'key'
  | 'exit'
  | 'spawn'
  | 'erase';

export type VerifiedSolution = {
  ghostRuns: GhostRun[];
  winningInputs: number[];
  ticks: number;
};

type Listener = () => void;

const TUTORIAL_STORAGE_KEY = 'rr_tutorial_done';
const DISCARD_STORAGE_KEY = 'rr_echoes_discarded';

/**
 * What the scene shows behind the main screen while there is no campaign
 * chamber to load: an empty floor. It is never listed and has no clone slots.
 */
const IDLE_STAGE: LevelDef = {
  id: 'idle',
  dayLabel: 'Replay Riot',
  title: 'Replay Riot',
  subtitle: '',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.jpg',
  maxClones: 0,
  parAttempts: 1,
  parTimeMs: 0,
  rewardRelicId: 'echo-hourglass',
  spawn: { x: 466, y: 462 },
  platforms: [
    { id: 'idle-floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
};
const DRAFT_STORAGE_KEY = 'rr_editor_draft';
export const DRAFT_LEVEL_ID = 'draft';

const readStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStorage = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked in sandboxed iframes; the server copy still wins.
  }
};

const loadDraftSpec = (): CustomLevelSpec => {
  const raw = readStorage(DRAFT_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = parseCustomLevelSpec(JSON.parse(raw));
      if (parsed) return parsed;
    } catch {
      // Fall through to the starter chamber.
    }
  }
  return createStarterSpec();
};

export class GameController {
  public username = 'u/TimeRunner';
  public playersToday = 0;
  public communityGoalProgress = 0;
  public profile: PlayerProfile = {
    username: 'u/TimeRunner',
    streak: 0,
    spiritInk: 100,
    mapFragments: 1,
    starsByLevel: {},
    bestTimeMsByLevel: {},
    bestAttemptsByLevel: {},
    unlockedRelics: ['echo-hourglass'],
    unlockedSkins: [...STARTER_SKINS],
    selectedSkin: 'hooded-runner',
    tutorialDone: false,
    totalClears: 0,
    flairOptOut: false,
    flairText: '',
  };
  public leaderboard: LeaderboardEntry[] = [];
  public communityGhosts: CommunityGhost[] = [];

  public mode: PlayMode = readStorage(TUTORIAL_STORAGE_KEY)
    ? 'play'
    : 'tutorial';
  public postKind: PostKind = 'none';
  public daily: DailyInfo | null = null;
  public dailyDate = utcDateString();
  public postDailyChallenge: DailyChallenge | null = null;
  public selectedDailyChallenge: DailyChallenge | null = null;
  public dailyRanked = false;
  private dailySelections = new Map<string, DailySelectionResponse>();
  private dailySelectionRevision = 0;
  public customLevel: CustomLevelInfo | null = null;
  public customLevels: CustomLevelInfo[] = buildSeedCustomLevels();
  private postLevelIdFromInit: string | null = null;
  /** Community ghost locked into clone slot 1 on the active daily chamber. */
  public relayGhost: CommunityGhost | null = null;
  private serverRelayGhost: CommunityGhost | null = null;
  private knownLevels = new Map<string, LevelDef>();

  constructor() {
    this.registerCustomLevels(this.customLevels);
  }

  private registerCustomLevels(list: readonly CustomLevelInfo[]): void {
    for (const info of list) {
      this.knownLevels.set(
        info.id,
        compileCustomLevel(info.spec, {
          id: info.id,
          title: info.title,
          creator: info.creator,
          parClones: info.parClones,
          parTimeMs: info.parTimeMs,
          classicClones: info.rules !== 'echo',
        })
      );
    }
  }

  public customLevelFor(levelId: string): CustomLevelInfo | null {
    if (this.customLevel?.id === levelId) return this.customLevel;
    return this.customLevels.find((c) => c.id === levelId) ?? null;
  }

  public todayDailyLevelId(): string | null {
    return getDailyLevelIdForDate(this.dailyDate);
  }

  public seedDailyDate(date: string): void {
    const challenge = getDailyChallengeForDate(date);
    if (challenge && date <= this.dailyDate)
      this.postDailyChallenge = challenge;
  }

  public seedDailyPost(data: unknown): void {
    if (
      isRecord(data) &&
      data.kind === 'daily' &&
      typeof data.date === 'string'
    )
      this.seedDailyDate(data.date);
  }

  public releasedDailyChallenges(): DailyChallenge[] {
    return getReleasedDailyChallenges(this.dailyDate);
  }

  public dailyFocusChallenge(): DailyChallenge | null {
    return (
      this.selectedDailyChallenge ??
      this.postDailyChallenge ??
      getDailyChallengeForDate(this.dailyDate)
    );
  }

  public isDailyPractice(): boolean {
    return (
      this.selectedDailyChallenge !== null &&
      (this.selectedDailyChallenge.date !== this.dailyDate || !this.dailyRanked)
    );
  }

  private dailyChallengeForLevel(levelId: string): DailyChallenge | null {
    if (this.selectedDailyChallenge?.levelId === levelId)
      return this.selectedDailyChallenge;
    if (this.postDailyChallenge?.levelId === levelId)
      return this.postDailyChallenge;
    return (
      this.releasedDailyChallenges()
        .reverse()
        .find((day) => day.levelId === levelId) ?? null
    );
  }

  private applyDailySelection(): void {
    const selected = this.selectedDailyChallenge;
    const cached = selected ? this.dailySelections.get(selected.date) : null;
    const matching =
      cached && sameDailyChallenge(cached.challenge, selected) ? cached : null;
    this.daily = matching?.daily ?? null;
    this.dailyRanked = Boolean(
      matching?.ranked && selected?.date === this.dailyDate
    );
    this.serverRelayGhost = this.daily?.relay ?? null;
  }

  private async refreshDailySelection(
    challenge: DailyChallenge,
    revision: number
  ): Promise<void> {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 5000);
    try {
      const response = await fetch(
        `/api/daily?date=${encodeURIComponent(challenge.date)}`,
        { signal: abort.signal }
      );
      if (!response.ok) return;
      const selection: DailySelectionResponse = await response.json();
      if (
        revision !== this.dailySelectionRevision ||
        !sameDailyChallenge(selection.challenge, this.selectedDailyChallenge)
      )
        return;
      this.dailySelections.set(challenge.date, selection);
      this.applyDailySelection();
      this.notifyUi();
    } catch {
      // Keep the exact selected chamber playable as practice while offline.
    } finally {
      clearTimeout(timeout);
    }
  }

  public selectDailyChallenge(challenge: DailyChallenge): void {
    const canonical = getDailyChallengeForDate(challenge.date);
    if (
      !sameDailyChallenge(canonical, challenge) ||
      challenge.date > this.dailyDate
    )
      return;
    const resume =
      sameDailyChallenge(this.selectedDailyChallenge, challenge) &&
      this.currentLevel.id === challenge.levelId &&
      this.mode === 'play' &&
      !this.isWatchingReplay;
    soundManager.playUiClick();
    this.leaveTutorialIfActive();
    this.hasSelectedLevelManually = true;
    this.selectedDailyChallenge = canonical;
    this.mode = 'play';
    if (!resume) this.loadLevel(challenge.levelId);
    else this.applyDailySelection();
    this.notifyUi();
    void this.refreshDailySelection(challenge, ++this.dailySelectionRevision);
  }

  public releasedDailyLevels(): LevelDef[] {
    return getReleasedDailyLevels(this.dailyDate);
  }

  public isLevelAvailable(levelId: string): boolean {
    return isDailyLevelAvailable(levelId, this.dailyDate);
  }

  public tutorialStep: TutorialStep = 'reach-switch';
  public tutorialNotice: string | null = null;

  public editorSpec: CustomLevelSpec = loadDraftSpec();
  public editorTool: EditorTool = 'stone';
  public editorColor: EditorColor = 'amber';
  public editorNotice: string | null = null;
  private editorStroke: 'paint' | 'erase' | null = null;
  private editorLastCell = '';
  public verifiedSolution: VerifiedSolution | null = null;

  public currentLevel: LevelDef =
    (readStorage(TUTORIAL_STORAGE_KEY)
      ? LEVELS.find((lvl) => lvl.id !== TUTORIAL_LEVEL_ID)
      : getLevelById(TUTORIAL_LEVEL_ID)) ??
    LEVELS[0] ??
    IDLE_STAGE;
  public ghostRuns: GhostRun[] = [];
  public lastWinningInputs: number[] = [];

  public isWatchingReplay = false;
  public replayGhostRuns: GhostRun[] = [];
  public replayPlayerInputs: number[] = [];
  /** Multi-phase chambers replay their final phase, with its shade. */
  public replayShadeInputs: number[] | undefined = undefined;
  /** ...and with the crates carried into it across the beacons. */
  public replayCarriedCrates: CarriedCrate[] = [];
  /** daily-088: ...and under the sky the earlier phases left it. */
  public replaySkyStartTick = 0;
  /** Where "Back" from a replay returns to. */
  private replayReturn: {
    level: LevelDef;
    dailyChallenge: DailyChallenge | null;
    ghostRuns: GhostRun[];
    mode: PlayMode;
  } | null = null;

  public pausedForModal = false;
  private hasSelectedLevelManually = false;

  // Virtual touch/button input flags
  public virtualLeft = false;
  public virtualRight = false;
  public virtualJump = false;
  public virtualFire = false;
  public virtualSwap = false;
  public virtualChain = false;

  private uiListeners: Listener[] = [];
  private sceneResetHandler: (() => void) | null = null;
  private sceneRecordHandler: (() => void) | null = null;

  public onUiUpdate(listener: Listener): void {
    this.uiListeners.push(listener);
  }

  public notifyUi(): void {
    for (const fn of this.uiListeners) {
      fn();
    }
  }

  public registerSceneHandlers(handlers: {
    onResetSimulation: () => void;
    onRecordCurrentAttempt: () => void;
  }): void {
    this.sceneResetHandler = handlers.onResetSimulation;
    this.sceneRecordHandler = handlers.onRecordCurrentAttempt;
  }

  private resetScene(): void {
    if (this.sceneResetHandler) {
      this.sceneResetHandler();
    }
  }

  /**
   * Campaign chambers plus any player-made chamber this post introduced.
   * Anything else resolves to the idle backdrop.
   */
  public resolveLevel(levelId: string): LevelDef {
    if (!this.isLevelAvailable(levelId)) return IDLE_STAGE;
    return this.knownLevels.get(levelId) ?? getLevelById(levelId) ?? IDLE_STAGE;
  }

  /** False for player-made chambers from other posts (their layout isn't loaded here). */
  public isKnownLevel(levelId: string): boolean {
    return (
      this.isLevelAvailable(levelId) &&
      (this.knownLevels.has(levelId) || getLevelById(levelId) !== null)
    );
  }

  public levelTitle(levelId: string): string {
    if (this.isKnownLevel(levelId)) return this.resolveLevel(levelId).title;
    return levelId.startsWith(CUSTOM_LEVEL_PREFIX)
      ? 'Player-made chamber'
      : 'Retired chamber';
  }

  /**
   * The chamber this Reddit post is about (daily, player-made, or bound
   * chamber), else the next campaign chamber; null when there is none.
   */
  public postLevelId(): string | null {
    return (
      this.customLevel?.id ??
      this.postDailyChallenge?.levelId ??
      this.postLevelIdFromInit ??
      this.nextCampaignLevelId()
    );
  }

  /** First campaign chamber the player hasn't cleared (after the tutorial). */
  public nextCampaignLevelId(): string | null {
    const campaign = LEVELS.filter((lvl) => lvl.id !== TUTORIAL_LEVEL_ID);
    const next = campaign.find(
      (lvl) => (this.profile.starsByLevel[lvl.id] ?? 0) === 0
    );
    return (next ?? campaign[campaign.length - 1] ?? LEVELS[0])?.id ?? null;
  }

  public isRelayRun(): boolean {
    return (
      this.mode === 'play' &&
      !this.isWatchingReplay &&
      this.relayGhost !== null &&
      this.relayGhost.levelId === this.currentLevel.id
    );
  }

  /** Clone slots the player can fill themselves (the relay ghost takes one on dailies). */
  public ownCloneSlots(): number {
    return Math.max(
      0,
      segmentMaxClones(this.currentLevel, this.currentSegment) -
        (this.isRelayRun() ? 1 : 0) -
        lockedSlotCount(this.currentLevel)
    );
  }

  /** daily-058: a chamber (or phase) with no echo slots at all: every run is live. */
  public echoesSealed(): boolean {
    return segmentMaxClones(this.currentLevel, this.currentSegment) === 0;
  }

  /** The locked, gold slot (relay ghost or stage 100's Memory Echo), or -1. */
  public lockedSlotIndex(): number {
    return this.isRelayRun() || lockedSlotCount(this.currentLevel) > 0 ? 0 : -1;
  }

  // ── Multi-phase chambers (stage 150) ─────────────────────────────────────

  /** Which phase of a multi-phase chamber is being played. */
  public currentSegment = 0;
  /** Phases already cleared this visit, in order. */
  public committedSegments: SegmentRun[] = [];
  /** The most recent run discarded in this phase (it returns as the shade). */
  public lastDiscardedInputs: number[] | null = null;
  /**
   * Crates the last beacon carried into this phase (`beaconCarriedCrates`).
   * The server rebuilds the same list by replaying the committed phases.
   */
  public carriedCrates: CarriedCrate[] = [];
  /**
   * daily-088: the chamber tick this phase starts on (the committed phases'
   * ticks summed), for a sky that persists across beacons (`eclipse.ts`).
   */
  public skyStartTick = 0;

  public isSegmented(): boolean {
    return Boolean(this.currentLevel.segments);
  }

  public isFinalSegment(): boolean {
    const n = this.currentLevel.segments?.length ?? 1;
    return this.currentSegment >= n - 1;
  }

  /** Echoes overwritten, erased or thrown away, ever (presentation only). */
  public echoesDiscarded(): number {
    return Number(readStorage(DISCARD_STORAGE_KEY) ?? '0') || 0;
  }

  /** A run was thrown away: count it, and remember it for the shade. */
  public noteDiscardedRun(ghost: GhostRun): void {
    writeStorage(DISCARD_STORAGE_KEY, String(this.echoesDiscarded() + 1));
    if (this.isSegmented()) this.lastDiscardedInputs = [...ghost.inputs];
  }

  /** The shade's recording for this phase (stage 150, phase 3). */
  public shadeInputs(): number[] | undefined {
    return this.currentLevel.lastEcho && this.isFinalSegment()
      ? (this.lastDiscardedInputs ?? undefined)
      : undefined;
  }

  /** A phase was cleared: lock it in and start the next one with empty slots. */
  public commitSegment(sim: SimulationState): void {
    this.recordUndo = null;
    const shade = this.shadeInputs();
    this.committedSegments.push({
      ghostRuns: [...this.ghostRuns],
      winningInputs: [...sim.recordedInputs],
      ...(shade ? { shadeInputs: shade } : {}),
    });
    this.carriedCrates = beaconCarriedCrates(sim);
    this.skyStartTick += sim.tick;
    this.currentSegment += 1;
    this.ghostRuns = [];
    this.lastDiscardedInputs = null;
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  private resetSegments(): void {
    this.currentSegment = 0;
    this.committedSegments = [];
    this.lastDiscardedInputs = null;
    this.carriedCrates = [];
    this.skyStartTick = 0;
  }

  private baseGhostsFor(levelId: string): GhostRun[] {
    if (
      this.mode === 'play' &&
      this.relayGhost &&
      this.relayGhost.levelId === levelId
    ) {
      return [this.relayGhost.ghostRun];
    }
    return [];
  }

  public needsTutorial(): boolean {
    return (
      this.hasTutorial() &&
      !this.profile.tutorialDone &&
      !readStorage(TUTORIAL_STORAGE_KEY)
    );
  }

  public async fetchInitData(): Promise<void> {
    try {
      const response = await fetch('/api/init');
      if (!response.ok) return;
      const data: InitResponse = await response.json();
      this.dailyDate = data.dailyDate ?? utcDateString();
      this.username = data.username;
      this.playersToday = data.playersToday;
      this.communityGoalProgress = data.communityGoalProgress;
      this.profile = data.profile;
      this.leaderboard = data.leaderboard;
      this.communityGhosts = data.communityGhosts;
      this.postKind = data.postKind;
      const postChallenge =
        data.postDailyChallenge ??
        (data.daily ? getDailyChallengeForDate(data.daily.date) : null);
      if (postChallenge && postChallenge.date <= this.dailyDate)
        this.postDailyChallenge = postChallenge;
      if (data.daily) {
        const challenge = getDailyChallengeForDate(data.daily.date);
        if (challenge && challenge.levelId === data.daily.levelId) {
          this.dailySelections.set(challenge.date, {
            type: 'daily-selection',
            challenge,
            daily: data.daily,
            ranked: challenge.date === this.dailyDate && !data.daily.finalized,
          });
        }
      }
      this.applyDailySelection();
      this.customLevel = data.customLevel;
      // Only posts bound to a chamber (mod challenge posts) pin a chamber;
      // plain posts start from the player's next uncleared chamber.
      this.postLevelIdFromInit =
        data.postKind === 'chamber' ? data.dailyLevelId : null;

      const mergedCustom: CustomLevelInfo[] = [];
      const seenCustom = new Set<string>();
      for (const info of [
        ...(data.customLevel ? [data.customLevel] : []),
        ...(data.customLevels ?? []),
        ...buildSeedCustomLevels(),
      ]) {
        if (seenCustom.has(info.id)) continue;
        seenCustom.add(info.id);
        mergedCustom.push(info);
      }
      this.customLevels = mergedCustom;
      this.registerCustomLevels(this.customLevels);

      if (this.profile.tutorialDone) {
        writeStorage(TUTORIAL_STORAGE_KEY, '1');
      }

      const untouched =
        !this.hasSelectedLevelManually &&
        this.ghostRuns.length === 0 &&
        !this.isWatchingReplay &&
        this.mode !== 'edit' &&
        this.mode !== 'verify';
      if (untouched) {
        if (this.needsTutorial()) {
          this.startTutorial(false);
        } else {
          this.mode = 'play';
          this.loadLevel(this.postLevelId() ?? IDLE_STAGE.id);
        }
      }

      this.notifyUi();
    } catch (err) {
      console.error('Failed to fetch init data, using local defaults:', err);
      if (this.leaderboard.length === 0) {
        this.leaderboard = buildSeedLeaderboard();
      }
      if (this.communityGhosts.length === 0) {
        this.communityGhosts = buildSeedCommunityGhosts();
      }
      this.notifyUi();
    }
  }

  /** Loads a chamber. Pausing is owned by pages: closing one unpauses. */
  private loadLevel(levelId: string): void {
    this.selectedDailyChallenge = this.dailyChallengeForLevel(levelId);
    this.applyDailySelection();
    this.currentLevel = this.resolveLevel(levelId);
    if (this.selectedDailyChallenge) {
      this.currentLevel = {
        ...this.currentLevel,
        dayLabel: formatDailyDayLabel(
          this.selectedDailyChallenge.date,
          this.currentLevel.dayLabel
        ),
      };
    }
    if (this.daily && this.serverRelayGhost && this.daily.levelId === levelId) {
      this.relayGhost = this.serverRelayGhost;
    } else if (
      DAILY_LEVELS.some((d) => d.id === levelId) &&
      dailyUsesRelay(this.currentLevel)
    ) {
      this.relayGhost = pickRelayGhost(this.currentLevel, this.communityGhosts);
    } else {
      this.relayGhost = null;
    }
    this.recordUndo = null;
    this.resetSegments();
    this.ghostRuns = this.baseGhostsFor(levelId);
    this.isWatchingReplay = false;
    this.resetScene();
  }

  /** Wandering off (Atlas, editor, ghosts) mid-tutorial counts as skipping it. */
  private leaveTutorialIfActive(): void {
    if (this.mode === 'tutorial') {
      writeStorage(TUTORIAL_STORAGE_KEY, '1');
      this.profile.tutorialDone = true;
      void postJson<TutorialCompleteResponse>('/api/tutorial/complete', {});
    }
  }

  public selectLevel(levelId: string): void {
    if (!this.isLevelAvailable(levelId)) return;
    const challenge = this.dailyChallengeForLevel(levelId);
    if (challenge) {
      this.selectDailyChallenge(challenge);
      return;
    }
    this.dailySelectionRevision += 1;
    soundManager.playUiClick();
    this.leaveTutorialIfActive();
    this.hasSelectedLevelManually = true;
    this.mode = 'play';
    this.loadLevel(levelId);
    this.notifyUi();
  }

  /** Loads the post's chamber, or the idle backdrop when there is none. */
  public goToPostLevel(): void {
    if (this.postDailyChallenge) {
      this.selectDailyChallenge(this.postDailyChallenge);
      return;
    }
    this.selectLevel(this.postLevelId() ?? IDLE_STAGE.id);
  }

  // ── Guided tutorial ──────────────────────────────────────────────────────

  /** The guided tutorial needs its chamber in the campaign. */
  public hasTutorial(): boolean {
    return LEVELS.some((lvl) => lvl.id === TUTORIAL_LEVEL_ID);
  }

  public startTutorial(withClick = true): void {
    if (!this.hasTutorial()) return;
    if (withClick) soundManager.playUiClick();
    this.hasSelectedLevelManually = true;
    this.mode = 'tutorial';
    this.tutorialStep = 'reach-switch';
    this.tutorialNotice = null;
    this.loadLevel(TUTORIAL_LEVEL_ID);
    this.notifyUi();
  }

  /** Called by the scene every fixed tick while the tutorial runs. */
  public onTutorialTick(sim: SimulationState): void {
    if (this.mode !== 'tutorial') return;
    const next = nextTutorialStep(
      this.tutorialStep,
      sim,
      this.ghostRuns.length
    );
    if (next !== this.tutorialStep) {
      this.tutorialStep = next;
      this.tutorialNotice = null;
      this.notifyUi();
    }
  }

  public setTutorialNotice(text: string | null): void {
    this.tutorialNotice = text;
    this.notifyUi();
  }

  public finishTutorial(skipped: boolean): void {
    writeStorage(TUTORIAL_STORAGE_KEY, '1');
    this.profile.tutorialDone = true;
    if (skipped) {
      void postJson<TutorialCompleteResponse>('/api/tutorial/complete', {});
    }
    this.mode = 'play';
    this.loadLevel(this.postLevelId() ?? IDLE_STAGE.id);
    this.notifyUi();
  }

  // ── Recording & attempts ─────────────────────────────────────────────────

  public triggerRecordClone(): void {
    if (this.sceneRecordHandler) {
      this.sceneRecordHandler();
    }
  }

  public restartCurrentAttemptOnly(): void {
    soundManager.playUiClick();
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  public fullResetLevel(): void {
    soundManager.playUiClick();
    this.ghostRuns = this.baseGhostsFor(this.currentLevel.id);
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  /** The last instant record, kept for a moment so it can be undone. */
  private recordUndo: {
    ghostRuns: GhostRun[];
    lastDiscarded: number[] | null;
    ghost: GhostRun;
  } | null = null;

  /**
   * Record Clone during a run: keep the clone and start the next attempt at
   * once (no card to click through). Says which slot it took and whether it
   * pushed out the oldest clone; `undoRecord` takes it back.
   */
  public recordCloneNow(ghost: GhostRun): { slot: number; replaced: boolean } {
    const locked = this.isRelayRun() ? 1 : 0;
    const own = this.ghostRuns.length - locked;
    const cap = this.ownCloneSlots();
    const replaced = cap > 0 && own >= cap;
    const undo = {
      ghostRuns: [...this.ghostRuns],
      lastDiscarded: this.lastDiscardedInputs,
      ghost,
    };
    this.addRecordedGhostAndContinue(ghost);
    this.recordUndo = undo;
    // Stage 100: the Memory Echo is slot 1, so your clones start at slot 2.
    const memory = lockedSlotCount(this.currentLevel);
    return { slot: Math.min(own + 1, Math.max(1, cap)) + memory, replaced };
  }

  public canUndoRecord(): boolean {
    return this.recordUndo !== null;
  }

  public clearRecordUndo(): void {
    this.recordUndo = null;
  }

  /**
   * Takes back the last instant record: the clones return as they were and
   * the run counts as thrown away (stage 150's shade remembers it).
   */
  public undoRecord(): void {
    const undo = this.recordUndo;
    if (!undo) return;
    this.recordUndo = null;
    soundManager.playUiClick();
    this.ghostRuns = undo.ghostRuns;
    this.lastDiscardedInputs = undo.lastDiscarded;
    this.noteDiscardedRun(undo.ghost);
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  public addRecordedGhostAndContinue(ghost: GhostRun): void {
    const locked = this.isRelayRun() ? this.ghostRuns.slice(0, 1) : [];
    const own = this.ghostRuns.slice(locked.length);
    const cap = this.ownCloneSlots();
    // The clone that slides out of a full set of slots is overwritten.
    const overwritten = cap > 0 && own.length >= cap ? own[0] : undefined;
    if (overwritten) this.noteDiscardedRun(overwritten);
    // Sliding window over the player's own clones; the relay ghost stays put.
    const nextOwn =
      cap <= 0
        ? []
        : own.length >= cap
          ? [...own.slice(own.length - cap + 1), ghost]
          : [...own, ghost];
    this.ghostRuns = [...locked, ...nextOwn];
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  public equipCommunityGhost(cg: CommunityGhost): void {
    if (!this.isLevelAvailable(cg.levelId)) return;
    // daily-058: a chamber with no echo slots takes no ghost.
    if (segmentMaxClones(this.resolveLevel(cg.levelId), 0) === 0) return;
    soundManager.playRecordClone();
    this.leaveTutorialIfActive();
    const switching = this.currentLevel.id !== cg.levelId;
    if (switching) this.loadLevel(cg.levelId);
    if (this.daily && cg.levelId === this.daily.levelId) {
      // On the daily chamber a recruited ghost becomes the relay (slot 1).
      this.mode = 'play';
      this.relayGhost = cg;
      this.ghostRuns = [cg.ghostRun];
    } else if (switching) {
      this.mode = 'play';
      this.ghostRuns = [cg.ghostRun];
    } else {
      const maxClones =
        this.currentLevel.maxClones - lockedSlotCount(this.currentLevel);
      if (this.ghostRuns.length >= maxClones) {
        this.ghostRuns = [
          cg.ghostRun,
          ...this.ghostRuns.slice(0, maxClones - 1),
        ];
      } else {
        this.ghostRuns = [...this.ghostRuns, cg.ghostRun];
      }
    }
    this.hasSelectedLevelManually = true;
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  /**
   * `segments`: every phase of a multi-phase run. The replay shows the last
   * one, so the crates its beacons carried in are rebuilt from the others.
   */
  public startWatchingReplay(
    levelId: string,
    ghostRuns: GhostRun[],
    playerInputs: number[],
    shadeInputs?: number[],
    segments?: readonly SegmentRun[]
  ): void {
    if (!this.isLevelAvailable(levelId)) return;
    soundManager.playUiClick();
    if (!this.isWatchingReplay) {
      this.replayReturn = {
        level: this.currentLevel,
        dailyChallenge: this.selectedDailyChallenge,
        ghostRuns: this.ghostRuns,
        mode: this.mode === 'tutorial' ? 'tutorial' : 'play',
      };
    }
    this.currentLevel = this.resolveLevel(levelId);
    this.isWatchingReplay = true;
    this.replayGhostRuns = ghostRuns;
    this.replayPlayerInputs = playerInputs;
    this.replayShadeInputs = shadeInputs;
    const entry =
      segments && this.currentLevel.segments
        ? replayEntryInto(this.currentLevel, segments, segments.length - 1)
        : null;
    this.replayCarriedCrates = entry?.carriedCrates ?? [];
    this.replaySkyStartTick = entry?.skyStartTick ?? 0;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  /** Ends a replay and puts the player back exactly where they were. */
  public stopWatchingReplay(): void {
    soundManager.playUiClick();
    const back = this.replayReturn;
    this.replayReturn = null;
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    if (back) {
      this.mode = back.mode;
      this.currentLevel = back.level;
      this.selectedDailyChallenge = back.dailyChallenge;
      this.applyDailySelection();
      this.ghostRuns = back.ghostRuns;
    } else {
      this.ghostRuns = this.baseGhostsFor(this.currentLevel.id);
    }
    this.resetScene();
    this.notifyUi();
  }

  public async submitVictoryRun(
    sim: SimulationState,
    stars: number
  ): Promise<VictorySummary> {
    const moves = Math.max(1, sim.player.moveCount);
    const winningInputs = [...sim.recordedInputs];
    this.lastWinningInputs = winningInputs;
    const shade = this.shadeInputs();
    const { attempts, timeMs, segments } = this.runTotals(sim);
    const level = this.currentLevel;
    const ghostRuns = [...this.ghostRuns];
    const dailyChallenge =
      this.selectedDailyChallenge?.levelId === level.id
        ? this.selectedDailyChallenge
        : undefined;

    const result = await postJson<SubmitRunResponse>('/api/submit-run', {
      levelId: level.id,
      ...(dailyChallenge ? { challengeDate: dailyChallenge.date } : {}),
      attempts,
      timeMs,
      moves,
      stars,
      skinId: this.profile.selectedSkin,
      ghostRuns,
      winningInputs,
      ...(segments ? { segments } : {}),
    });
    if (result.ok) {
      const data = result.data;
      this.profile = data.profile;
      this.leaderboard = data.leaderboard;
      if (
        this.daily &&
        dailyChallenge &&
        sameDailyChallenge(dailyChallenge, this.selectedDailyChallenge) &&
        data.daily?.qualified
      ) {
        this.daily = { ...this.daily, runners: data.daily.runners };
      }
      this.notifyUi();
      return {
        level,
        ...(dailyChallenge ? { dailyChallenge } : {}),
        attempts: data.attempts,
        timeMs: data.timeMs,
        moves,
        stars: data.stars,
        inkEarned: data.inkEarned,
        fragmentEarned: data.fragmentEarned,
        newlyUnlockedRelic: data.newlyUnlockedRelic,
        newlyUnlockedSkin: data.newlyUnlockedSkin,
        ghostRuns,
        winningInputs,
        ...(shade ? { shadeInputs: shade } : {}),
        daily: data.daily,
        flair: data.flair,
        verified: true,
      };
    }

    // The server answered and refused the run (sealed vault, failed replay):
    // nothing is granted, locally or on the server.
    if (!result.offline) {
      return {
        level,
        ...(dailyChallenge ? { dailyChallenge } : {}),
        attempts,
        timeMs,
        moves,
        stars: 0,
        inkEarned: 0,
        fragmentEarned: 0,
        newlyUnlockedRelic: null,
        newlyUnlockedSkin: null,
        ghostRuns,
        winningInputs,
        ...(shade ? { shadeInputs: shade } : {}),
        daily: null,
        flair: null,
        verified: false,
        rejected: result.message,
      };
    }

    // Local fallback update (offline / outside Reddit)
    const prevStars = this.profile.starsByLevel[level.id] ?? 0;
    this.profile.starsByLevel[level.id] = Math.max(prevStars, stars);
    this.profile.spiritInk += 50;
    this.profile.mapFragments += 1;
    const { newlyUnlockedSkin, newlyUnlockedRelic } = grantCollectionReward(
      this.profile,
      level
    );
    this.notifyUi();

    return {
      level,
      ...(dailyChallenge ? { dailyChallenge } : {}),
      attempts,
      timeMs,
      moves,
      stars,
      inkEarned: 50,
      fragmentEarned: 1,
      newlyUnlockedRelic,
      newlyUnlockedSkin,
      ghostRuns,
      winningInputs,
      ...(shade ? { shadeInputs: shade } : {}),
      daily: null,
      flair: null,
      verified: false,
    };
  }

  /**
   * Clones used and time taken by this run. A multi-phase chamber counts
   * every phase: the committed ones plus the one just cleared.
   */
  public runTotals(sim: SimulationState): {
    attempts: number;
    timeMs: number;
    segments: SegmentRun[] | null;
  } {
    if (!this.isSegmented()) {
      return {
        attempts: this.ghostRuns.length + 1,
        timeMs: ticksToMs(sim.tick),
        segments: null,
      };
    }
    const shade = this.shadeInputs();
    const segments: SegmentRun[] = [
      ...this.committedSegments,
      {
        ghostRuns: [...this.ghostRuns],
        winningInputs: [...sim.recordedInputs],
        ...(shade ? { shadeInputs: shade } : {}),
      },
    ];
    return {
      attempts: segments.reduce((n, part) => n + part.ghostRuns.length + 1, 0),
      timeMs: ticksToMs(
        segments.reduce((n, part) => n + part.winningInputs.length, 0)
      ),
      segments,
    };
  }

  public async shareGhostToCommunity(
    ghostRun: GhostRun,
    title: string
  ): Promise<boolean> {
    const result = await postJson<ShareGhostResponse>('/api/share-ghost', {
      levelId: this.currentLevel.id,
      title,
      roleLabel: ghostRun.roleLabel,
      ghostRun,
    });
    if (result.ok) {
      this.communityGhosts = result.data.communityGhosts;
      this.notifyUi();
    }
    return result.ok;
  }

  public async upvoteCommunityGhost(ghostId: string): Promise<boolean> {
    soundManager.playUiClick();
    const result = await postJson<UpvoteGhostResponse>('/api/upvote-ghost', {
      ghostId,
    });
    if (result.ok) {
      this.communityGhosts = result.data.communityGhosts;
      this.notifyUi();
    }
    return result.ok;
  }

  public async postVictoryComment(summary: VictorySummary): Promise<boolean> {
    soundManager.playUiClick();
    const result = await postJson<PostVictoryCommentResponse>(
      '/api/post-victory-comment',
      {
        levelId: summary.level.id,
        attempts: summary.attempts,
        timeMs: summary.timeMs,
        moves: summary.moves,
        stars: summary.stars,
      }
    );
    return result.ok && result.data.posted;
  }

  public async selectSkin(skinId: SkinId): Promise<void> {
    if (!this.profile.unlockedSkins.includes(skinId)) return;
    soundManager.playUiClick();
    this.profile.selectedSkin = skinId;
    this.ghostRuns = this.ghostRuns.map((g) => ({ ...g, skinId }));
    this.notifyUi();
    const result = await postJson<SelectSkinResponse>('/api/select-skin', {
      skinId,
    });
    if (result.ok) {
      this.profile = result.data.profile;
      this.notifyUi();
    }
  }

  public async setFlairOptOut(optOut: boolean): Promise<boolean> {
    const result = await postJson<FlairPreferenceResponse>(
      '/api/profile/flair',
      { optOut }
    );
    if (result.ok) {
      this.profile = result.data.profile;
      this.notifyUi();
    }
    return result.ok;
  }

  // ── Chamber editor ───────────────────────────────────────────────────────

  public compileDraft(): LevelDef {
    const level = compileCustomLevel(this.editorSpec, {
      id: DRAFT_LEVEL_ID,
      title: 'Your Chamber',
      creator: this.username,
      parClones: 0,
      parTimeMs: 0,
    });
    return {
      ...level,
      dayLabel: 'Chamber Editor',
      subtitle: 'Test run: escape your own chamber to unlock publishing.',
    };
  }

  public editorProblems(): string[] {
    return validateCustomLevelSpec(this.editorSpec);
  }

  public openEditor(): void {
    soundManager.playUiClick();
    this.leaveTutorialIfActive();
    this.mode = 'edit';
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.editorNotice = null;
    this.currentLevel = this.compileDraft();
    this.ghostRuns = [];
    this.resetScene();
    this.notifyUi();
  }

  public exitEditor(): void {
    this.mode = 'play';
    this.goToPostLevel();
  }

  public setEditorTool(tool: EditorTool): void {
    soundManager.playUiClick();
    this.editorTool = tool;
    this.editorNotice = null;
    this.notifyUi();
  }

  public setEditorColor(color: EditorColor): void {
    soundManager.playUiClick();
    this.editorColor = color;
    if (this.editorTool !== 'switch' && this.editorTool !== 'laser') {
      this.editorTool = 'switch';
    }
    this.notifyUi();
  }

  public cycleEditorTheme(): void {
    this.commitSpec({
      ...this.editorSpec,
      theme: (this.editorSpec.theme + 1) % EDITOR_THEMES.length,
    });
  }

  public resetEditorToStarter(): void {
    this.commitSpec(createStarterSpec());
  }

  private commitSpec(spec: CustomLevelSpec): void {
    if (spec === this.editorSpec) return;
    this.editorSpec = spec;
    this.verifiedSolution = null;
    writeStorage(DRAFT_STORAGE_KEY, JSON.stringify(spec));
    if (this.mode === 'edit') {
      this.currentLevel = this.compileDraft();
      this.resetScene();
    }
    this.notifyUi();
  }

  private setNotice(text: string | null): void {
    if (this.editorNotice !== text) {
      this.editorNotice = text;
      this.notifyUi();
    }
  }

  /** Pointer input from the scene, already converted to grid cells. */
  public applyEditorPointer(
    col: number,
    row: number,
    phase: 'down' | 'move' | 'up'
  ): void {
    if (this.mode !== 'edit') return;
    if (phase === 'up') {
      this.editorStroke = null;
      this.editorLastCell = '';
      return;
    }
    const cellKey = `${col},${row}`;
    if (
      phase === 'move' &&
      (this.editorStroke === null || cellKey === this.editorLastCell)
    ) {
      return;
    }
    this.editorLastCell = cellKey;

    const tool = this.editorTool;
    const spec = this.editorSpec;

    if (tool === 'stone' || tool === 'ledge' || tool === 'erase') {
      const tile: EditorTile = tool === 'stone' ? '#' : '=';
      if (phase === 'down') {
        this.editorStroke =
          tool === 'erase' || tileAt(spec, col, row) === tile
            ? 'erase'
            : 'paint';
      }
      if (this.editorStroke === 'erase') {
        const cleared = objectAt(spec, col, row)
          ? withoutObjectAt(spec, col, row)
          : withTile(spec, col, row, '.');
        this.commitSpec(cleared);
      } else {
        this.commitSpec(
          withTile(withoutObjectAt(spec, col, row), col, row, tile)
        );
      }
      this.setNotice(null);
      return;
    }

    if (phase !== 'down') return;
    this.editorStroke = null;

    const existing = objectAt(spec, col, row);
    if (existing === tool) {
      this.commitSpec(withoutObjectAt(spec, col, row));
      this.setNotice(null);
      soundManager.playUiClick();
      return;
    }
    if (existing) {
      this.setNotice('Something is already in that cell. Erase it first.');
      return;
    }

    const color = this.editorColor;
    const problem = describePlacementProblem(spec, tool, { col, row, color });
    if (problem) {
      this.setNotice(problem);
      return;
    }

    if (tool === 'switch') {
      if (spec.switches.length >= EDITOR_MAX_SWITCHES) {
        this.setNotice(
          `Chambers can have up to ${EDITOR_MAX_SWITCHES} switches.`
        );
        return;
      }
      this.commitSpec({
        ...spec,
        switches: [...spec.switches, { col, row, color }],
      });
    } else if (tool === 'laser') {
      if (spec.lasers.length >= EDITOR_MAX_LASERS) {
        this.setNotice(`Chambers can have up to ${EDITOR_MAX_LASERS} lasers.`);
        return;
      }
      this.commitSpec({
        ...spec,
        lasers: [...spec.lasers, { col, row, color }],
      });
    } else if (tool === 'spike') {
      const spikes = spec.spikes ?? [];
      if (spikes.length >= EDITOR_MAX_SPIKES) {
        this.setNotice(`Chambers can have up to ${EDITOR_MAX_SPIKES} spikes.`);
        return;
      }
      this.commitSpec({ ...spec, spikes: [...spikes, { col, row }] });
    } else if (tool === 'crate') {
      const crates = spec.crates ?? [];
      if (crates.length >= EDITOR_MAX_CRATES) {
        this.setNotice(`Chambers can have up to ${EDITOR_MAX_CRATES} crates.`);
        return;
      }
      this.commitSpec({ ...spec, crates: [...crates, { col, row }] });
    } else if (tool === 'spring') {
      const springs = spec.springs ?? [];
      if (springs.length >= EDITOR_MAX_SPRINGS) {
        this.setNotice(
          `Chambers can have up to ${EDITOR_MAX_SPRINGS} springs.`
        );
        return;
      }
      this.commitSpec({ ...spec, springs: [...springs, { col, row }] });
    } else if (tool === 'key') {
      this.commitSpec({ ...spec, key: { col, row } });
    } else if (tool === 'spawn') {
      this.commitSpec({ ...spec, spawn: { col, row } });
    } else {
      this.commitSpec({ ...spec, exit: { col, row } });
    }
    soundManager.playSwitchOn();
    this.setNotice(null);
  }

  /** Test run: the creator has to escape before Publish unlocks. */
  public startVerification(): string | null {
    const problem = this.editorProblems()[0];
    if (problem) return problem;
    soundManager.playUiClick();
    this.mode = 'verify';
    this.verifiedSolution = null;
    this.currentLevel = this.compileDraft();
    this.ghostRuns = [];
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
    return null;
  }

  public backToEditor(): void {
    soundManager.playUiClick();
    this.mode = 'edit';
    this.pausedForModal = false;
    this.currentLevel = this.compileDraft();
    this.ghostRuns = [];
    this.resetScene();
    this.notifyUi();
  }

  public captureVerifiedSolution(sim: SimulationState): VerifiedSolution {
    const solution: VerifiedSolution = {
      ghostRuns: [...this.ghostRuns],
      winningInputs: [...sim.recordedInputs],
      ticks: sim.tick,
    };
    this.verifiedSolution = solution;
    return solution;
  }

  public async publishDraft(
    title: string
  ): Promise<{ ok: true; postUrl: string } | { ok: false; message: string }> {
    const solution = this.verifiedSolution;
    if (!solution) {
      return { ok: false, message: 'Beat your chamber first, then publish.' };
    }
    const result = await postJson<PublishLevelResponse>('/api/levels/publish', {
      title,
      spec: this.editorSpec,
      ghostRuns: solution.ghostRuns,
      winningInputs: solution.winningInputs,
    });
    return result.ok ? { ok: true, postUrl: result.data.postUrl } : result;
  }

  public getCombinedInput(
    kbLeft: boolean,
    kbRight: boolean,
    kbJump: boolean,
    kbFire = false,
    kbSwap = false,
    kbChain = false
  ): InputBitmask {
    let mask = INPUT_NONE;
    if (kbLeft || this.virtualLeft) mask |= INPUT_LEFT;
    if (kbRight || this.virtualRight) mask |= INPUT_RIGHT;
    if (kbJump || this.virtualJump) mask |= INPUT_JUMP;
    // The bow only exists in chambers that hand it out.
    if (this.currentLevel.quiver) {
      if (kbFire || this.virtualFire) mask |= INPUT_FIRE;
      if (kbSwap || this.virtualSwap) mask |= INPUT_SWAP;
    }
    // So does the Gaol Chain.
    if (this.currentLevel.chain && (kbChain || this.virtualChain)) {
      mask |= INPUT_CHAIN;
    }
    return mask;
  }
}

export const gameController = new GameController();
