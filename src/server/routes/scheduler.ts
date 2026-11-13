import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { previousUtcDate, utcDateString } from '../../shared/daily';
import { ensureDailyPost, finalizeDaily } from '../core/daily';

export const scheduler = new Hono();

/**
 * Cron (devvit.json → scheduler.tasks.daily-challenge): opens today's Relay
 * Chain post, then freezes yesterday's board and posts its results comment.
 */
scheduler.post('/daily-challenge', async (c) => {
  const today = utcDateString();
  let todayPostId: string | null = null;
  try {
    const { record, created } = await ensureDailyPost(today);
    todayPostId = record.postId;
    console.log(
      `Daily challenge ${today}: ${created ? 'created' : 'already live'} (${record.postId})`
    );
  } catch (err) {
    console.error(`Failed to create the daily challenge for ${today}:`, err);
  }
  try {
    await finalizeDaily(previousUtcDate(today), todayPostId);
  } catch (err) {
    console.error('Failed to finalize yesterday’s daily challenge:', err);
  }
  return c.json<TaskResponse>({}, 200);
});
