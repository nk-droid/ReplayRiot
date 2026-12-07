import { context, requestExpandedMode } from '@devvit/web/client';
import { isRecord } from '../shared/guards';
import {
  mergeSplashSummary,
  splashFromPostData,
  type SplashSummary,
} from '../shared/splash';

const splashCard = document.getElementById('splash-card-clickable');
const startButton = document.getElementById('start-button');
const startButtonLabel = document.getElementById('start-button-label');
const modePill = document.getElementById('splash-mode-pill');
const streakPill = document.getElementById('splash-streak-pill');
const contextPill = document.getElementById('splash-context-pill');
const dailyCard = document.getElementById('splash-daily-card');
const dailyDayEl = document.getElementById('splash-daily-day');
const dailyTitleEl = document.getElementById('splash-daily-title');
const dailySubEl = document.getElementById('splash-daily-sub');
const dailyRelayEl = document.getElementById('splash-daily-relay');
const dailyRunnersEl = document.getElementById('splash-daily-runners');

const btnDaily = document.getElementById('btn-daily');
const btnCreate = document.getElementById('btn-create');
const btnRanks = document.getElementById('btn-ranks');
const btnGuide = document.getElementById('btn-guide');
const btnGhosts = document.getElementById('btn-ghosts');

const readSplashInit = async (): Promise<SplashSummary | null> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch('/api/splash', { signal: controller.signal });
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    if (
      !isRecord(raw) ||
      (raw.postKind !== 'daily' &&
        raw.postKind !== 'custom' &&
        raw.postKind !== 'chamber' &&
        raw.postKind !== 'none')
    )
      return null;
    const dailyRaw = isRecord(raw.daily) ? raw.daily : null;
    const customRaw = isRecord(raw.customLevel) ? raw.customLevel : null;
    const profileRaw = isRecord(raw.profile) ? raw.profile : null;
    return {
      postKind: raw.postKind,
      ...(typeof raw.playersToday === 'number'
        ? { playersToday: raw.playersToday }
        : {}),
      ...(typeof raw.todayDailyTitle === 'string'
        ? { todayDailyTitle: raw.todayDailyTitle }
        : {}),
      ...(typeof raw.todayDailySubtitle === 'string'
        ? { todayDailySubtitle: raw.todayDailySubtitle }
        : {}),
      ...(typeof raw.todayDailyDayLabel === 'string'
        ? { todayDailyDayLabel: raw.todayDailyDayLabel }
        : {}),
      ...(typeof raw.todayDailyBg === 'string'
        ? { todayDailyBg: raw.todayDailyBg }
        : {}),
      ...(dailyRaw
        ? {
            daily: {
              ...(typeof dailyRaw.levelTitle === 'string'
                ? { levelTitle: dailyRaw.levelTitle }
                : {}),
              ...(typeof dailyRaw.relayAuthor === 'string'
                ? { relayAuthor: dailyRaw.relayAuthor }
                : {}),
              ...(typeof dailyRaw.date === 'string'
                ? { date: dailyRaw.date }
                : {}),
              ...(typeof dailyRaw.usesRelay === 'boolean'
                ? { usesRelay: dailyRaw.usesRelay }
                : {}),
              ...(typeof dailyRaw.runners === 'number'
                ? { runners: dailyRaw.runners }
                : {}),
            },
          }
        : {}),
      ...(customRaw
        ? {
            customLevel: {
              ...(typeof customRaw.title === 'string'
                ? { title: customRaw.title }
                : {}),
              ...(typeof customRaw.creator === 'string'
                ? { creator: customRaw.creator }
                : {}),
              ...(typeof customRaw.clears === 'number'
                ? { clears: customRaw.clears }
                : {}),
            },
          }
        : {}),
      ...(profileRaw
        ? {
            profile: {
              ...(typeof profileRaw.streak === 'number'
                ? { streak: profileRaw.streak }
                : {}),
            },
          }
        : {}),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
};

const stripDots = (text: string): string =>
  text.replace(/\s*[\u2022\u00b7]\s*/g, ' — ');
let dailyPostDate: string | null = null;

