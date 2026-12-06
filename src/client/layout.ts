/**
 * Owns how the game fills the screen.
 *
 * - Phones/tablets held in portrait (the Reddit app keeps its WebView
 *   portrait) get the whole stage rotated 90° so the game is always landscape:
 *   turn the phone sideways and play. Real landscape needs no rotation.
 * - The canvas covers the entire stage edge to edge. The scene draws the
 *   level anchored to the bottom edge, keeping its gameplay below `safeTop`
 *   (the bottom of the HUD) and above `safeBottom` (the top of the touch
 *   buttons); backdrop art fills the rest.
 *
 * Phaser runs in Scale.NONE and never measures the DOM itself: rotated boxes
 * report swapped sizes, which would break its fit maths and pointer mapping.
 */

export type ControlsLayout = 'keyboard' | 'touch' | 'editor';

export type StageLayout = {
  rotated: boolean;
  /** Landscape stage size in CSS px (after rotation, if any). */
  stageWidth: number;
  stageHeight: number;
  /** Stage y (CSS px) below which gameplay must stay: the HUD's bottom. */
  safeTop: number;
  /**
   * Stage y (CSS px) above which gameplay must stay: the top of the touch
   * buttons (the stage's height when there are none).
   */
  safeBottom: number;
  /** Canvas pixels per CSS px (canvas covers the whole stage). */
  renderScale: number;
  controls: ControlsLayout;
};

/** Initial canvas size before the first layout (Phaser config). */
export const GAME_WIDTH = 1920;
export const GAME_HEIGHT = 1080;

/** Keep the render cost close to a 1080p canvas on every screen. */
const TARGET_RENDER_PIXELS = GAME_WIDTH * GAME_HEIGHT;
const GAP = 8;

let current: StageLayout = {
  rotated: false,
  stageWidth: 0,
  stageHeight: 0,
  safeTop: 0,
  safeBottom: 0,
  renderScale: 1,
  controls: 'keyboard',
};

const listeners = new Set<(layout: StageLayout) => void>();

export const getStageLayout = (): StageLayout => current;

/** Called after every layout pass; returns an unsubscribe function. */
export const onStageLayout = (
  fn: (layout: StageLayout) => void
): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const isTouchDevice = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: none) and (pointer: coarse)').matches;

/** Top edge of an element inside the (unrotated) stage. */
const stageTop = (el: HTMLElement): number => {
  let top = 0;
  for (
    let at: HTMLElement | null = el;
    at && at !== document.body;
    at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null
  ) {
    top += at.offsetTop;
  }
  return top;
};

/** Bottom edge of a visible element inside the (unrotated) stage. */
const visibleBottom = (selector: string): number | null => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el || el.offsetParent === null) return null;
  return el.offsetTop + el.offsetHeight;
};

/**
 * The HUD's bottom: its bar, and the tool pill that hangs under the timer
 * (keyboard layouts, chambers with a bow or chain).
 */
const hudBottomEdge = (): number => {
  const bar = document.querySelector<HTMLElement>('.rr-topbar');
  if (!bar || bar.offsetParent === null) return 0;
  let bottom = bar.offsetTop + bar.offsetHeight;
  for (const el of bar.querySelectorAll<HTMLElement>('.rr-tool-pill')) {
    if (el.offsetParent === null) continue;
    bottom = Math.max(bottom, stageTop(el) + el.offsetHeight);
  }
  return bottom;
};

/** Top of the touch buttons floating over the bottom of the stage. */
const touchControlsTop = (): number | null => {
  const bar = document.querySelector<HTMLElement>('.rr-bottombar');
  if (!bar || bar.offsetParent === null) return null;
  let top: number | null = null;
  for (const el of bar.querySelectorAll<HTMLElement>('button')) {
    if (el.offsetParent === null || el.offsetHeight === 0) continue;
    const at = stageTop(el);
    top = top === null ? at : Math.min(top, at);
  }
  return top;
};

export const applyStageLayout = (): StageLayout => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const touch = isTouchDevice();
  const rotated = touch && viewportHeight > viewportWidth;
  const stageWidth = rotated ? viewportHeight : viewportWidth;
  const stageHeight = rotated ? viewportWidth : viewportHeight;

  const root = document.documentElement;
  root.classList.toggle('rr-rotated', rotated);
  root.classList.toggle('rr-touch', touch);
  root.classList.toggle('rr-keyboard', !touch);
  root.classList.toggle('rr-compact', stageWidth <= 760 || stageHeight <= 500);

  const body = document.body;
  body.style.width = `${stageWidth}px`;
  body.style.height = `${stageHeight}px`;
  body.style.transformOrigin = rotated ? '0 0' : '';
  body.style.transform = rotated
    ? `translateX(${viewportWidth}px) rotate(90deg)`
    : '';

  const editing = visibleBottom('.rr-editor-bar.top') !== null;
  const controls: ControlsLayout = editing
    ? 'editor'
    : touch
      ? 'touch'
      : 'keyboard';

  // Everything interactive sits at the top (the editor stacks both bars
  // there); touch movement/jump float over the level's bottom corners.
  const hudBottom = editing
    ? Math.max(
        visibleBottom('.rr-editor-bar.top') ?? 0,
        visibleBottom('.rr-editor-bar.bottom') ?? 0
      )
    : hudBottomEdge();
  const safeTop = hudBottom + GAP;
  const buttonsTop = controls === 'touch' ? touchControlsTop() : null;
  const safeBottom = Math.max(
    safeTop + 1,
    Math.min(stageHeight, buttonsTop ?? stageHeight)
  );

  const renderScale = Math.min(
    3,
    Math.max(
      0.75,
      Math.sqrt(TARGET_RENDER_PIXELS / Math.max(1, stageWidth * stageHeight))
    )
  );

  const container = document.getElementById('game-container');
  if (container) {
    container.style.left = '0px';
    container.style.top = '0px';
    container.style.width = `${stageWidth}px`;
    container.style.height = `${stageHeight}px`;
    const canvas = container.querySelector('canvas');
    if (canvas) {
      canvas.style.width = '100%';
      canvas.style.height = '100%';
    }
  }

  current = {
    rotated,
    stageWidth,
    stageHeight,
    safeTop,
    safeBottom,
    renderScale,
    controls,
  };
  for (const fn of listeners) fn(current);
  return current;
};

let pending = false;

/** Coalesces layout work to once per frame (HUD changes, resizes). */
export const requestStageLayout = (): void => {
  if (pending) return;
  pending = true;
  window.requestAnimationFrame(() => {
    pending = false;
    applyStageLayout();
  });
};

/** Screen (client) coordinates → canvas pixels. */
export const clientToGame = (
  clientX: number,
  clientY: number
): { x: number; y: number } => {
  const layout = current;
  // Undo the stage rotation: screen (sx, sy) = (viewportWidth - y, x).
  const stageX = layout.rotated ? clientY : clientX;
  const stageY = layout.rotated ? window.innerWidth - clientX : clientY;
  return {
    x: stageX * layout.renderScale,
    y: stageY * layout.renderScale,
  };
};

export const startStageLayout = (): void => {
  applyStageLayout();
  window.addEventListener('resize', requestStageLayout);
  window.addEventListener('orientationchange', requestStageLayout);
};
