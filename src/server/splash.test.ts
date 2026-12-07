import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DAILY_001 } from '../shared/chambers/daily001';
import { DAILY_002 } from '../shared/chambers/daily002';
import type { PostKind, ReplayRiotPostData } from '../shared/api';
import { mergeSplashSummary, splashFromPostData } from '../shared/splash';
import { getSplashSummary } from './core/splash';
import { getDailyChallengeForDate } from '../shared/daily';
import { getLevelById } from '../shared/levels';

const date = '2026-11-17';
const postId = 't3_daily';
const legacyPostData: ReplayRiotPostData = {
  kind: 'daily',
  date,
  levelId: DAILY_002.id,
  levelTitle: DAILY_002.title,
  relayAuthor: 'u/Runner',
};

const memoryStore = (entries: Record<string, string> = {}, runners = 0) => {
  const reads: string[] = [];
  return {
    reads,
    async get(key: string) {
      reads.push(key);
      return entries[key];
    },
    async zCard(key: string) {
      reads.push(key);
      return runners;
    },
  };
};

void describe('daily feed splash', () => {
  void it('recognizes existing daily postData without fetching game data', () => {
    const summary = splashFromPostData(legacyPostData);
    assert.equal(summary?.postKind, 'daily');
    assert.equal(summary.todayDailyTitle, DAILY_002.title);
    assert.equal(summary.daily?.date, date);
    assert.equal(summary.daily?.relayAuthor, 'u/Runner');
  });

  void it('renders new daily artwork and copy entirely from postData', () => {
    const postData: ReplayRiotPostData = {
      ...legacyPostData,
      levelBg: DAILY_002.bgAssetUrl,
      levelSubtitle: DAILY_002.subtitle,
      levelDayLabel: DAILY_002.dayLabel,
      usesRelay: true,
    };
    const summary = splashFromPostData(postData);
    assert.equal(summary?.todayDailyBg, DAILY_002.bgAssetUrl);
    assert.equal(summary?.todayDailySubtitle, DAILY_002.subtitle);
    assert.equal(summary?.todayDailyDayLabel, DAILY_002.dayLabel);
    assert.ok(Buffer.byteLength(JSON.stringify(postData)) < 2048);
  });

  void it('points older posts at backdrops renamed since they were made', () => {
    const summary = splashFromPostData({
      ...legacyPostData,
      levelBg: 'assets/backgrounds/moonlit-courtyard.png',
    });
    assert.equal(
      summary?.todayDailyBg,
      'assets/backgrounds/moonlit-courtyard.jpg'
    );
  });

  void it('uses chronological numbers when a saved daily card contains an obsolete number', async () => {
    const postData: ReplayRiotPostData = {
      ...legacyPostData,
      date: '2026-12-03',
      levelDayLabel: 'Daily 82 • Echo Drills',
    };
    const initial = splashFromPostData(postData);
    assert.equal(initial?.todayDailyDayLabel, 'Daily 1 • Echo Drills');
    const refreshed = await getSplashSummary(memoryStore(), {
      postId,
      postData,
    });
    const day = getDailyChallengeForDate(postData.date);
    assert.ok(day);
    const level = getLevelById(day.levelId);
    assert.ok(level);
    assert.match(refreshed.todayDailyDayLabel ?? '', /^Daily 1/);
    assert.equal(refreshed.daily?.levelId, day.levelId);
    assert.equal(refreshed.todayDailyTitle, level.title);
    assert.equal(refreshed.daily?.relayAuthor, '');
    assert.equal(refreshed.daily?.runners, 0);
  });

  void it('keeps a daily card when a refresh falls back to a generic post', () => {
    const initial = splashFromPostData(legacyPostData);
    const fallbackKinds: PostKind[] = ['none', 'chamber'];
    for (const postKind of fallbackKinds) {
      const summary = mergeSplashSummary(initial, { postKind });
      assert.equal(summary.postKind, 'daily');
      assert.equal(summary.todayDailyTitle, DAILY_002.title);
      assert.equal(summary.daily?.relayAuthor, 'u/Runner');
    }
  });

  void it('enriches a daily card without losing its original post context', () => {
    const summary = mergeSplashSummary(splashFromPostData(legacyPostData), {
      postKind: 'daily',
      todayDailyBg: DAILY_002.bgAssetUrl,
      daily: { runners: 0 },
    });
    assert.equal(summary.daily?.date, date);
    assert.equal(summary.daily?.relayAuthor, 'u/Runner');
    assert.equal(summary.daily?.runners, 0);
    assert.equal(summary.todayDailyBg, DAILY_002.bgAssetUrl);
  });

  void it('rejects missing or malformed metadata', () => {
    for (const raw of [undefined, null, [], 'daily', {}, { kind: 'daily' }]) {
      assert.equal(splashFromPostData(raw), null);
    }
  });

  void it('recovers older posts from Redis using that post’s archived chamber', async () => {
    const store = memoryStore(
      {
        [`post:daily:${postId}`]: date,
        [`post:level:${postId}`]: DAILY_002.id,
        [`daily:${date}`]: JSON.stringify({
          date,
          levelId: DAILY_002.id,
          relay: { username: 'u/ArchivedRunner' },
        }),
        'profile:u/Viewer': JSON.stringify({ streak: 3 }),
      },
      7
    );
    const summary = await getSplashSummary(store, {
      postId,
      username: 'Viewer',
    });
    assert.equal(summary.postKind, 'daily');
    assert.equal(summary.todayDailyTitle, DAILY_002.title);
    assert.equal(summary.todayDailyBg, DAILY_002.bgAssetUrl);
    assert.equal(summary.daily?.date, date);
    assert.equal(summary.daily?.relayAuthor, 'u/ArchivedRunner');
    assert.equal(summary.daily?.runners, 7);
    assert.equal(summary.profile?.streak, 3);
    assert.ok(store.reads.every((key) => !key.includes('leaderboard')));
    assert.ok(store.reads.every((key) => !key.includes('ghost')));
    assert.ok(store.reads.every((key) => !key.includes('custom')));
  });

  void it('keeps daily identity and artwork when Redis is unavailable', async () => {
    const store = {
      async get(): Promise<string | undefined> {
        throw new Error('Unavailable');
      },
      async zCard(): Promise<number> {
        throw new Error('Unavailable');
      },
    };
    const summary = await getSplashSummary(store, {
      postId,
      postData: legacyPostData,
    });
    assert.equal(summary.postKind, 'daily');
    assert.equal(summary.todayDailyTitle, DAILY_002.title);
    assert.equal(summary.todayDailyBg, DAILY_002.bgAssetUrl);
  });

  void it('does not classify an unknown post as campaign when lookups fail', async () => {
    await assert.rejects(
      getSplashSummary(
        {
          async get(): Promise<string | undefined> {
            throw new Error('Unavailable');
          },
          async zCard() {
            return 0;
          },
        },
        { postId }
      ),
      /Could not identify the post/
    );
  });

  void it('does not advertise an active relay for a solo daily', async () => {
    const store = memoryStore({
      [`post:daily:${postId}`]: date,
      [`daily:${date}`]: JSON.stringify({
        date,
        levelId: DAILY_001.id,
        relay: null,
      }),
    });
    const summary = await getSplashSummary(store, { postId });
    assert.equal(summary.postKind, 'daily');
    assert.equal(summary.daily?.usesRelay, false);
    assert.equal(summary.daily?.runners, 0);
  });

  void it('preserves daily identity when an archived record is corrupt', async () => {
    const store = memoryStore({
      [`post:daily:${postId}`]: date,
      [`post:level:${postId}`]: DAILY_002.id,
      [`daily:${date}`]: '{invalid',
    });
    const summary = await getSplashSummary(store, { postId });
    assert.equal(summary.postKind, 'daily');
    assert.equal(summary.todayDailyBg, DAILY_002.bgAssetUrl);
  });

  void it('retains campaign and custom post behavior', async () => {
    const campaign = await getSplashSummary(
      memoryStore({
        [`post:level:${postId}`]: 'campaign-stage',
      }),
      { postId }
    );
    assert.equal(campaign.postKind, 'chamber');
    const custom = splashFromPostData({
      kind: 'custom',
      levelId: 'custom-one',
      title: 'My Chamber',
      creator: 'u/Builder',
    });
    assert.equal(custom?.postKind, 'custom');
    assert.equal(custom.customLevel?.title, 'My Chamber');
    assert.equal(
      mergeSplashSummary(custom, { postKind: 'none' }).postKind,
      'custom'
    );
    const customSummary = await getSplashSummary(
      memoryStore({
        [`post:level:${postId}`]: 'custom-one',
        'custom:custom-one:clears': '5',
      }),
      {
        postId,
        postData: {
          kind: 'custom',
          levelId: 'custom-one',
          title: 'My Chamber',
          creator: 'u/Builder',
        },
      }
    );
    assert.equal(customSummary.customLevel?.clears, 5);
  });
});
