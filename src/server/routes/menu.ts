import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { LEVELS } from '../../shared/levels';
import { createPost } from '../core/post';
import { postUrlFor } from '../core/store';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();
    return c.json<UiResponse>({ navigateTo: postUrlFor(post.id) }, 200);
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
                label: `${lvl.dayLabel} — ${lvl.title}`,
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
