import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { utcDateString } from '../../shared/daily';
import { LEVELS } from '../../shared/levels';
import { ensureDailyPost } from '../core/daily';
import { postUrlFor } from '../core/store';

export const menu = new Hono();

/**
 * The daily post is created automatically by the scheduler; this is a manual
 * fallback (e.g. right after install). It never double-posts.
 */
menu.post('/post-create', async (c) => {
  try {
    const result = await ensureDailyPost(utcDateString());
    if (!result) {
      return c.json<UiResponse>(
        { showToast: 'No campaign chamber has room for a relay yet' },
        200
      );
    }
    const { record, created } = result;
    return c.json<UiResponse>(
      created
        ? { navigateTo: postUrlFor(record.postId) }
        : {
            showToast: "Today's challenge is already live",
            navigateTo: postUrlFor(record.postId),
          },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create challenge post',
      },
      400
    );
  }
});

menu.post('/custom-challenge-form', async (c) => {
  if (LEVELS.length === 0) {
    return c.json<UiResponse>(
      { showToast: 'No campaign chambers to post yet' },
      200
    );
  }
  return c.json<UiResponse>(
    {
      showForm: {
        name: 'challengeForm',
        form: {
          title: 'Post Clocktower Chamber Challenge',
          description:
            'Select a Clocktower chamber to launch a dedicated Reddit challenge thread.',
          fields: [
            {
              name: 'levelId',
              label: 'Clocktower Chamber',
              type: 'select',
              required: true,
              options: LEVELS.map((lvl) => ({
                label: `${lvl.dayLabel.replace(/\s*[\u2022\u00b7]\s*/g, ' — ')} — ${lvl.title}`,
                value: lvl.id,
              })),
            },
            {
              name: 'subtitle',
              label: 'Custom Challenge Tagline (optional)',
              type: 'string',
            },
          ],
          acceptLabel: 'Publish Challenge',
        },
      },
    },
    200
  );
});
