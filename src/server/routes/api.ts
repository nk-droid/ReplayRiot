import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import { isT3 } from '@devvit/web/shared';
import type {
  CommunityGhost,
  CustomLevelInfo,
  DailyInfo,
  ErrorResponse,
  GhostRun,
  FlairPreferenceResponse,
  InitResponse,
  LeaderboardEntry,
  PostKind,
  PostVictoryCommentRequest,
  PostVictoryCommentResponse,
  PublishLevelResponse,
  ReplayRiotPostData,
  SegmentRun,
  SelectSkinRequest,
  SelectSkinResponse,
  ShareGhostRequest,
  ShareGhostResponse,
  SubmitRunResponse,
  TutorialCompleteResponse,
  UpvoteGhostRequest,
  UpvoteGhostResponse,
} from '../../shared/api';
import { vaultOpenFor } from '../../shared/campaign';
import { grantCollectionReward } from '../../shared/collection';
import {
  awardRunSecrets,
  isAssistedLoadout,
  sanitizeLoadout,
} from '../../shared/satchel';
import {
  getDailyLevelIdForDate,
  getDailyChallengeForDate,
  canRankDailyChallenge,
  formatDailyDayLabel,
  isDailyLevelAvailable,
  previousUtcDate,
  utcDateString,
} from '../../shared/daily';
import {
  buildSeedCustomLevels,
  compileCustomLevel,
  CUSTOM_LEVEL_PREFIX,
  parseCustomLevelSpec,
  PUBLISH_DAILY_LIMIT,
  sanitizeLevelTitle,
  validateCustomLevelSpec,
} from '../../shared/editor';
import {
  isRecord,
  parseGhostRuns,
  parseInputs,
  parseSegmentRuns,
  sameInputs,
  sanitizeText,
} from '../../shared/guards';
import {
  buildSeedCommunityGhosts,
  buildSeedLeaderboard,
} from '../../shared/presets';
import {
  calculateStars,
  MAX_RUN_TICKS,
  ticksToMs,
  verifyRun,
  verifySegmentedRun,
} from '../../shared/simulation';
import { getLevelById, LEVELS, segmentMaxClones } from '../../shared/levels';
import { TUTORIAL_LEVEL_ID } from '../../shared/tutorial';
import {
  incrementCustomClears,
  listCustomLevels,
  loadCustomLevel,
  newCustomLevelId,
  resolveLevel,
  saveCustomLevel,
  toCustomLevelInfo,
} from '../core/customLevels';
import {
  getDailyRecordForPost,
  getDailyRecord,
  getDailySelection,
  recordDailyResult,
  refreshScoreboardComment,
} from '../core/daily';
import { applyRiotFlair, removeRiotFlair } from '../core/flair';
import { getSplashSummary } from '../core/splash';
import {
  ALL_SKINS,
  REWARD_SKINS,
  createDefaultProfile,
  getCommunityGhosts,
  getLeaderboard,
  getProfile,
  getRunner,
  postUrlFor,
  recordGhostUpvote,
  saveCommunityGhosts,
  saveLeaderboardEntry,
  saveProfile,
} from '../core/store';

export const api = new Hono();

const fail = (message: string): ErrorResponse => ({ status: 'error', message });

const readJson = async (req: {
  json: () => Promise<unknown>;
}): Promise<unknown> => {
  try {
    return await req.json();
  } catch {
    return null;
  }
};

const isSkinId = (value: unknown): value is (typeof ALL_SKINS)[number] =>
  typeof value === 'string' &&
  [...ALL_SKINS, ...REWARD_SKINS].some((s) => s === value);

api.get('/splash', async (c) => {
  try {
    return c.json(await getSplashSummary(redis, context));
  } catch (error) {
    console.error('Could not load feed card context:', error);
    return c.json(fail('Could not load feed card context'), 503);
  }
});

