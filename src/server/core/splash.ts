import { isRecord } from '../../shared/guards';
import { getLevelById } from '../../shared/levels';
import { formatDailyDayLabel, utcDateString } from '../../shared/dates';
import { dailyUsesRelay, getDailyLevelIdForDate } from '../../shared/daily';
import { splashFromPostData, type SplashSummary } from '../../shared/splash';

type SplashStore = {
  get: (key: string) => Promise<string | undefined>;
  zCard: (key: string) => Promise<number>;
};

const readObject = (
  raw: string | undefined
): Record<string, unknown> | null => {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
};

/** Read only small feed records. Game initialization can replay hundreds of runs. */
export const getSplashSummary = async (
  store: SplashStore,
  post: { postId?: string; postData?: unknown; username?: string }
): Promise<SplashSummary> => {
  const get = (key: string) => store.get(key).catch(() => undefined);
  let bindingFailed = false;
  const getBinding = (key: string) =>
    store.get(key).catch(() => {
      bindingFailed = true;
      return undefined;
    });
  const initial = splashFromPostData(post.postData);
  const [boundLevelId, storedDate, players, profile] = await Promise.all([
    post.postId ? getBinding(`post:level:${post.postId}`) : undefined,
    post.postId ? getBinding(`post:daily:${post.postId}`) : undefined,
    get(`stats:${utcDateString()}:players`),
    post.username ? get(`profile:u/${post.username}`) : undefined,
  ]);
  if (bindingFailed && !initial) {
    throw new Error('Could not identify the post for its feed card');
  }
  const summary: SplashSummary = initial ?? {
    postKind: boundLevelId ? 'chamber' : 'none',
  };
  const playerCount = Number(players);
  if (players && Number.isFinite(playerCount))
    summary.playersToday = playerCount;
  const storedProfile = readObject(profile);
  if (typeof storedProfile?.streak === 'number') {
    summary.profile = { streak: storedProfile.streak };
  }

  const date = summary.daily?.date ?? storedDate;
  if (date) {
    const record = readObject(await get(`daily:${date}`));
    const savedLevelId =
      summary.daily?.levelId ??
      (typeof record?.levelId === 'string' ? record.levelId : boundLevelId);
    const scheduledId =
      date <= utcDateString() ? getDailyLevelIdForDate(date) : null;
    const levelId = scheduledId ?? savedLevelId;
    const level = levelId ? getLevelById(levelId) : null;
    const matchingBoard = !scheduledId || record?.levelId === scheduledId;
    const matchingMetadata =
      !scheduledId || summary.daily?.levelId === scheduledId;
    const relay =
      matchingBoard && isRecord(record?.relay) ? record.relay : null;
    const relayAuthor =
      (matchingMetadata ? summary.daily?.relayAuthor : undefined) ??
      (typeof relay?.username === 'string' ? relay.username : '');
    const runners = matchingBoard
      ? await store.zCard(`daily:${date}:board`).catch(() => undefined)
      : 0;
    summary.postKind = 'daily';
    summary.daily = {
      ...summary.daily,
      date,
      ...(levelId ? { levelId } : {}),
      ...(level ? { levelTitle: level.title } : {}),
      relayAuthor,
      ...(runners !== undefined ? { runners } : {}),
      ...(record && matchingBoard
        ? { usesRelay: relay !== null }
        : level
          ? { usesRelay: dailyUsesRelay(level) }
          : {}),
    };
    if (level) {
      summary.todayDailyTitle = level.title;
      summary.todayDailySubtitle = level.subtitle;
      summary.todayDailyDayLabel = formatDailyDayLabel(date, level.dayLabel);
      summary.todayDailyBg = level.bgAssetUrl;
    }
  } else if (!initial && boundLevelId?.startsWith('custom-')) {
    // Legacy player-made posts did not always include postData.
    const custom = readObject(await get(`custom:${boundLevelId}`));
    if (
      typeof custom?.title === 'string' &&
      typeof custom.creator === 'string'
    ) {
      summary.postKind = 'custom';
      summary.customLevel = { title: custom.title, creator: custom.creator };
    }
  }
  if (summary.customLevel && boundLevelId) {
    const clears = Number(await get(`custom:${boundLevelId}:clears`));
    if (Number.isFinite(clears)) summary.customLevel.clears = clears;
  }
  return summary;
};
