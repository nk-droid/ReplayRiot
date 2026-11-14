import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { utcDateString } from '../../shared/daily';
import { ensureDailyPost } from '../core/daily';

export const triggers = new Hono();

/** Opens today's Relay Chain post right away; the cron takes over from tomorrow. */
triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const result = await ensureDailyPost(utcDateString());

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: result
          ? `Daily post ${result.record.postId} live in ${context.subredditName} (trigger: ${input.type})`
          : `No daily post yet: no campaign chamber has room for a relay (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create post',
      },
      400
    );
  }
});
