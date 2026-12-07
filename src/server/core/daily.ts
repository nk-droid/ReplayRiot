import { reddit, redis } from '@devvit/web/server';
import { isT1, isT3 } from '@devvit/web/shared';
import type {
  CommunityGhost,
  DailyBoardEntry,
  DailyInfo,
  DailySelectionResponse,
  ReplayRiotPostData,
} from '../../shared/api';
import {
  dailyBoardScore,
  dailyPostTitle,
  formatDailyDayLabel,
  getDailyLevelIdForDate,
  dailyUsesRelay,
  getDailyChallengeForDate,
  canRankDailyChallenge,
  pickRelayGhost,
  renderDailyResultsComment,
  renderDailyScoreboard,
} from '../../shared/daily';
import { getLevelById } from '../../shared/levels';
import { getCommunityGhosts, postUrlFor } from './store';

export type DailyRecord = {
  date: string;
  postId: string;
  levelId: string;
  /** Snapshot taken at the day rollover: yesterday's most-upvoted useful ghost. */
  relay: CommunityGhost | null;
  scoreboardCommentId: string | null;
  finalized: boolean;
};

const recordKey = (date: string): string => `daily:${date}`;
const boardKey = (date: string): string => `daily:${date}:board`;
const runsKey = (date: string): string => `daily:${date}:runs`;
const lockKey = (date: string): string => `daily:${date}:lock`;
const postDateKey = (postId: string): string => `post:daily:${postId}`;

const BOARD_SIZE = 5;

export const getDailyRecord = async (
  date: string
): Promise<DailyRecord | null> => {
  try {
    const raw = await redis.get(recordKey(date));
    if (!raw) return null;
    const parsed: DailyRecord = JSON.parse(raw);
    return parsed;
  } catch (err) {
    console.error(`Failed to read daily record ${date}:`, err);
    return null;
  }
};

export const getDailyRecordForPost = async (
  postId: string
): Promise<DailyRecord | null> => {
  const date = await redis.get(postDateKey(postId));
  const record = date ? await getDailyRecord(date) : null;
  return record?.postId === postId ? record : null;
};

const saveDailyRecord = async (record: DailyRecord): Promise<void> => {
  await redis.set(recordKey(record.date), JSON.stringify(record));
};

export const getDailyBoard = async (
  date: string,
  limit: number = BOARD_SIZE
): Promise<{ entries: DailyBoardEntry[]; runners: number }> => {
  const [top, runners] = await Promise.all([
    redis.zRange(boardKey(date), 0, limit - 1, { by: 'rank' }),
    redis.zCard(boardKey(date)),
  ]);
  if (top.length === 0) return { entries: [], runners };
  const details = await redis.hMGet(
    runsKey(date),
    top.map((t) => t.member)
  );
  const entries: DailyBoardEntry[] = [];
  details.forEach((raw) => {
    if (!raw) return;
    try {
      const entry: DailyBoardEntry = JSON.parse(raw);
      entries.push(entry);
    } catch {
      // Skip a corrupt row rather than failing the whole board.
    }
  });
  return { entries, runners };
};

export const toDailyInfo = async (record: DailyRecord): Promise<DailyInfo> => {
  const { entries, runners } = await getDailyBoard(record.date);
  return {
    date: record.date,
    levelId: record.levelId,
    relay: record.relay,
    board: entries,
    runners,
    finalized: record.finalized,
  };
};

/** Reading a day never creates posts or changes historical score records. */
export const getDailySelection = async (
  date: string,
  today: string
): Promise<DailySelectionResponse | null> => {
  const challenge = getDailyChallengeForDate(date);
  if (!challenge || date > today) return null;
  const record = await getDailyRecord(date);
  // An old rotation's board belongs to its original chamber, not this edition.
  const matching =
    record?.date === date && record.levelId === challenge.levelId
      ? record
      : null;
  return {
    type: 'daily-selection',
    challenge,
    daily: matching ? await toDailyInfo(matching) : null,
    ranked: canRankDailyChallenge(challenge, today, matching),
  };
};

/** Shown for days whose chamber has since been retired from the campaign. */
const RETIRED_CHAMBER = { title: 'Retired chamber', dayLabel: 'Campaign' };

const renderFor = async (
  record: DailyRecord,
  final: boolean,
  nextPostUrl?: string
): Promise<string> => {
  const { entries, runners } = await getDailyBoard(
    record.date,
    final ? 10 : BOARD_SIZE
  );
  return renderDailyScoreboard({
    date: record.date,
    level: getLevelById(record.levelId) ?? RETIRED_CHAMBER,
    relay: record.relay,
    entries,
    runners,
    final,
    ...(nextPostUrl ? { nextPostUrl } : {}),
  });
};

/**
 * Creates the day's Relay Chain post exactly once, no matter how many callers
 * race (cron, mod menu, install trigger). Returns null while no campaign
 * chamber has room for a relay clone, so nothing is posted.
 */
