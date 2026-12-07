/// <reference types="node" />
import assert from 'node:assert/strict';
import { it } from 'node:test';
import type {
  DailyChallenge,
  DailySelectionResponse,
  InitResponse,
} from '../../shared/api';
import { getDailyChallengeForDate } from '../../shared/daily';
import { createInitialSimulation } from '../../shared/simulation';
import { GameController } from './GameController';

const challenge = (date: string): DailyChallenge => {
  const day = getDailyChallengeForDate(date);
  assert.ok(day);
  return day;
};
const first = challenge('2026-12-03');
const today = challenge('2026-12-07');
const json = (body: unknown) => new Response(JSON.stringify(body));
const selection = (day: DailyChallenge): DailySelectionResponse => ({
  type: 'daily-selection',
  challenge: day,
  ranked: day.date === today.date,
  daily: {
    date: day.date,
    levelId: day.levelId,
    relay: null,
    board: [],
    runners: 0,
  },
});
const init = (
  controller: GameController,
  day: DailyChallenge
): InitResponse => ({
  type: 'init',
  dailyDate: today.date,
  postDailyChallenge: day,
  postId: 't3_daily',
  username: 'u/tester',
  dailyLevelId: day.levelId,
  playersToday: 0,
  communityGoalProgress: 0,
  profile: { ...controller.profile, tutorialDone: true },
  leaderboard: [],
  communityGhosts: [],
  postKind: 'daily',
  daily: selection(day).daily,
  customLevel: null,
});
const ready = () => {
  const controller = new GameController();
  controller.dailyDate = today.date;
  controller.profile.tutorialDone = true;
  controller.mode = 'play';
  return controller;
};
const deferredResponse = () => {
  let resolve: (response: Response) => void = () => {};
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const flush = () => new Promise<void>((done) => setTimeout(done, 0));

void it('opens an archived post on its day instead of today', async (t) => {
  const controller = ready();
  controller.seedDailyPost({ kind: 'daily', date: first.date });
  t.mock.method(globalThis, 'fetch', async () => json(init(controller, first)));
  await controller.fetchInitData();
  assert.deepEqual(controller.dailyFocusChallenge(), first);
  assert.equal(controller.currentLevel.id, first.levelId);
  assert.equal(controller.isDailyPractice(), true);
});

void it('keeps a manually selected Day 1 when initialization arrives late', async (t) => {
  const controller = ready();
  const pending = deferredResponse();
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url === '/api/init' ? pending.promise : json(selection(first))
  );
  const loading = controller.fetchInitData();
  controller.selectDailyChallenge(first);
  pending.resolve(json(init(controller, today)));
  await loading;
  await flush();
  assert.equal(controller.currentLevel.id, first.levelId);
  assert.deepEqual(controller.selectedDailyChallenge, first);
  assert.equal(controller.daily?.date, first.date);
  assert.equal(controller.isDailyPractice(), true);
});

void it('ignores an older daily response after a different day is selected', async (t) => {
  const controller = ready();
  const old = deferredResponse();
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.includes(today.date) ? old.promise : json(selection(first))
  );
  controller.selectDailyChallenge(today);
  controller.selectDailyChallenge(first);
  await flush();
  old.resolve(json(selection(today)));
  await flush();
  assert.equal(controller.currentLevel.id, first.levelId);
  assert.deepEqual(controller.selectedDailyChallenge, first);
  assert.equal(controller.daily?.date, first.date);
  assert.equal(controller.dailyRanked, false);
});

void it('resumes the same day without resetting and refuses a forged or future selection', async (t) => {
  const controller = ready();
  t.mock.method(globalThis, 'fetch', async () => json(selection(first)));
  let resets = 0;
  controller.registerSceneHandlers({
    onResetSimulation: () => {
      resets += 1;
    },
    onRecordCurrentAttempt: () => {},
  });
  controller.selectDailyChallenge(first);
  controller.selectDailyChallenge(first);
  assert.equal(resets, 1);
  controller.selectDailyChallenge({ ...first, levelId: today.levelId });
  controller.selectDailyChallenge(challenge('2026-12-08'));
  assert.deepEqual(controller.selectedDailyChallenge, first);
  assert.equal(resets, 1);
  await flush();
});

void it('submits the selected date and keeps its result identity if the player changes days', async (t) => {
  const controller = ready();
  const pending = deferredResponse();
  let submitted: unknown;
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string, options?: RequestInit) => {
      if (url === '/api/submit-run') {
        submitted = JSON.parse(String(options?.body));
        return pending.promise;
      }
      return json(selection(url.includes(first.date) ? first : today));
    }
  );
  controller.selectDailyChallenge(first);
  const sim = createInitialSimulation(controller.currentLevel, []);
  const saving = controller.submitVictoryRun(sim, 3);
  controller.selectDailyChallenge(today);
  pending.resolve(
    new Response(JSON.stringify({ message: 'Run refused' }), { status: 400 })
  );
  const result = await saving;
  assert.ok(
    typeof submitted === 'object' &&
      submitted !== null &&
      'challengeDate' in submitted
  );
  assert.equal(submitted.challengeDate, first.date);
  assert.equal(result.level.id, first.levelId);
  assert.deepEqual(result.dailyChallenge, first);
  assert.deepEqual(controller.selectedDailyChallenge, today);
  await flush();
});
