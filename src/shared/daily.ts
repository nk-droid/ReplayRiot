import type { CommunityGhost, DailyBoardEntry, DailyChallenge } from './api';
import {
  dailyDayIndex,
  dailyNumberForDate,
  formatDailyDate,
  formatDailyDayLabel,
  DAILY_START_DATE,
  utcDateString,
} from './dates';
import { DAILY_LEVELS, LEVELS, type LevelDef } from './levels';
import { solveCampaignLevel } from './presets';
import { ghostDoesUsefulWork, ticksToMs } from './simulation';
import { TUTORIAL_LEVEL_ID } from './tutorial';

export {
  DAILY_START_DATE,
  dailyDayIndex,
  dailyNumberForDate,
  formatDailyDate,
  formatDailyDayLabel,
  previousUtcDate,
  utcDateString,
} from './dates';

const dailyEdition = (date: string): string => {
  const number = dailyNumberForDate(date);
  return `Replay Riot Daily${number === null ? '' : ` ${number}`}`;
};

/** Date and displayed edition always advance together, including after day 90. */
export const dailyPostTitle = (
  date: string,
  levelTitle: string,
  relayAuthor = ''
): string =>
  `${dailyEdition(date)} — ${formatDailyDate(date)}: ${levelTitle}${relayAuthor ? ` (${relayAuthor})` : ''}`;

/** Past chambers stay available for practice; tomorrow's is never listed. */
export const getReleasedDailyLevels = (date: string): LevelDef[] => {
  const day = dailyDayIndex(date);
  return day === null ? [] : DAILY_LEVELS.slice(0, day + 1);
};

/** Campaign and user chambers are independent of the daily release calendar. */
export const isDailyLevelAvailable = (
  levelId: string,
  date: string
): boolean => {
  const index = DAILY_LEVELS.findIndex((level) => level.id === levelId);
  if (index === -1) return true;
  const day = dailyDayIndex(date);
  return day !== null && index <= day;
};

export const RELAY_BOT_NAME = '[BOT] Relay Keeper';

/**
 * Whether a day's clone slot 1 is a community relay ghost. The planned daily
 * set opts in per challenge (`relay`); the old campaign rotation (used only
 * while no daily is built) always relays.
 */
export const dailyUsesRelay = (level: LevelDef): boolean =>
  DAILY_LEVELS.length === 0 || Boolean(level.relay);

/**
 * The daily rotation: the planned daily challenges once any are built.
 * Until then, campaign chambers with room for a relay clone (the community
 * relay ghost fills one slot and the player records the rest).
 */
export const getDailyEligibleLevels = (): LevelDef[] =>
  DAILY_LEVELS.length > 0
    ? DAILY_LEVELS
    : LEVELS.filter(
        (lvl) =>
          lvl.id !== TUTORIAL_LEVEL_ID &&
          lvl.maxClones >= 2 &&
          // Multi-phase boss chambers (stage 150) never take a relay ghost.
          !lvl.segments
      );

/** The chamber a date lands on in a rotation, or null if there's none. */
export const pickDailyLevelId = (
  date: string,
  eligible: readonly LevelDef[]
): string | null => {
  if (eligible.length === 0) return null;
  const dayNumber = dailyDayIndex(date);
  if (dayNumber === null) return null;
  const idx = dayNumber % eligible.length;
  return eligible[idx]?.id ?? null;
};

/** Today's relay chamber, or null while no chamber has room for a relay. */
export const getDailyLevelIdForDate = (date: string): string | null =>
  pickDailyLevelId(date, getDailyEligibleLevels());

/** A daily's identity travels as a date and level, never a pointer to today. */
export const getDailyChallengeForDate = (
  date: string
): DailyChallenge | null => {
  const levelId = getDailyLevelIdForDate(date);
  const dayNumber = dailyNumberForDate(date);
  return levelId && dayNumber !== null ? { date, dayNumber, levelId } : null;
};

export const getReleasedDailyChallenges = (today: string): DailyChallenge[] => {
  const last = dailyDayIndex(today);
  if (last === null) return [];
  const start = Date.parse(`${DAILY_START_DATE}T00:00:00Z`);
  const challenges: DailyChallenge[] = [];
  for (let index = 0; index <= last; index += 1) {
    const challenge = getDailyChallengeForDate(
      utcDateString(start + index * 86400000)
    );
    if (challenge) challenges.push(challenge);
  }
  return challenges;
};

export const sameDailyChallenge = (
  a: DailyChallenge | null,
  b: DailyChallenge | null
): boolean =>
  a !== null && b !== null && a.date === b.date && a.levelId === b.levelId;

/** Practice and finalized boards can never become today's ranked submission. */
export const canRankDailyChallenge = (
  challenge: DailyChallenge,
  today: string,
  record: { date: string; levelId: string; finalized: boolean } | null
): boolean =>
  challenge.date === today &&
  record !== null &&
  !record.finalized &&
  record.date === challenge.date &&
  record.levelId === challenge.levelId &&
  getDailyLevelIdForDate(challenge.date) === challenge.levelId;

export const isBotName = (username: string): boolean =>
  username.startsWith('[BOT]');

/** The campaign solver's first clone: always valid, used when the community has no relay yet. */
export const buildBotRelayGhost = (level: LevelDef): CommunityGhost | null => {
  const solution = solveCampaignLevel(level);
  const run = solution.ghostRuns[0];
  if (!run) return null;
  return {
    id: `relay-bot-${level.id}`,
    username: RELAY_BOT_NAME,
    levelId: level.id,
    title: `${level.title} Relay`,
    roleLabel: run.roleLabel,
    upvotes: 0,
    ghostRun: { ...run, id: `relay-bot-${level.id}`, author: RELAY_BOT_NAME },
  };
};

