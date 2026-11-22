/**
 * DOM loading overlay (markup lives in game.html so it paints before any JS).
 * Downloads fill the first part of the bar; sprite processing fills the rest.
 */
const DOWNLOAD_SHARE = 0.45;

let shown = 0;

const setProgress = (fraction: number, label: string): void => {
  const root = document.getElementById('rr-loader');
  const fill = document.getElementById('rr-loader-fill');
  const text = document.getElementById('rr-loader-label');
  if (!root || !fill || !text) return;
  // Never move backwards (Phaser can report progress out of order).
  shown = Math.max(shown, Math.min(1, fraction));
  const pct = Math.round(shown * 100);
  fill.style.transform = `scaleX(${shown})`;
  text.textContent = `${label} (${pct}%)`;
  root.setAttribute('aria-valuenow', String(pct));
};

export const reportDownloadProgress = (fraction: number): void => {
  setProgress(fraction * DOWNLOAD_SHARE, 'Loading art');
};

export const reportProcessingProgress = (
  done: number,
  total: number,
  label: string
): void => {
  const share = total > 0 ? done / total : 1;
  setProgress(DOWNLOAD_SHARE + (1 - DOWNLOAD_SHARE) * share, label);
};

export const hideLoadingScreen = (): void => {
  const root = document.getElementById('rr-loader');
  if (!root) return;
  setProgress(1, 'Ready');
  root.classList.add('done');
  window.setTimeout(() => root.remove(), 450);
};

let resolveTextures: () => void = () => undefined;

/** Resolves once every sprite has been processed (the Game scene can start). */
export const texturesReady: Promise<void> = new Promise((resolve) => {
  resolveTextures = resolve;
});

/** Sprites are done; keep the loader up until the first screen is ready. */
export const markTexturesReady = (): void => {
  setProgress(1, 'Loading your profile');
  resolveTextures();
};
