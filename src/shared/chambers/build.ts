import type { PlatformDef, Point } from '../levels';

/** The bottom of a one-screen-tall world. */
export const BOTTOM = 540;

/** A stone block from y down to the bottom of the world (or a set height). */
export const block = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = BOTTOM - y
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/** A thin one-way ledge: you jump up through it and stand on top. */
export const ledge = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({ id, x, y, width, height: 24, style: 'ledge' });

/** Where an actor stands on a floor whose top is at `floorY` (x is its left edge). */
export const spawnOn = (x: number, floorY: number): Point => ({
  x,
  y: floorY - 38,
});