export const ensureDailyPost = async (
  date: string
): Promise<{ record: DailyRecord; created: boolean } | null> => {
  const existing = await getDailyRecord(date);
  if (existing) return { record: existing, created: false };

  const levelId = getDailyLevelIdForDate(date);
  const level = levelId ? getLevelById(levelId) : null;
  if (!level) return null;

  const claim = await redis.incrBy(lockKey(date), 1);
  await redis.expire(lockKey(date), 300);
  if (claim > 1) {
    const raced = await getDailyRecord(date);
    if (raced) return { record: raced, created: false };
    throw new Error(`Daily post for ${date} is already being created`);
  }

  try {
    const relay = dailyUsesRelay(level)
      ? pickRelayGhost(level, await getCommunityGhosts())
      : null;
    const relayAuthor = relay?.username ?? '';
    const postData: ReplayRiotPostData = {
      kind: 'daily',
      date,
      levelId: level.id,
      levelTitle: level.title,
      relayAuthor,
      levelSubtitle: level.subtitle,
      levelDayLabel: formatDailyDayLabel(date, level.dayLabel),
      levelBg: level.bgAssetUrl,
      usesRelay: relay !== null,
    };
    const post = await reddit.submitCustomPost({
      title: dailyPostTitle(date, level.title, relayAuthor),
      postData,
    });

    const record: DailyRecord = {
      date,
      postId: post.id,
      levelId: level.id,
      relay,
      scoreboardCommentId: null,
      finalized: false,
    };
    await Promise.all([
      saveDailyRecord(record),
      redis.set(postDateKey(post.id), date),
      redis.set(`post:level:${post.id}`, level.id),
    ]);

    try {
      const comment = await reddit.submitComment({
        id: post.id,
        text: await renderFor(record, false),
      });
      record.scoreboardCommentId = comment.id;
      await saveDailyRecord(record);
      try {
        await comment.distinguish(true);
      } catch (err) {
        console.warn(
          'Scoreboard comment posted but could not be stickied:',
          err
        );
      }
    } catch (err) {
      console.warn('Could not post the live scoreboard comment:', err);
    }

    return { record, created: true };
  } catch (err) {
    await redis.del(lockKey(date));
    throw err;
  }
};

/** Keeps the runner's best (fewest clones, then fastest) and reports standing. */
export const recordDailyResult = async (
  record: DailyRecord,
  entry: DailyBoardEntry
): Promise<{ rank: number | null; runners: number; improved: boolean }> => {
  const score = dailyBoardScore(entry.clones, entry.timeMs);
  const previous = await redis.zScore(boardKey(record.date), entry.username);
  const improved = previous === undefined || score < previous;
  if (improved) {
    await Promise.all([
      redis.zAdd(boardKey(record.date), { member: entry.username, score }),
      redis.hSet(runsKey(record.date), {
        [entry.username]: JSON.stringify(entry),
      }),
    ]);
  }
  const [rank, runners] = await Promise.all([
    redis.zRank(boardKey(record.date), entry.username),
    redis.zCard(boardKey(record.date)),
  ]);
  return { rank: rank === undefined ? null : rank + 1, runners, improved };
};

/** Rewrites the stickied scoreboard comment so the thread is the live board. */
export const refreshScoreboardComment = async (
  record: DailyRecord
): Promise<void> => {
  const commentId = record.scoreboardCommentId;
  if (!commentId || !isT1(commentId)) return;
  try {
    const comment = await reddit.getCommentById(commentId);
    await comment.edit({ text: await renderFor(record, false) });
  } catch (err) {
    console.warn('Could not refresh the scoreboard comment:', err);
  }
};

/**
 * At rollover: freezes yesterday's sticky into "Final results" and posts a
 * results comment naming the fastest runner, linking today's chamber.
 */
export const finalizeDaily = async (
  date: string,
  nextPostId: string | null
): Promise<void> => {
  const record = await getDailyRecord(date);
  if (!record || record.finalized) return;
  const nextPostUrl = nextPostId ? postUrlFor(nextPostId) : undefined;
  const text = await renderFor(record, true, nextPostUrl);

  const commentId = record.scoreboardCommentId;
  if (commentId && isT1(commentId)) {
    try {
      const sticky = await reddit.getCommentById(commentId);
      await sticky.edit({ text });
    } catch (err) {
      console.warn('Could not freeze the scoreboard comment:', err);
    }
  }
  if (isT3(record.postId)) {
    try {
      const { entries, runners } = await getDailyBoard(record.date, 1);
      await reddit.submitComment({
        id: record.postId,
        text: renderDailyResultsComment({
          date: record.date,
          entries,
          runners,
          relay: Boolean(record.relay),
          ...(nextPostUrl ? { nextPostUrl } : {}),
        }),
      });
    } catch (err) {
      console.warn('Could not post the final results comment:', err);
    }
  }
  await saveDailyRecord({ ...record, finalized: true });
};
