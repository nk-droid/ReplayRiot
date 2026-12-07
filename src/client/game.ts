import * as Phaser from 'phaser';
import { AUTO, Game as PhaserGame } from 'phaser';
import { context } from '@devvit/web/client';
import { splashFromPostData } from '../shared/splash';
import {
  applyStageLayout,
  GAME_HEIGHT,
  GAME_WIDTH,
  startStageLayout,
} from './layout';
import { Boot } from './scenes/Boot';
import { Game as MainGame, setSharedGameUI } from './scenes/Game';
import { Preloader } from './scenes/Preloader';
import { gameController } from './state/GameController';
import { GameUI } from './ui/GameUI';
import { hideLoadingScreen, texturesReady } from './ui/LoadingScreen';

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#0b0719',
  // Sizing is owned by layout.ts (fit + optional landscape rotation).
  scale: {
    mode: Phaser.Scale.NONE,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  scene: [Boot, Preloader, MainGame],
};

export const startGame = (parent: string): PhaserGame => {
  const game = new PhaserGame({ ...config, parent });
  // Phaser sizes the canvas on boot; re-apply ours once it exists.
  game.events.once(Phaser.Core.Events.READY, () => applyStageLayout());
  return game;
};

/** Never strand players on the loader if the server is slow or down. */
const INIT_TIMEOUT_MS = 2500;
/** Once textures finish processing, wait briefly for /api/init before opening. */
const POST_TEXTURES_NET_GRACE_MS = 900;

const readInitialModal = (): string => {
  try {
    const value = localStorage.getItem('rr_initial_modal') ?? '';
    localStorage.removeItem('rr_initial_modal');
    return value;
  } catch {
    return '';
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const appEl = document.getElementById('app');
  const ui = appEl ? new GameUI(appEl) : null;
  if (ui) {
    setSharedGameUI(ui);
    startStageLayout();
    // Nothing runs behind the loader; the first screen decides what's next.
    gameController.pausedForModal = true;
  }
  const initialModal = readInitialModal();
  // Post identity is available before /api/init, even when iframe storage is blocked.
  const postSummary = splashFromPostData(context?.postData);
  gameController.seedDailyPost(context?.postData);
  try {
    const key = `rr_initial_daily:${context.postId}`;
    const date = localStorage.getItem(key);
    localStorage.removeItem(key);
    if (date) gameController.seedDailyDate(date);
  } catch {
    // Reddit postData supplies the same date when iframe storage is blocked.
  }

  const initReady = Promise.race([
    gameController.fetchInitData(),
    new Promise<void>((resolve) => window.setTimeout(resolve, INIT_TIMEOUT_MS)),
  ]);

  // Loader → first screen directly, once sprites AND the player's data are
  // ready, so nothing flashes in between and every page shows real data.
  // Once textures finish, cap additional network wait so slow mobile
  // connections still open into the Chambers screen promptly.
  const readyForFirstScreen = Promise.all([texturesReady, initReady]);
  const postTexturesCap = texturesReady.then(
    () =>
      new Promise<void>((resolve) =>
        window.setTimeout(resolve, POST_TEXTURES_NET_GRACE_MS)
      )
  );
  void Promise.race([readyForFirstScreen, postTexturesCap]).then(() => {
    if (ui) {
      const hash = window.location.hash;
      if (initialModal === 'today') {
        ui.openChambersPage({
          withSound: false,
          category: 'daily',
          dailyDate: gameController.dailyDate,
        });
      } else if (initialModal === 'daily' || hash === '#daily') {
        ui.openChambersPage({ withSound: false, category: 'daily' });
      } else if (initialModal === 'create' || hash === '#create') {
        ui.closeModal();
        gameController.openEditor();
      } else if (initialModal === 'ranks' || hash === '#leaderboard') {
        ui.openLeaderboardModal('leaderboard');
      } else if (initialModal === 'ghosts') {
        ui.openLeaderboardModal('ghosts');
      } else if (initialModal === 'guide' || hash === '#briefing') {
        ui.openBriefingModal();
      } else if (initialModal === 'settings') {
        ui.openSettingsModal();
      } else if (
        gameController.postKind === 'custom' &&
        gameController.customLevel
      ) {
        ui.openChambersPage({ withSound: false, category: 'community' });
      } else if (
        gameController.postKind === 'daily' ||
        postSummary?.postKind === 'daily'
      ) {
        ui.openChambersPage({ withSound: false, category: 'daily' });
      } else {
        ui.openChambersPage({ withSound: false });
      }
      // Splash shortcuts close to the main screen, not straight into a run.
      if (!ui.isChambersPageOpen() && gameController.mode !== 'edit') {
        ui.markReturnToMain();
      }
    }
    hideLoadingScreen();
  });
  startGame('game-container');
});