api.get('/init', async (c) => {
  const postId = context.postId ?? 'local-post';

  try {
    const runner = await getRunner();
    const todayUtc = utcDateString();
    const [
      profile,
      communityGhosts,
      rawPlayersToday,
      rawClears,
      rawBoundLevelId,
      listedCustomLevels,
    ] = await Promise.all([
      getProfile(runner.name),
      getCommunityGhosts(),
      redis.get(`stats:${todayUtc}:players`),
      redis.get('stats:communityClears'),
      context.postId
        ? redis.get(`post:level:${context.postId}`)
        : Promise.resolve(undefined),
      listCustomLevels(20),
    ]);

    const boundLevelId =
      rawBoundLevelId && isDailyLevelAvailable(rawBoundLevelId, todayUtc)
        ? rawBoundLevelId
        : null;
    let postKind: PostKind = boundLevelId ? 'chamber' : 'none';
    let daily: DailyInfo | null = null;
    let customLevel: CustomLevelInfo | null = null;

    if (boundLevelId?.startsWith(CUSTOM_LEVEL_PREFIX)) {
      const stored = await loadCustomLevel(boundLevelId);
      if (stored) {
        customLevel = await toCustomLevelInfo(stored);
        postKind = 'custom';
      }
    }

    const postData = isRecord(context.postData) ? context.postData : null;
    const postRecord = context.postId
      ? await getDailyRecordForPost(context.postId)
      : null;
    const postDate =
      postRecord?.date ??
      (postData?.kind === 'daily' && typeof postData.date === 'string'
        ? postData.date
        : null);
    const postDailyChallenge =
      postDate && postDate <= todayUtc
        ? getDailyChallengeForDate(postDate)
        : null;
    if (postDailyChallenge) {
      postKind = 'daily';
      const selection = await getDailySelection(
        postDailyChallenge.date,
        todayUtc
      );
      daily = selection?.daily ?? null;
    }

    const customLevels = customLevel
      ? [
          customLevel,
          ...listedCustomLevels.filter((c) => c.id !== customLevel.id),
        ]
      : listedCustomLevels;

    const leaderboard = await getLeaderboard(customLevel?.id);
    const playersToday = rawPlayersToday ? parseInt(rawPlayersToday, 10) : 0;
    const communityClears = rawClears ? parseInt(rawClears, 10) : 0;

    const todayDailyId = getDailyLevelIdForDate(todayUtc);
    const resolvedDailyId =
      postDailyChallenge?.levelId ?? daily?.levelId ?? todayDailyId;
    const dailyLevel = resolvedDailyId
      ? getLevelById(resolvedDailyId)
      : undefined;
    const todayDailyTitle = dailyLevel?.title ?? 'Clocktower Relay';
    const todayDailySubtitle =
      dailyLevel?.subtitle ??
      'Co-op time-clone puzzle with a community relay ghost.';
    const todayDailyDayLabel = formatDailyDayLabel(
      postDailyChallenge?.date ?? daily?.date ?? todayUtc,
      dailyLevel?.dayLabel
    ).replace(/\s*[\u2022\u00b7]\s*/g, ' — ');
    const todayDailyBg =
      dailyLevel?.bgAssetUrl ?? 'assets/backgrounds/gearwork-foundry.jpg';

    return c.json<InitResponse>({
      type: 'init',
      dailyDate: todayUtc,
      postDailyChallenge,
      postId,
      username: runner.name,
      dailyLevelId:
        customLevel?.id ??
        postDailyChallenge?.levelId ??
        boundLevelId ??
        todayDailyId,
      todayDailyTitle,
      todayDailySubtitle,
      todayDailyDayLabel,
      todayDailyBg,
      playersToday,
      communityGoalProgress: Math.min(100, communityClears * 5),
      profile,
      leaderboard: leaderboard.filter((entry) =>
        isDailyLevelAvailable(entry.levelId, todayUtc)
      ),
      communityGhosts: communityGhosts.filter((entry) =>
        isDailyLevelAvailable(entry.levelId, todayUtc)
      ),
      postKind,
      daily,
      customLevel,
      customLevels,
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    const fallbackUsername = 'u/TimeRunner';
    const fallbackDailyId = getDailyLevelIdForDate(utcDateString());
    const fallbackDailyLevel = fallbackDailyId
      ? getLevelById(fallbackDailyId)
      : undefined;
    const todayDailyTitle = fallbackDailyLevel?.title ?? 'Clocktower Relay';
    const todayDailySubtitle =
      fallbackDailyLevel?.subtitle ??
      'Co-op time-clone puzzle with a community relay ghost.';
    const todayDailyDayLabel = formatDailyDayLabel(
      utcDateString(),
      fallbackDailyLevel?.dayLabel
    ).replace(/\s*[\u2022\u00b7]\s*/g, ' — ');
    const todayDailyBg =
      fallbackDailyLevel?.bgAssetUrl ??
      'assets/backgrounds/gearwork-foundry.jpg';
    return c.json<InitResponse>({
      type: 'init',
      dailyDate: utcDateString(),
      postId,
      username: fallbackUsername,
      dailyLevelId: fallbackDailyId,
      todayDailyTitle,
      todayDailySubtitle,
      todayDailyDayLabel,
      todayDailyBg,
      playersToday: 0,
      communityGoalProgress: 0,
      profile: createDefaultProfile(fallbackUsername),
      leaderboard: buildSeedLeaderboard().filter((entry) =>
        isDailyLevelAvailable(entry.levelId, utcDateString())
      ),
      communityGhosts: buildSeedCommunityGhosts().filter((entry) =>
        isDailyLevelAvailable(entry.levelId, utcDateString())
      ),
      postKind: 'none',
      daily: null,
      customLevel: null,
      customLevels: buildSeedCustomLevels(),
    });
  }
});

api.get('/daily', async (c) => {
  const date = c.req.query('date');
  if (!date || !getDailyChallengeForDate(date))
    return c.json(fail('Unknown daily challenge date'), 400);
  if (date > utcDateString())
    return c.json(fail('This daily challenge has not been released yet'), 403);
  const selection = await getDailySelection(date, utcDateString());
  return selection
    ? c.json(selection)
    : c.json(fail('Unknown daily challenge'), 404);
});

/**
 * Every escape is replayed on the server with the shared deterministic engine.
 * Attempts, time and stars come from that replay, never from the client.
 */
api.post('/submit-run', async (c) => {
  try {
    const body = await readJson(c.req);
    if (!isRecord(body)) return c.json(fail('Malformed run'), 400);

    const level = await resolveLevel(sanitizeText(body.levelId, 60));
    if (!level) return c.json(fail('Unknown chamber'), 400);
    if (!isDailyLevelAvailable(level.id, utcDateString()))
      return c.json(
        fail('This daily challenge has not been released yet'),
        403
      );

    const challenge =
      typeof body.challengeDate === 'string'
        ? getDailyChallengeForDate(body.challengeDate)
        : null;
    if (
      body.challengeDate !== undefined &&
      (!challenge ||
        challenge.levelId !== level.id ||
        challenge.date > utcDateString())
    )
      return c.json(fail('Daily date and chamber do not match'), 400);

    const runner = await getRunner();
    const profile = await getProfile(runner.name);
    // Vaults need Gold Fragments from their own region (server-enforced).
    if (!vaultOpenFor(level, profile)) {
      return c.json(
        fail(
          `Vault locked: collect ${level.vaultUnlock?.goldFragments ?? 0} Gold Fragments in Region ${level.vaultUnlock?.region ?? 1} first.`
        ),
        403
      );
    }

    // Only items the player owns, on chambers that allow them, are replayed.
    const loadout = sanitizeLoadout(body.loadout, {
      campaign: LEVELS.some((lvl) => lvl.id === level.id),
      boss: Boolean(level.boss),
      spoils: profile.satchelSpoils,
      relics: profile.bossRelicUses,
    });

    // Multi-phase chambers (stage 150) send every committed phase; each is
    // replayed from its own spawn. Attempts and time come from the replays.
    let segments: SegmentRun[] | null = null;
    let ghostRuns: GhostRun[] | null;
    let winningInputs: number[] | null;
    let verified: {
      escaped: boolean;
      ticks: number;
      goldFragmentCollected?: boolean;
      collectedInkCaches?: string[];
    };
    let verifiedAttempts: number;
    if (level.segments) {
      segments = parseSegmentRuns(
        body.segments,
        (segment) => segmentMaxClones(level, segment),
        level.segments.length,
        MAX_RUN_TICKS,
        level.recordedLineups === true
      );
      if (!segments) return c.json(fail('Malformed run'), 400);
      const run = verifySegmentedRun(level, segments, {
        ...(loadout ? { loadout } : {}),
      });
      const last = segments[segments.length - 1];
      ghostRuns = last?.ghostRuns ?? [];
      winningInputs = last?.winningInputs ?? [];
      verified = run;
      verifiedAttempts = run.attempts;
    } else {
      ghostRuns = parseGhostRuns(
        body.ghostRuns,
        level.maxClones,
        MAX_RUN_TICKS,
        level.recordedLineups === true
      );
      winningInputs = parseInputs(body.winningInputs, MAX_RUN_TICKS);
      if (!ghostRuns || !winningInputs) {
        return c.json(fail('Malformed run'), 400);
      }
      verified = verifyRun(level, ghostRuns, winningInputs, {
        ...(loadout ? { loadout } : {}),
      });
      verifiedAttempts = ghostRuns.length + 1;
    }
    if (!verified.escaped) {
      return c.json(fail('That run could not be verified on replay.'), 400);
    }

    const attempts = verifiedAttempts;
    const timeMs = ticksToMs(verified.ticks);
    const stars = calculateStars(level, attempts, timeMs);
    const moves =
      typeof body.moves === 'number' && Number.isFinite(body.moves)
        ? Math.max(1, Math.min(9999, Math.round(body.moves)))
        : 1;

    const prevStars = profile.starsByLevel[level.id] ?? 0;
    const isFirstClear = prevStars === 0;
    profile.starsByLevel[level.id] = Math.max(prevStars, stars);

    const prevBestTime = profile.bestTimeMsByLevel[level.id];
    if (prevBestTime === undefined || timeMs < prevBestTime) {
      profile.bestTimeMsByLevel[level.id] = timeMs;
    }
    const prevBestAttempts = profile.bestAttemptsByLevel[level.id];
    if (prevBestAttempts === undefined || attempts < prevBestAttempts) {
      profile.bestAttemptsByLevel[level.id] = attempts;
    }

    // UTC daily streak
    const todayUtc = utcDateString();
    if (profile.lastPlayedDate && profile.lastPlayedDate !== todayUtc) {
      profile.streak =
        profile.lastPlayedDate === previousUtcDate(todayUtc)
          ? profile.streak + 1
          : 1;
    } else if (!profile.lastPlayedDate) {
      profile.streak = Math.max(1, profile.streak);
    }
    profile.lastPlayedDate = todayUtc;
    profile.totalClears += 1;
    if (level.id === TUTORIAL_LEVEL_ID) profile.tutorialDone = true;

    const inkEarned = isFirstClear ? 50 : 20;
    const fragmentEarned = isFirstClear ? 1 : 0;
    profile.spiritInk += inkEarned;
    profile.mapFragments += fragmentEarned;

    const { newlyUnlockedRelic, newlyUnlockedSkin } = grantCollectionReward(
      profile,
      level
    );

    // Secrets come from the server's replay, never from the client.
    const { goldFragmentEarned, inkCachesEarned } = awardRunSecrets(
      profile,
      level,
      verified
    );

    let newlyUnlockedUpgrade = null;
    if (level.rewardUpgradeId) {
      const upgrades = (profile.unlockedUpgrades ??= []);
      if (!upgrades.includes(level.rewardUpgradeId)) {
        upgrades.push(level.rewardUpgradeId);
        newlyUnlockedUpgrade = level.rewardUpgradeId;
      }
    }

    if (loadout?.spoil && profile.satchelSpoils?.[loadout.spoil]) {
      profile.satchelSpoils[loadout.spoil] = Math.max(
        0,
        (profile.satchelSpoils[loadout.spoil] ?? 1) - 1
      );
    }
    if (loadout?.bossRelic && profile.bossRelicUses?.[loadout.bossRelic]) {
      profile.bossRelicUses[loadout.bossRelic] = Math.max(
        0,
        (profile.bossRelicUses[loadout.bossRelic] ?? 1) - 1
      );
    }
    const assistedClear = isAssistedLoadout(loadout);

    const entry: LeaderboardEntry = {
      rank: 1,
      username: runner.name,
      levelId: level.id,
      attempts,
      timeMs,
      moves,
      stars,
      skinId:
        isSkinId(body.skinId) && profile.unlockedSkins.includes(body.skinId)
          ? body.skinId
          : profile.selectedSkin,
      ghostRuns,
      winningInputs,
      ...(segments ? { segments } : {}),
    };

    // The daily board follows the selected date, even on an archived post. On a relay day
    // a run counts only if it includes a community ghost (matched by recorded
    // inputs, not by id); on other days every clear counts.
    let daily: SubmitRunResponse['daily'] = null;
    const record = challenge
      ? await getDailyRecord(challenge.date)
      : context.postId
        ? await getDailyRecordForPost(context.postId)
        : null;
    const rankedChallenge =
      challenge ?? (record ? getDailyChallengeForDate(record.date) : null);
    if (
      record &&
      rankedChallenge &&
      rankedChallenge.levelId === level.id &&
      canRankDailyChallenge(rankedChallenge, utcDateString(), record)
    ) {
      const community = await getCommunityGhosts();
      const relayPool: CommunityGhost[] = [
        ...(record.relay ? [record.relay] : []),
        ...community.filter((cg) => cg.levelId === level.id),
      ];
      const usedRelay = ghostRuns.some((run) =>
        relayPool.some((cg) => sameInputs(cg.ghostRun.inputs, run.inputs))
      );
      // Dailies are item-free: an assisted run never makes the daily board.
      const qualifies = !assistedClear && (record.relay ? usedRelay : true);
      if (qualifies && runner.raw) {
        const result = await recordDailyResult(record, {
          username: runner.name,
          clones: ghostRuns.length,
          timeMs,
          stars,
        });
        daily = { rank: result.rank, runners: result.runners, qualified: true };
        // Edit the sticky only when the top 5 or the headline count changed.
        const topChanged = result.rank !== null && result.rank <= 5;
        const countMilestone =
          result.runners <= 10 || result.runners % 10 === 0;
        if (result.improved && (topChanged || countMilestone)) {
          await refreshScoreboardComment(record);
        }
      } else {
        daily = { rank: null, runners: 0, qualified: false };
      }
    }

    if (level.id.startsWith(CUSTOM_LEVEL_PREFIX)) {
      await incrementCustomClears(level.id);
    }

    const flair = runner.raw ? await applyRiotFlair(runner.raw, profile) : null;

    // Campaign boards rank Pure runs; an assisted clear isn't ranked there
    // (stored entries replay without a loadout).
    const [ranked] = await Promise.all([
      assistedClear ? getLeaderboard() : saveLeaderboardEntry(entry),
      saveProfile(profile),
      redis.incrBy(`stats:${todayUtc}:players`, 1),
      redis.incrBy('stats:communityClears', 1),
    ]);
    const leaderboard = level.id.startsWith(CUSTOM_LEVEL_PREFIX)
      ? [...ranked, ...(await getLeaderboard())]
      : ranked;

    return c.json<SubmitRunResponse>({
      type: 'submit-run',
      profile,
      leaderboard,
      inkEarned,
      fragmentEarned,
      newlyUnlockedRelic,
      newlyUnlockedSkin,
      goldFragmentEarned,
      inkCachesEarned,
      newlyUnlockedUpgrade,
      assistedClear,
      attempts,
      timeMs,
      stars,
      daily,
      flair,
    });
  } catch (error) {
    console.error('Submit run error:', error);
    return c.json(fail('Failed to submit run'), 400);
  }
});

/**
 * Publishes a player-made chamber as a new post. The creator's run must
 * escape when replayed from spawn, so every published chamber is solvable.
 */
api.post('/levels/publish', async (c) => {
  try {
    const runner = await getRunner();
    if (!runner.raw)
      return c.json(fail('Log in to Reddit to publish a chamber.'), 401);

    const body = await readJson(c.req);
    if (!isRecord(body)) return c.json(fail('Malformed chamber'), 400);

    const spec = parseCustomLevelSpec(body.spec);
    if (!spec) return c.json(fail('That chamber could not be read.'), 400);
    const problems = validateCustomLevelSpec(spec);
    if (problems[0]) return c.json(fail(problems[0]), 400);

    const title = sanitizeLevelTitle(body.title) || 'Untitled Chamber';
    const draft = compileCustomLevel(spec, {
      id: 'verify',
      title,
      creator: runner.name,
      parClones: 0,
      parTimeMs: 0,
    });
    const ghostRuns = parseGhostRuns(
      body.ghostRuns,
      draft.maxClones,
      MAX_RUN_TICKS
    );
    const winningInputs = parseInputs(body.winningInputs, MAX_RUN_TICKS);
    if (!ghostRuns || !winningInputs)
      return c.json(fail('Malformed solution'), 400);

    const verified = verifyRun(draft, ghostRuns, winningInputs);
    if (!verified.escaped) {
      return c.json(
        fail(
          'Your run did not reach the exit on replay. Beat the chamber again, then publish.'
        ),
        400
      );
    }

    const quotaKey = `levels:published:${runner.raw}:${utcDateString()}`;
    const publishedToday = Number((await redis.get(quotaKey)) ?? '0') || 0;
    if (publishedToday >= PUBLISH_DAILY_LIMIT) {
      return c.json(
        fail(
          `You can publish ${PUBLISH_DAILY_LIMIT} chambers a day. Come back tomorrow!`
        ),
        429
      );
    }

    const id = newCustomLevelId();
    const parTimeMs = ticksToMs(verified.ticks);
    const postData: ReplayRiotPostData = {
      kind: 'custom',
      levelId: id,
      title,
      creator: runner.name,
    };
    const post = await reddit.submitCustomPost({
      title: `Replay Riot — "${title}" by ${runner.name}`,
      postData,
    });

    await Promise.all([
      saveCustomLevel({
        id,
        title,
        creator: runner.name,
        spec,
        parClones: ghostRuns.length,
        parTimeMs,
        createdAt: Date.now(),
        postId: post.id,
        solution: { ghostRuns, winningInputs },
        rules: 'echo',
      }),
      redis.set(`post:level:${post.id}`, id),
      redis.incrBy(quotaKey, 1),
      redis.expire(quotaKey, 60 * 60 * 48),
    ]);

    try {
      await reddit.submitComment({
        id: post.id,
        text: `🛠 **${runner.name} built this chamber and beat it before publishing** — ${ghostRuns.length} clone${ghostRuns.length === 1 ? '' : 's'}, ${(parTimeMs / 1000).toFixed(2)}s.\n\nMatch their clone count and time for 3 stars. Stuck? The creator's verified run is in the chamber briefing.`,
      });
    } catch (err) {
      console.warn('Could not post the creator comment:', err);
    }

    return c.json<PublishLevelResponse>({
      type: 'publish-level',
      levelId: id,
      postId: post.id,
      postUrl: postUrlFor(post.id),
    });
  } catch (error) {
    console.error('Publish level error:', error);
    return c.json(fail('Failed to publish your chamber'), 400);
  }
});

api.post('/share-ghost', async (c) => {
  try {
    const body = await c.req.json<ShareGhostRequest>();
    const runner = await getRunner();
    const level = await resolveLevel(sanitizeText(body.levelId, 60));
    const [run] =
      parseGhostRuns(
        [body.ghostRun],
        1,
        MAX_RUN_TICKS,
        level?.recordedLineups === true
      ) ?? [];
    if (!level || !run) return c.json(fail('Malformed ghost'), 400);
    if (!isDailyLevelAvailable(level.id, utcDateString()))
      return c.json(
        fail('This daily challenge has not been released yet'),
        403
      );

    const communityGhosts = await getCommunityGhosts();
    const newEntry: CommunityGhost = {
      id: `cg-${Date.now()}`,
      username: runner.name,
      levelId: level.id,
      title: sanitizeText(body.title, 60) || 'Helpful Time-Clone',
      roleLabel: sanitizeText(body.roleLabel, 48) || run.roleLabel,
      upvotes: 1,
      ghostRun: { ...run, levelId: level.id, author: runner.name },
    };
    const updated = await saveCommunityGhosts(
      [newEntry, ...communityGhosts],
      newEntry.id
    );

    let commentPosted = false;
    if (context.postId) {
      const sec = (run.durationTicks / 60).toFixed(1);
      try {
        const cleanLabel = level.dayLabel.replace(
          /\s*[\u2022\u00b7]\s*/g,
          ' — '
        );
        await reddit.submitComment({
          id: context.postId,
          text: `👻 **${runner.name} shared a Time-Clone!**\n\n- **Chamber:** ${cleanLabel} — ${level.title}\n- **Clone Role:** ${newEntry.roleLabel}\n- **Timeline:** ${sec}s (${run.moves} moves)\n\n*Upvote it under **Ghosts & Ranks → Community Relay Ghosts**. The top useful ghost becomes the relay the next time this chamber is the daily.*`,
        });
        commentPosted = true;
      } catch (commentErr) {
        console.warn(
          'Could not post ghost comment to Reddit thread:',
          commentErr
        );
      }
    }

    return c.json<ShareGhostResponse>({
      type: 'share-ghost',
      communityGhosts: updated,
      commentPosted,
    });
  } catch (error) {
    console.error('Share ghost error:', error);
    return c.json(fail('Failed to share ghost'), 400);
  }
});

api.post('/upvote-ghost', async (c) => {
  try {
    const body = await c.req.json<UpvoteGhostRequest>();
    const runner = await getRunner();
    const communityGhosts = await getCommunityGhosts();
    const ghostId = sanitizeText(body.ghostId, 80);

    // Upvotes pick tomorrow's relay ghosts, so each Redditor gets one per ghost.
    const counted = runner.raw
      ? await recordGhostUpvote(ghostId, runner.raw)
      : false;
    if (!counted) {
      return c.json<UpvoteGhostResponse>({
        type: 'upvote-ghost',
        communityGhosts,
      });
    }

    const updated = communityGhosts.map((cg) =>
      cg.id === ghostId ? { ...cg, upvotes: cg.upvotes + 1 } : cg
    );
    const saved = await saveCommunityGhosts(updated);
    return c.json<UpvoteGhostResponse>({
      type: 'upvote-ghost',
      communityGhosts: saved,
    });
  } catch (error) {
    console.error('Upvote ghost error:', error);
    return c.json(fail('Failed to upvote ghost'), 400);
  }
});

api.post('/post-victory-comment', async (c) => {
  try {
    const body = await c.req.json<PostVictoryCommentRequest>();
    const runner = await getRunner();
    const level = await resolveLevel(sanitizeText(body.levelId, 60));
    if (!level) return c.json(fail('Unknown chamber'), 400);
    if (!isDailyLevelAvailable(level.id, utcDateString()))
      return c.json(
        fail('This daily challenge has not been released yet'),
        403
      );
    const stars = Math.max(0, Math.min(3, Math.round(Number(body.stars) || 0)));
    const starDisplay = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const timeSec = ((Number(body.timeMs) || 0) / 1000).toFixed(2);

    let posted = false;
    if (context.postId && isT3(context.postId)) {
      try {
        const cleanLabel = level.dayLabel.replace(
          /\s*[\u2022\u00b7]\s*/g,
          ' — '
        );
        await reddit.submitComment({
          id: context.postId,
          text: `⏱ **${runner.name} Escaped ${level.title}!** (${starDisplay})\n\n- **Chamber:** ${cleanLabel}\n- **Time:** ${timeSec}s\n- **Attempts:** ${Number(body.attempts) || 1} | **Moves:** ${Number(body.moves) || 1}\n\n*Think you can beat ${timeSec}s? Click Play above to challenge this timeline!*`,
        });
        posted = true;
      } catch (commentErr) {
        console.warn('Could not submit victory comment to Reddit:', commentErr);
      }
    }

    return c.json<PostVictoryCommentResponse>({
      type: 'post-victory-comment',
      posted,
    });
  } catch (error) {
    console.error('Post victory comment error:', error);
    return c.json(fail('Failed to post victory comment'), 400);
  }
});

api.post('/select-skin', async (c) => {
  try {
    const body = await c.req.json<SelectSkinRequest>();
    const runner = await getRunner();
    const profile = await getProfile(runner.name);
    if (isSkinId(body.skinId) && profile.unlockedSkins.includes(body.skinId)) {
      profile.selectedSkin = body.skinId;
      await saveProfile(profile);
    }
    return c.json<SelectSkinResponse>({ type: 'select-skin', profile });
  } catch (error) {
    console.error('Select skin error:', error);
    return c.json(fail('Failed to select skin'), 400);
  }
});

api.post('/profile/flair', async (c) => {
  try {
    const body = await readJson(c.req);
    const runner = await getRunner();
    if (!runner.raw || !isRecord(body) || typeof body.optOut !== 'boolean') {
      return c.json(fail('Could not update flair preference'), 400);
    }
    const profile = await getProfile(runner.name);
    profile.flairOptOut = body.optOut;
    if (body.optOut) {
      await removeRiotFlair(runner.raw, profile);
    } else {
      await applyRiotFlair(runner.raw, profile);
    }
    await saveProfile(profile);
    return c.json<FlairPreferenceResponse>({
      type: 'flair-preference',
      profile,
    });
  } catch (error) {
    console.error('Flair preference error:', error);
    return c.json(fail('Could not update flair preference'), 400);
  }
});

api.post('/tutorial/complete', async (c) => {
  try {
    const runner = await getRunner();
    const profile = await getProfile(runner.name);
    if (!profile.tutorialDone) {
      profile.tutorialDone = true;
      await saveProfile(profile);
    }
    return c.json<TutorialCompleteResponse>({
      type: 'tutorial-complete',
      profile,
    });
  } catch (error) {
    console.error('Tutorial complete error:', error);
    return c.json(fail('Could not save tutorial progress'), 400);
  }
});
