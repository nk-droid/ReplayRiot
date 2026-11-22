import { reddit, redis } from '@devvit/web/server';
import { getLevelById } from '../../shared/levels';

export const createPost = async (levelId: string, customSubtitle?: string) => {
  const level = getLevelById(levelId);
  if (!level) throw new Error(`Unknown chamber: ${levelId}`);
  const trimmedTag = customSubtitle ? customSubtitle.trim() : '';
  const cleanDayLabel = level.dayLabel.replace(/\s*[\u2022\u00b7]\s*/g, ' — ');
  const title = trimmedTag
    ? `Replay Riot — ${cleanDayLabel}: ${level.title} — ${trimmedTag}`
    : `Replay Riot — ${cleanDayLabel}: ${level.title}`;

  const post = await reddit.submitCustomPost({
    title,
  });

  try {
    await redis.set(`post:level:${post.id}`, level.id);
  } catch (err) {
    console.error('Failed to store post level binding in redis:', err);
  }

  return post;
};
