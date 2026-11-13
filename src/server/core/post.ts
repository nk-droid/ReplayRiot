import { reddit, redis } from '@devvit/web/server';
import { getLevelById } from '../../shared/levels';

export const createPost = async (levelId?: string) => {
  const level = getLevelById(levelId ?? 'clocktower-day1');
  const post = await reddit.submitCustomPost({
    title: `Replay Riot • ${level.dayLabel}: ${level.title}`,
  });

  try {
    await redis.set(`post:level:${post.id}`, level.id);
  } catch (err) {
    console.error('Failed to store post level binding in redis:', err);
  }

  return post;
};
