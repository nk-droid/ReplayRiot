import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';

type ChallengeFormValues = {
  levelId?: string | string[];
  subtitle?: string;
};

export const forms = new Hono();

forms.post('/create-challenge', async (c) => {
  try {
    const { levelId, subtitle } = await c.req.json<ChallengeFormValues>();
    const rawLevelId = Array.isArray(levelId) ? levelId[0] : levelId;
    const selectedLevelId =
      typeof rawLevelId === 'string' ? rawLevelId.trim() : '';
    if (!selectedLevelId) {
      return c.json<UiResponse>({ showToast: 'Pick a chamber first' }, 400);
    }
    const tagline = typeof subtitle === 'string' ? subtitle.trim() : '';

    const post = await createPost(selectedLevelId, tagline);

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error('Error creating custom challenge post:', error);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create custom challenge post',
      },
      400
    );
  }
});