/**
 * Picks the relay ghost for a daily chamber: the most-upvoted community ghost
 * recorded on that chamber (Redditors before seeded bots) that actually does a
 * job when replayed alone. Ghost inputs only make sense on the chamber they
 * were recorded on, so candidates are always filtered by level.
 */
export const pickRelayGhost = (
  level: LevelDef,
  communityGhosts: readonly CommunityGhost[]
): CommunityGhost | null => {
  const candidates = communityGhosts
    .filter((cg) => cg.levelId === level.id)
    .sort((a, b) => {
      const botDiff =
        Number(isBotName(a.username)) - Number(isBotName(b.username));
      if (botDiff !== 0) return botDiff;
      return b.upvotes - a.upvotes;
    });
  for (const cg of candidates) {
    if (ghostDoesUsefulWork(level, cg.ghostRun)) return cg;
  }
  return buildBotRelayGhost(level);
};

/** Fewer clones first, then faster. Lower is better. */
export const dailyBoardScore = (clones: number, timeMs: number): number =>
  clones * 10_000_000 + Math.min(Math.max(0, Math.round(timeMs)), 9_999_999);

const pluralClones = (n: number): string => `${n} clone${n === 1 ? '' : 's'}`;

const formatSeconds = (ms: number): string => `${(ms / 1000).toFixed(2)}s`;

export const escapeMarkdown = (text: string): string =>
  text.replace(/([\\`*_[\]()#|<>~^])/g, '\\$1');

/** Real Reddit mentions stay raw so they link; anything else is escaped. */
export const formatRunnerName = (name: string): string =>
  /^u\/[A-Za-z0-9_-]+$/.test(name) ? name : escapeMarkdown(name);

export const describeFastest = (entry: DailyBoardEntry): string =>
  `Fastest: ${formatRunnerName(entry.username)} in ${pluralClones(entry.clones)} (${formatSeconds(entry.timeMs)})`;

export type ScoreboardInput = {
  date: string;
  /** Title and label of the day's chamber (it may have been retired since). */
  level: Pick<LevelDef, 'title' | 'dayLabel'>;
  relay: CommunityGhost | null;
  entries: readonly DailyBoardEntry[];
  runners: number;
  final: boolean;
  nextPostUrl?: string;
};

const MEDALS = ['🥇', '🥈', '🥉'];

export const renderDailyScoreboard = (input: ScoreboardInput): string => {
  const { date, level, relay, entries, runners, final } = input;
  const lines: string[] = [];
  lines.push(
    final
      ? `## 🏁 Final results — ${dailyEdition(date)}, ${formatDailyDate(date)}`
      : `## ⏱ Live scoreboard — ${dailyEdition(date)}, ${formatDailyDate(date)}`
  );
  lines.push('');
  lines.push(
    `**Chamber:** ${escapeMarkdown(formatDailyDayLabel(date, level.dayLabel).replace(/\s*[\u2022\u00b7]\s*/g, ' — '))} — ${escapeMarkdown(level.title)}`
  );
  if (relay) {
    lines.push(
      `**Relay ghost:** ${formatRunnerName(relay.username)}'s "${escapeMarkdown(relay.title)}" (${escapeMarkdown(relay.roleLabel)})`
    );
  }
  lines.push('');

  const top = entries[0];
  if (!top) {
    lines.push('*No escapes yet. Be the first runner on the board!*');
  } else {
    lines.push(`**${describeFastest(top)}**`);
    lines.push('');
    lines.push('| # | Runner | Clones | Time |');
    lines.push('|:-:|:--|:-:|--:|');
    entries.forEach((entry, idx) => {
      const rank = MEDALS[idx] ?? `${idx + 1}`;
      lines.push(
        `| ${rank} | ${formatRunnerName(entry.username)} | ${entry.clones} | ${formatSeconds(entry.timeMs)} |`
      );
    });
  }
  lines.push('');
  lines.push(
    `**${runners} runner${runners === 1 ? '' : 's'}** escaped${relay ? ' with the relay ghost' : ''}${final ? '' : ' so far'}.`
  );
  lines.push('');
  if (final && input.nextPostUrl) {
    lines.push(`Today's chamber is live: ${input.nextPostUrl}`);
  } else if (!final) {
    lines.push(
      '*Updated automatically. Fewest clones wins, then fastest time. Tap Play above to get on the board.*'
    );
  }
  return lines.join('\n');
};

/** The short end-of-day results comment ("Fastest: u/x in 2 clones"). */
export const renderDailyResultsComment = (input: {
  date: string;
  entries: readonly DailyBoardEntry[];
  runners: number;
  /** Whether the day ran with a community relay ghost in slot 1. */
  relay?: boolean;
  nextPostUrl?: string;
}): string => {
  const top = input.entries[0];
  const head = top
    ? `🏁 **${dailyEdition(input.date)} results, ${formatDailyDate(input.date)}.** ${describeFastest(top)}. ${input.runners} runner${input.runners === 1 ? '' : 's'} escaped${input.relay ? ' with a relay ghost' : ''}.`
    : `🏁 **${dailyEdition(input.date)}, ${formatDailyDate(input.date)} is closed.** Nobody escaped this one, but the chamber stays open for practice.`;
  return input.nextPostUrl
    ? `${head}\n\nToday's chamber is live: ${input.nextPostUrl}`
    : head;
};

export const relayTimeLabel = (relay: CommunityGhost): string =>
  formatSeconds(ticksToMs(relay.ghostRun.inputs.length));
