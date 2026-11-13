import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type CommunityGhost,
  type GhostRun,
  type InitResponse,
  type InputBitmask,
  type LeaderboardEntry,
  type PlayerProfile,
  type PostKind,
  type PostVictoryCommentResponse,
  type RelicId,
  type SelectSkinResponse,
  type ShareGhostResponse,
  type SkinId,
  type SubmitRunResponse,
  type UpvoteGhostResponse,
} from '../../shared/api';
import { isRecord } from '../../shared/guards';
import { getLevelById, LEVELS, type LevelDef } from '../../shared/levels';
import {
  buildSeedCommunityGhosts,
  buildSeedLeaderboard,
} from '../../shared/presets';
import { ticksToMs, type SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

export type VictorySummary = {
  level: LevelDef;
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
  verified: boolean;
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

type Listener = () => void;

const postJson = async <T>(
  url: string,
  body: unknown
): Promise<{ ok: true; data: T } | { ok: false; message: string }> => {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.ok) {
      const data: T = await response.json();
      return { ok: true, data };
    }
    const err: unknown = await response.json().catch(() => null);
    const message =
      isRecord(err) && typeof err.message === 'string'
        ? err.message
        : 'Request failed';
    return { ok: false, message };
  } catch (err) {
    console.error(`Request to ${url} failed:`, err);
    return { ok: false, message: 'Could not reach the server' };
  }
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
    unlockedSkins: ['hooded-runner'],
    selectedSkin: 'hooded-runner',
  };
  public leaderboard: LeaderboardEntry[] = buildSeedLeaderboard();
  public communityGhosts: CommunityGhost[] = buildSeedCommunityGhosts();

  public postKind: PostKind = 'none';
  private postLevelIdFromInit: string | null = null;

  public currentLevel: LevelDef = LEVELS[0]!;
  public ghostRuns: GhostRun[] = [];
  public lastWinningInputs: number[] = [];

  public isWatchingReplay = false;
  public replayGhostRuns: GhostRun[] = [];
  public replayPlayerInputs: number[] = [];
  /** Where "Back" from a replay returns to. */
  private replayReturn: {
    level: LevelDef;
    ghostRuns: GhostRun[];
  } | null = null;

  public pausedForModal = false;
  private hasSelectedLevelManually = false;

  // Virtual touch/button input flags
  public virtualLeft = false;
  public virtualRight = false;
  public virtualJump = false;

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

  /** Campaign chamber by id. */
  public resolveLevel(levelId: string): LevelDef {
    return getLevelById(levelId);
  }

  public levelTitle(levelId: string): string {
    return this.resolveLevel(levelId).title;
  }

  /** The chamber this Reddit post is about (or the player's next chamber). */
  public postLevelId(): string {
    return this.postLevelIdFromInit ?? this.nextCampaignLevelId();
  }

  /** First campaign chamber the player hasn't cleared. */
  public nextCampaignLevelId(): string {
    const next = LEVELS.find(
      (lvl) => (this.profile.starsByLevel[lvl.id] ?? 0) === 0
    );
    return (next ?? LEVELS[LEVELS.length - 1] ?? LEVELS[0]!).id;
  }

  public async fetchInitData(): Promise<void> {
    try {
      const response = await fetch('/api/init');
      if (!response.ok) return;
      const data: InitResponse = await response.json();
      this.username = data.username;
      this.playersToday = data.playersToday;
      this.communityGoalProgress = data.communityGoalProgress;
      this.profile = data.profile;
      this.leaderboard = data.leaderboard;
      this.communityGhosts = data.communityGhosts;
      this.postKind = data.postKind;
      // Only posts bound to a chamber (mod challenge posts) pin a chamber;
      // plain posts start from the player's next uncleared chamber.
      this.postLevelIdFromInit =
        data.postKind === 'chamber' ? data.dailyLevelId : null;

      const untouched =
        !this.hasSelectedLevelManually &&
        this.ghostRuns.length === 0 &&
        !this.isWatchingReplay;
      if (untouched) {
        this.loadLevel(this.postLevelId());
      }

      this.notifyUi();
    } catch (err) {
      console.error('Failed to fetch init data, using local defaults:', err);
    }
  }

  /** Loads a chamber. Pausing is owned by pages: closing one unpauses. */
  private loadLevel(levelId: string): void {
    this.currentLevel = this.resolveLevel(levelId);
    this.ghostRuns = [];
    this.isWatchingReplay = false;
    this.resetScene();
  }

  public selectLevel(levelId: string): void {
    soundManager.playUiClick();
    this.hasSelectedLevelManually = true;
    this.loadLevel(levelId);
    this.notifyUi();
  }

  public goToPostLevel(): void {
    this.selectLevel(this.postLevelId());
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
    this.ghostRuns = [];
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  public addRecordedGhostAndContinue(ghost: GhostRun): void {
    const own = this.ghostRuns;
    const cap = this.currentLevel.maxClones;
    // Sliding window: once every slot is full the oldest clone drops off.
    this.ghostRuns =
      own.length >= cap
        ? [...own.slice(own.length - cap + 1), ghost]
        : [...own, ghost];
    this.isWatchingReplay = false;
    this.pausedForModal = false;
    this.resetScene();
    this.notifyUi();
  }

  public equipCommunityGhost(cg: CommunityGhost): void {
    soundManager.playRecordClone();
    if (this.currentLevel.id !== cg.levelId) {
      this.currentLevel = this.resolveLevel(cg.levelId);
      this.ghostRuns = [cg.ghostRun];
    } else {
      const maxClones = this.currentLevel.maxClones;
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

  public startWatchingReplay(
    levelId: string,
    ghostRuns: GhostRun[],
    playerInputs: number[]
  ): void {
    soundManager.playUiClick();
    if (!this.isWatchingReplay) {
      this.replayReturn = {
        level: this.currentLevel,
        ghostRuns: this.ghostRuns,
      };
    }
    this.currentLevel = this.resolveLevel(levelId);
    this.isWatchingReplay = true;
    this.replayGhostRuns = ghostRuns;
    this.replayPlayerInputs = playerInputs;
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
      this.currentLevel = back.level;
      this.ghostRuns = back.ghostRuns;
    } else {
      this.ghostRuns = [];
    }
    this.resetScene();
    this.notifyUi();
  }

  public async submitVictoryRun(
    sim: SimulationState,
    stars: number
  ): Promise<VictorySummary> {
    const attempts = this.ghostRuns.length + 1;
    const moves = Math.max(1, sim.player.moveCount);
    const winningInputs = [...sim.recordedInputs];
    const timeMs = ticksToMs(sim.tick);
    this.lastWinningInputs = winningInputs;

    const result = await postJson<SubmitRunResponse>('/api/submit-run', {
      levelId: this.currentLevel.id,
      attempts,
      timeMs,
      moves,
      stars,
      skinId: this.profile.selectedSkin,
      ghostRuns: this.ghostRuns,
      winningInputs,
    });
    if (result.ok) {
      const data = result.data;
      this.profile = data.profile;
      this.leaderboard = data.leaderboard;
      this.notifyUi();
      return {
        level: this.currentLevel,
        attempts: data.attempts,
        timeMs: data.timeMs,
        moves,
        stars: data.stars,
        inkEarned: data.inkEarned,
        fragmentEarned: data.fragmentEarned,
        newlyUnlockedRelic: data.newlyUnlockedRelic,
        newlyUnlockedSkin: data.newlyUnlockedSkin,
        ghostRuns: [...this.ghostRuns],
        winningInputs,
        verified: true,
      };
    }

    // Local fallback update (offline / outside Reddit)
    const prevStars = this.profile.starsByLevel[this.currentLevel.id] ?? 0;
    this.profile.starsByLevel[this.currentLevel.id] = Math.max(
      prevStars,
      stars
    );
    this.profile.spiritInk += 50;
    this.profile.mapFragments += 1;
    this.notifyUi();

    return {
      level: this.currentLevel,
      attempts,
      timeMs,
      moves,
      stars,
      inkEarned: 50,
      fragmentEarned: 1,
      newlyUnlockedRelic: this.currentLevel.rewardRelicId,
      newlyUnlockedSkin: this.currentLevel.rewardSkinId ?? null,
      ghostRuns: [...this.ghostRuns],
      winningInputs,
      verified: false,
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
    soundManager.playUiClick();
    this.profile.selectedSkin = skinId;
    this.notifyUi();
    const result = await postJson<SelectSkinResponse>('/api/select-skin', {
      skinId,
    });
    if (result.ok) {
      this.profile = result.data.profile;
      this.notifyUi();
    }
  }

  public getCombinedInput(
    kbLeft: boolean,
    kbRight: boolean,
    kbJump: boolean
  ): InputBitmask {
    let mask = INPUT_NONE;
    if (kbLeft || this.virtualLeft) mask |= INPUT_LEFT;
    if (kbRight || this.virtualRight) mask |= INPUT_RIGHT;
    if (kbJump || this.virtualJump) mask |= INPUT_JUMP;
    return mask;
  }
}

export const gameController = new GameController();