const applyPostContext = (data: SplashSummary): void => {
  dailyPostDate = data.postKind === 'daily' ? (data.daily?.date ?? null) : null;
  splashCard?.classList.remove('is-unresolved');
  const players = Math.max(0, data.daily?.runners ?? data.playersToday ?? 0);
  const streak = data.profile?.streak ?? 0;

  if (data.postKind === 'daily') {
    splashCard?.classList.add('is-daily');
    if (splashCard && data.todayDailyBg) {
      const bgPath = data.todayDailyBg.replace(/^\/+/, '');
      splashCard.style.setProperty('--daily-bg', `url('/${bgPath}')`);
    }
    if (modePill) {
      modePill.className = 'splash-mode-pill daily';
      modePill.textContent = '🔥 Daily Challenge';
    }
    if (streakPill) {
      streakPill.textContent =
        streak > 0
          ? `🔥 ${streak} Day Streak`
          : `⚡ ${players} Runner${players === 1 ? '' : 's'} Today`;
    }
    if (dailyCard) {
      dailyCard.classList.remove('hidden');
    }
    if (dailyDayEl) {
      dailyDayEl.textContent = stripDots(data.todayDailyDayLabel || 'Today');
    }
    if (dailyTitleEl) {
      dailyTitleEl.textContent =
        data.todayDailyTitle || data.daily?.levelTitle || 'Clocktower Relay';
    }
    if (dailySubEl) {
      dailySubEl.textContent =
        data.todayDailySubtitle ||
        'Escape the chamber alongside today’s community Relay Ghost.';
    }
    const relayAuthor = data.daily?.relayAuthor;
    if (dailyRelayEl) {
      dailyRelayEl.classList.toggle('hidden', data.daily?.usesRelay === false);
      dailyRelayEl.textContent =
        relayAuthor && !relayAuthor.startsWith('[BOT]')
          ? `👻 Relay Ghost: ${relayAuthor}`
          : '👻 Co-op Relay Ghost Active';
    }
    if (dailyRunnersEl) {
      dailyRunnersEl.textContent = `⚡ ${players} Runner${players === 1 ? '' : 's'} Today`;
    }
    if (contextPill) {
      contextPill.classList.add('hidden');
    }
    if (startButtonLabel) {
      startButtonLabel.textContent = 'PLAY DAILY CHALLENGE';
    }
    return;
  }

  splashCard?.classList.remove('is-daily');
  splashCard?.style.removeProperty('--daily-bg');
  dailyCard?.classList.add('hidden');

  if (data.postKind === 'custom' && data.customLevel) {
    const title = data.customLevel.title || 'Community Chamber';
    const creator = data.customLevel.creator || 'a Redditor';
    const clears = data.customLevel.clears ?? 0;
    if (modePill) {
      modePill.className = 'splash-mode-pill custom';
      modePill.textContent = '🛠️ Reddit User Challenge';
    }
    if (streakPill) {
      streakPill.textContent =
        streak > 0
          ? `🔥 ${streak} Day Streak`
          : `👥 ${players} Runner${players === 1 ? '' : 's'} Today`;
    }
    if (contextPill) {
      contextPill.classList.remove('hidden');
      contextPill.textContent = `“${title}” by ${creator} (${clears} Clear${clears === 1 ? '' : 's'})`;
    }
    if (startButtonLabel) {
      startButtonLabel.textContent = 'PLAY CHALLENGE';
    }
    return;
  }

  if (modePill) {
    modePill.className = 'splash-mode-pill';
    modePill.textContent = 'Clocktower Time-Clone Puzzle';
  }
  if (streakPill) {
    streakPill.textContent =
      streak > 0 ? `🔥 ${streak} Day Streak` : '150 Campaign Stages';
  }
  if (contextPill) {
    contextPill.classList.add('hidden');
  }
  if (startButtonLabel) {
    startButtonLabel.textContent = 'PLAY';
  }
};

export const openGameWithModal = (e: MouseEvent, modalName: string): void => {
  e.stopPropagation();
  try {
    const dailyKey = `rr_initial_daily:${context.postId}`;
    if (dailyPostDate) localStorage.setItem(dailyKey, dailyPostDate);
    else localStorage.removeItem(dailyKey);
    if (modalName) {
      localStorage.setItem('rr_initial_modal', modalName);
    } else {
      localStorage.removeItem('rr_initial_modal');
    }
  } catch {
    // Ignore storage errors in restricted iframes
  }
  void requestExpandedMode(e, 'game');
};

if (splashCard) {
  splashCard.addEventListener('click', (e) =>
    openGameWithModal(
      e,
      splashCard.classList.contains('is-daily') ? 'daily' : ''
    )
  );
}
if (startButton) {
  startButton.addEventListener('click', (e) =>
    openGameWithModal(
      e,
      splashCard?.classList.contains('is-daily') ? 'daily' : ''
    )
  );
}
if (btnDaily) {
  btnDaily.addEventListener('click', (e) => openGameWithModal(e, 'today'));
}
if (btnCreate) {
  btnCreate.addEventListener('click', (e) => openGameWithModal(e, 'create'));
}
if (btnRanks) {
  btnRanks.addEventListener('click', (e) => openGameWithModal(e, 'ranks'));
}
if (btnGuide) {
  btnGuide.addEventListener('click', (e) => openGameWithModal(e, 'guide'));
}
if (btnGhosts) {
  btnGhosts.addEventListener('click', (e) => openGameWithModal(e, 'ghosts'));
}

// Reddit injects postData into both feed and expanded views. Render it before
// waiting on Redis, and keep it if the optional refresh fails.
const initialSummary = splashFromPostData(context?.postData);
if (initialSummary) {
  applyPostContext(initialSummary);
  splashCard?.classList.remove('is-loading');
}

void readSplashInit().then((data) => {
  if (data) applyPostContext(mergeSplashSummary(initialSummary, data));
  splashCard?.classList.remove('is-loading');
});
