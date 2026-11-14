import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostKeyframe,
  type GhostRun,
  type InputBitmask,
  type SkinId,
} from './api';
import { clonesFrozenAt } from './bosses';
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type LaserDef,
  type LevelDef,
  type PlatformDef,
  type SwitchDef,
} from './levels';

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
/** Upper bound for a single recorded run (90s); keeps server-side replays cheap. */
export const MAX_RUN_TICKS = TICK_RATE * 90;
export const ACTOR_WIDTH = 28;
export const ACTOR_HEIGHT = 38;
export const MOVE_SPEED = 235;
export const GRAVITY = 1150;
export const JUMP_VELOCITY = -495;
export const MAX_FALL_SPEED = 640;

/** A crumbling ledge gives way this long after someone stands on it… */
export const CRUMBLE_DELAY_TICKS = 30;
/** …and grows back this long after it fell. */
export const CRUMBLE_RESPAWN_TICKS = 300;

export type ActorState = {
  id: string;
  label: string;
  roleLabel: string;
  isGhost: boolean;
  ghostIndex: number;
  skinId: SkinId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  onGround: boolean;
  alive: boolean;
  coyoteTicks: number;
  jumpBufferTicks: number;
  prevJumpPressed: boolean;
  moveCount: number;
  lastMoveDir: number;
  /** Id of the platform this actor is standing on, or ''. */
  groundId: string;
};

export type CrateState = {
  id: string;
  x: number;
  y: number;
  vy: number;
  size: number;
};

export type SentinelState = {
  id: string;
  x: number;
  y: number;
  vx: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
  alerted: boolean;
  distractedByGhost: boolean;
};

export type CrumbleState = {
  phase: 'solid' | 'shaking' | 'gone';
  /** Ticks until it falls (shaking) or may grow back (gone). */
  ticks: number;
};

export type SimulationStatus = 'running' | 'escaped' | 'failed';

export type SimulationState = {
  level: LevelDef;
  tick: number;
  status: SimulationStatus;
  failReason: string;
  player: ActorState;
  ghosts: ActorState[];
  ghostRuns: GhostRun[];
  /** How far clones are through their recordings (a boss can pause them). */
  ghostClock: number;
  recordedInputs: InputBitmask[];
  recordedKeyframes: GhostKeyframe[];
  activeSwitches: Record<string, boolean>;
  /** Bodies on each plate this tick (heavy plates need more than one). */
  switchLoad: Record<string, number>;
  activeLasers: Record<string, boolean>;
  crumbles: Record<string, CrumbleState>;
  crates: CrateState[];
  sentinels: SentinelState[];
  keyCollected: boolean;
  keyPosition: { x: number; y: number } | null;
  exitUnlocked: boolean;
  events: string[];
};

export const createInitialSimulation = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  playerSkin: SkinId = 'hooded-runner'
): SimulationState => {
  const player: ActorState = {
    id: 'player',
    label: 'You',
    roleLabel: level.key ? 'Get the key & escape' : 'Reach the exit',
    isGhost: false,
    ghostIndex: -1,
    skinId: playerSkin,
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    alive: true,
    coyoteTicks: 0,
    jumpBufferTicks: 0,
    prevJumpPressed: false,
    moveCount: 0,
    lastMoveDir: 0,
    groundId: '',
  };

  const ghosts: ActorState[] = ghostRuns.map((run, idx) => ({
    id: run.id,
    label: `Clone ${idx + 1}`,
    roleLabel: run.roleLabel || `Attempt ${run.attemptNumber}`,
    isGhost: true,
    ghostIndex: idx,
    skinId: playerSkin,
    x: level.spawn.x,
    y: level.spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    alive: true,
    coyoteTicks: 0,
    jumpBufferTicks: 0,
    prevJumpPressed: false,
    moveCount: 0,
    lastMoveDir: 0,
    groundId: '',
  }));

  const crates: CrateState[] = level.crates.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    vy: 0,
    size: c.size,
  }));

  const sentinels: SentinelState[] = level.sentinels.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    vx: -s.speed,
    minX: s.minX,
    maxX: s.maxX,
    speed: s.speed,
    radius: s.radius,
    alerted: false,
    distractedByGhost: false,
  }));

  const activeSwitches: Record<string, boolean> = {};
  const switchLoad: Record<string, number> = {};
  for (const sw of level.switches) {
    activeSwitches[sw.id] = false;
    switchLoad[sw.id] = 0;
  }

  const activeLasers: Record<string, boolean> = {};
  for (const ls of level.lasers) {
    activeLasers[ls.id] = true;
  }

  const crumbles: Record<string, CrumbleState> = {};
  for (const plat of level.platforms) {
    if (plat.crumble) crumbles[plat.id] = { phase: 'solid', ticks: 0 };
  }

  return {
    level,
    tick: 0,
    status: 'running',
    failReason: '',
    player,
    ghosts,
    ghostRuns,
    ghostClock: 0,
    recordedInputs: [],
    recordedKeyframes: [{ tick: 0, x: level.spawn.x, y: level.spawn.y }],
    activeSwitches,
    switchLoad,
    activeLasers,
    crumbles,
    crates,
    sentinels,
    keyCollected: false,
    keyPosition: level.key ? { x: level.key.x, y: level.key.y } : null,
    exitUnlocked: false,
    events: [],
  };
};

/**
 * Math.hypot's precision is implementation-defined, so iOS (JavaScriptCore)
 * and the Node server (V8) could disagree at a threshold. Math.sqrt is
 * correctly rounded everywhere, which keeps server-side run verification exact.
 */
const planarDistance = (dx: number, dy: number): number =>
  Math.sqrt(dx * dx + dy * dy);

/** The one rule for "standing on a pressure plate" (engine, HUD and effects). */
export const isActorOnSwitch = (actor: ActorState, sw: SwitchDef): boolean => {
  if (!actor.alive) return false;
  const centerX = actor.x + ACTOR_WIDTH / 2;
  const bottom = actor.y + ACTOR_HEIGHT;
  return (
    centerX >= sw.x - 10 &&
    centerX <= sw.x + sw.width + 10 &&
    Math.abs(bottom - sw.y) <= 18
  );
};

const crateOnSwitch = (crate: CrateState, sw: SwitchDef): boolean => {
  const crateCenterX = crate.x + crate.size / 2;
  const crateBottom = crate.y + crate.size;
  return (
    crateCenterX >= sw.x - 8 &&
    crateCenterX <= sw.x + sw.width + 8 &&
    Math.abs(crateBottom - sw.y) <= 16
  );
};

/** Bodies a plate needs at once to switch on. */
export const switchWeight = (sw: SwitchDef): number =>
  Math.max(1, Math.floor(sw.weight ?? 1));

export const isPlatformSolid = (
  platform: PlatformDef,
  activeSwitches: Record<string, boolean>,
  crumbles?: Record<string, CrumbleState>
): boolean => {
  if (platform.crumble && crumbles?.[platform.id]?.phase === 'gone') {
    return false;
  }
  if (!platform.controlledBySwitchId) {
    return true;
  }
  const swActive = Boolean(activeSwitches[platform.controlledBySwitchId]);
  if (platform.behavior === 'retract') {
    return !swActive;
  }
  return swActive;
};

/** Whether a pulsing laser is in the "on" part of its cycle (always true otherwise). */
export const laserPulseOn = (ls: LaserDef, tick: number): boolean => {
  if (!ls.pulse) return true;
  const period = Math.max(1, ls.pulse.onTicks + ls.pulse.offTicks);
  const phase = (tick + (ls.pulse.offsetTicks ?? 0)) % period;
  return phase < ls.pulse.onTicks;
};

/** A pushed crate can't slide into a wall. */
const stopCrateAtWalls = (
  crate: CrateState,
  solidPlatforms: PlatformDef[],
  dir: 1 | -1
): void => {
  for (const plat of solidPlatforms) {
    if (plat.style === 'ledge') continue;
    const overlapsY =
      crate.y + crate.size - 4 > plat.y && crate.y + 4 < plat.y + plat.height;
    const overlapsX =
      crate.x + crate.size > plat.x && crate.x < plat.x + plat.width;
    if (!overlapsY || !overlapsX) continue;
    crate.x = dir > 0 ? plat.x - crate.size : plat.x + plat.width;
  }
};

const stepActorPhysics = (
  actor: ActorState,
  input: InputBitmask,
  solidPlatforms: PlatformDef[],
  crates: CrateState[]
): void => {
  if (!actor.alive) {
    return;
  }

  const left = (input & INPUT_LEFT) !== 0;
  const right = (input & INPUT_RIGHT) !== 0;
  const jump = (input & INPUT_JUMP) !== 0;

  let moveDir = 0;
  if (left && !right) {
    moveDir = -1;
    actor.facing = -1;
  } else if (right && !left) {
    moveDir = 1;
    actor.facing = 1;
  }

  if (moveDir !== 0 && moveDir !== actor.lastMoveDir) {
    actor.moveCount += 1;
    actor.lastMoveDir = moveDir;
  } else if (moveDir === 0) {
    actor.lastMoveDir = 0;
  }

  actor.vx = moveDir * MOVE_SPEED;

  // Coyote time & jump buffer
  if (actor.onGround) {
    actor.coyoteTicks = 7;
  } else if (actor.coyoteTicks > 0) {
    actor.coyoteTicks -= 1;
  }

  const jumpJustPressed = jump && !actor.prevJumpPressed;
  actor.prevJumpPressed = jump;

  if (jumpJustPressed) {
    actor.jumpBufferTicks = 7;
    if (actor.lastMoveDir === 0) {
      actor.moveCount += 1;
    }
  } else if (actor.jumpBufferTicks > 0) {
    actor.jumpBufferTicks -= 1;
  }

  if (actor.jumpBufferTicks > 0 && actor.coyoteTicks > 0) {
    actor.vy = JUMP_VELOCITY;
    actor.onGround = false;
    actor.coyoteTicks = 0;
    actor.jumpBufferTicks = 0;
  }

  // Variable jump height if jump released early
  if (!jump && actor.vy < JUMP_VELOCITY * 0.45) {
    actor.vy = JUMP_VELOCITY * 0.45;
  }

  // Apply gravity
  actor.vy = Math.min(actor.vy + GRAVITY * DT, MAX_FALL_SPEED);

  // Horizontal movement & collisions
  const nextX = actor.x + actor.vx * DT;
  actor.x = Math.max(32, Math.min(WORLD_WIDTH - 32 - ACTOR_WIDTH, nextX));

  for (const plat of solidPlatforms) {
    if (plat.style === 'ledge') {
      continue;
    }
    if (
      actor.x + ACTOR_WIDTH > plat.x &&
      actor.x < plat.x + plat.width &&
      actor.y + ACTOR_HEIGHT > plat.y + 4 &&
      actor.y < plat.y + plat.height - 4
    ) {
      if (actor.vx > 0) {
        actor.x = plat.x - ACTOR_WIDTH;
      } else if (actor.vx < 0) {
        actor.x = plat.x + plat.width;
      }
    }
  }

  // Push crates horizontally. A crate stops at walls, and so does whoever
  // is pushing it.
  for (const crate of crates) {
    if (
      actor.x + ACTOR_WIDTH > crate.x &&
      actor.x < crate.x + crate.size &&
      actor.y + ACTOR_HEIGHT > crate.y + 4 &&
      actor.y < crate.y + crate.size
    ) {
      if (actor.vx > 0) {
        crate.x = Math.min(
          WORLD_WIDTH - 60 - crate.size,
          actor.x + ACTOR_WIDTH
        );
        stopCrateAtWalls(crate, solidPlatforms, 1);
        if (actor.x + ACTOR_WIDTH > crate.x) actor.x = crate.x - ACTOR_WIDTH;
      } else if (actor.vx < 0) {
        crate.x = Math.max(40, actor.x - crate.size);
        stopCrateAtWalls(crate, solidPlatforms, -1);
        if (actor.x < crate.x + crate.size) actor.x = crate.x + crate.size;
      }
    }
  }

  // Vertical movement & landing
  const prevBottom = actor.y + ACTOR_HEIGHT;
  actor.y += actor.vy * DT;
  actor.onGround = false;
  actor.groundId = '';

  for (const plat of solidPlatforms) {
    const overlapsX =
      actor.x + ACTOR_WIDTH > plat.x + 2 && actor.x < plat.x + plat.width - 2;
    if (!overlapsX) {
      continue;
    }

    // Landing on top of platform
    if (
      actor.vy >= 0 &&
      prevBottom <= plat.y + 12 &&
      actor.y + ACTOR_HEIGHT >= plat.y
    ) {
      actor.y = plat.y - ACTOR_HEIGHT;
      actor.vy = 0;
      actor.onGround = true;
      actor.groundId = plat.id;
    } else if (
      plat.style !== 'ledge' &&
      actor.vy < 0 &&
      actor.y <= plat.y + plat.height &&
      actor.y + ACTOR_HEIGHT > plat.y + plat.height
    ) {
      // Hitting head on ceiling
      actor.y = plat.y + plat.height;
      actor.vy = 0;
    }
  }

  // Landing on top of crates
  for (const crate of crates) {
    const overlapsX =
      actor.x + ACTOR_WIDTH > crate.x + 2 && actor.x < crate.x + crate.size - 2;
    if (
      overlapsX &&
      actor.vy >= 0 &&
      prevBottom <= crate.y + 10 &&
      actor.y + ACTOR_HEIGHT >= crate.y
    ) {
      actor.y = crate.y - ACTOR_HEIGHT;
      actor.vy = 0;
      actor.onGround = true;
      actor.groundId = '';
    }
  }
};

/** Bodies standing on a platform this tick (they make crumbling ledges give way). */
const anyoneStandsOn = (state: SimulationState, platId: string): boolean =>
  [state.player, ...state.ghosts].some((a) => a.alive && a.groundId === platId);

const anythingInside = (state: SimulationState, plat: PlatformDef): boolean => {
  const overlaps = (x: number, y: number, w: number, h: number): boolean =>
    x + w > plat.x &&
    x < plat.x + plat.width &&
    y + h > plat.y &&
    y < plat.y + plat.height;
  if (
    [state.player, ...state.ghosts].some(
      (a) => a.alive && overlaps(a.x, a.y, ACTOR_WIDTH, ACTOR_HEIGHT)
    )
  ) {
    return true;
  }
  return state.crates.some((c) => overlaps(c.x, c.y, c.size, c.size));
};

/** Crumbling ledges: shake once stood on, fall, then grow back when clear. */
const stepCrumbles = (state: SimulationState): void => {
  for (const plat of state.level.platforms) {
    if (!plat.crumble) continue;
    const c = state.crumbles[plat.id];
    if (!c) continue;
    if (c.phase === 'solid') {
      if (anyoneStandsOn(state, plat.id)) {
        c.phase = 'shaking';
        c.ticks = CRUMBLE_DELAY_TICKS;
        state.events.push(`crumble-shake:${plat.id}`);
      }
    } else if (c.phase === 'shaking') {
      c.ticks -= 1;
      if (c.ticks <= 0) {
        c.phase = 'gone';
        c.ticks = CRUMBLE_RESPAWN_TICKS;
        state.events.push(`crumble-fall:${plat.id}`);
      }
    } else {
      if (c.ticks > 0) c.ticks -= 1;
      if (c.ticks <= 0 && !anythingInside(state, plat)) {
        c.phase = 'solid';
        c.ticks = 0;
        state.events.push(`crumble-restore:${plat.id}`);
      }
    }
  }
};

export const stepSimulation = (
  state: SimulationState,
  playerInput: InputBitmask
): void => {
  if (state.status !== 'running') {
    return;
  }

  state.events = [];
  const { level } = state;

  // Record player input
  state.recordedInputs.push(playerInput);

  // Determine currently solid platforms
  const solidPlatforms = level.platforms.filter((p) =>
    isPlatformSolid(p, state.activeSwitches, state.crumbles)
  );

  // Step all ghosts along their recorded input timeline. A boss can freeze
  // them: frozen clones hold their exact state and their recording pauses,
  // so they replay the same run, only later.
  if (!clonesFrozenAt(level.boss, state.tick)) {
    for (let i = 0; i < state.ghosts.length; i += 1) {
      const ghost = state.ghosts[i]!;
      const run = state.ghostRuns[i];
      const ghostInput =
        run && state.ghostClock < run.inputs.length
          ? (run.inputs[state.ghostClock] ?? INPUT_NONE)
          : INPUT_NONE;
      stepActorPhysics(ghost, ghostInput, solidPlatforms, state.crates);
    }
    state.ghostClock += 1;
  }

  // Step live player
  stepActorPhysics(state.player, playerInput, solidPlatforms, state.crates);

  // Step crates gravity
  for (const crate of state.crates) {
    const prevCrateBottom = crate.y + crate.size;
    crate.vy = Math.min(crate.vy + GRAVITY * DT, MAX_FALL_SPEED);
    crate.y += crate.vy * DT;
    for (const plat of solidPlatforms) {
      if (
        crate.x + crate.size > plat.x &&
        crate.x < plat.x + plat.width &&
        prevCrateBottom <= plat.y + 12 &&
        crate.y + crate.size >= plat.y
      ) {
        crate.y = plat.y - crate.size;
        crate.vy = 0;
      }
    }
  }

  stepCrumbles(state);

  // Evaluate switches: a plate switches on once enough bodies weigh it down.
  const allActors = [state.player, ...state.ghosts];
  for (const sw of level.switches) {
    const wasActive = Boolean(state.activeSwitches[sw.id]);
    let load = 0;
    for (const actor of allActors) {
      if (isActorOnSwitch(actor, sw)) load += 1;
    }
    for (const crate of state.crates) {
      if (crateOnSwitch(crate, sw)) load += 1;
    }
    const nowActive = load >= switchWeight(sw);
    state.switchLoad[sw.id] = load;
    state.activeSwitches[sw.id] = nowActive;
    if (!wasActive && nowActive) {
      state.events.push(`switch-on:${sw.id}`);
    } else if (wasActive && !nowActive) {
      state.events.push(`switch-off:${sw.id}`);
    }
  }

  // Evaluate lasers: cut while all their plates are held, off between pulses.
  for (const ls of level.lasers) {
    const allPressed = ls.controlledBySwitchIds.every((id) =>
      Boolean(state.activeSwitches[id])
    );
    state.activeLasers[ls.id] = !allPressed && laserPulseOn(ls, state.tick);
  }

  // Check laser collisions
  for (const ls of level.lasers) {
    if (!state.activeLasers[ls.id]) continue;
    const minX = Math.min(ls.x1, ls.x2) - 5;
    const maxX = Math.max(ls.x1, ls.x2) + 5;
    const minY = Math.min(ls.y1, ls.y2) - 4;
    const maxY = Math.max(ls.y1, ls.y2) + 4;

    // If a ghost hits an active laser, clamp it just outside the laser beam
    for (const ghost of state.ghosts) {
      if (
        ghost.x + ACTOR_WIDTH > minX &&
        ghost.x < maxX &&
        ghost.y + ACTOR_HEIGHT > minY &&
        ghost.y < maxY
      ) {
        if (ls.x1 === ls.x2) {
          ghost.x = ghost.vx >= 0 ? minX - ACTOR_WIDTH : maxX;
        }
      }
    }

    // If the live player hits an active laser -> Run Failed!
    if (
      state.player.x + ACTOR_WIDTH > minX + 2 &&
      state.player.x < maxX - 2 &&
      state.player.y + ACTOR_HEIGHT > minY + 2 &&
      state.player.y < maxY - 2
    ) {
      state.player.alive = false;
      state.status = 'failed';
      state.failReason = 'Vaporized by Security Laser!';
      state.events.push('player-died:laser');
      return;
    }
  }

  // Check spike collisions for live player
  for (const sp of level.spikes) {
    const spikeTop = sp.y - 14;
    if (
      state.player.x + ACTOR_WIDTH > sp.x + 4 &&
      state.player.x < sp.x + sp.width - 4 &&
      state.player.y + ACTOR_HEIGHT >= spikeTop &&
      state.player.y <= sp.y + 6
    ) {
      state.player.alive = false;
      state.status = 'failed';
      state.failReason = 'Impaled on Crystal Spikes!';
      state.events.push('player-died:spikes');
      return;
    }
  }

  // Step Spiky Sentinels (patrols + gets distracted by ghosts!)
  for (const sen of state.sentinels) {
    sen.alerted = false;
    sen.distractedByGhost = false;

    // Check if any ghost is on the same height level to bait/distract the sentinel
    let targetGhost: ActorState | null = null;
    for (const ghost of state.ghosts) {
      const ghostCenterY = ghost.y + ACTOR_HEIGHT / 2;
      if (
        Math.abs(ghostCenterY - sen.y) < 42 &&
        ghost.x + ACTOR_WIDTH >= sen.minX - 20 &&
        ghost.x <= sen.maxX + 20
      ) {
        targetGhost = ghost;
        break;
      }
    }

    if (targetGhost) {
      sen.alerted = true;
      sen.distractedByGhost = true;
      const ghostCenterX = targetGhost.x + ACTOR_WIDTH / 2;
      const diff = ghostCenterX - sen.x;
      if (Math.abs(diff) > sen.radius + 14) {
        sen.vx = Math.sign(diff) * sen.speed * 1.25;
        sen.x += sen.vx * DT;
      } else {
        sen.vx = 0;
      }
    } else {
      // Normal patrol or charge at player if player is on bridge
      const playerCenterY = state.player.y + ACTOR_HEIGHT / 2;
      const playerCenterX = state.player.x + ACTOR_WIDTH / 2;
      if (
        Math.abs(playerCenterY - sen.y) < 42 &&
        playerCenterX >= sen.minX - 10 &&
        playerCenterX <= sen.maxX + 10
      ) {
        sen.alerted = true;
        sen.vx = Math.sign(playerCenterX - sen.x) * sen.speed * 1.35;
      }
      sen.x += sen.vx * DT;
      if (sen.x <= sen.minX) {
        sen.x = sen.minX;
        sen.vx = sen.speed;
      } else if (sen.x >= sen.maxX) {
        sen.x = sen.maxX;
        sen.vx = -sen.speed;
      }
    }

    // Check collision with live player
    const pCenterX = state.player.x + ACTOR_WIDTH / 2;
    const pCenterY = state.player.y + ACTOR_HEIGHT / 2;
    const distToPlayer = planarDistance(pCenterX - sen.x, pCenterY - sen.y);
    if (distToPlayer < sen.radius + 12) {
      state.player.alive = false;
      state.status = 'failed';
      state.failReason = 'Crushed by the Clockwork Sentinel!';
      state.events.push('player-died:sentinel');
      return;
    }
  }

  // Check Key collection (player or ghost can grab it)
  if (level.key && !state.keyCollected && state.keyPosition) {
    for (const actor of allActors) {
      if (!actor.alive) continue;
      const cx = actor.x + ACTOR_WIDTH / 2;
      const cy = actor.y + ACTOR_HEIGHT / 2;
      const dist = planarDistance(
        cx - state.keyPosition.x,
        cy - state.keyPosition.y
      );
      if (dist <= 34) {
        state.keyCollected = true;
        state.events.push('key-collected');
        break;
      }
    }
  }

  // Check if Exit Door is unlocked
  const switchesReady = level.exit.requiredSwitchIds.every((id) =>
    Boolean(state.activeSwitches[id])
  );
  const keyReady = !level.exit.requiresKey || state.keyCollected;
  const wasUnlocked = state.exitUnlocked;
  state.exitUnlocked = switchesReady && keyReady;
  if (!wasUnlocked && state.exitUnlocked) {
    state.events.push('exit-unlocked');
  }

  // Check if Player reached the unlocked exit door
  if (state.exitUnlocked) {
    const pCenterX = state.player.x + ACTOR_WIDTH / 2;
    const pBottom = state.player.y + ACTOR_HEIGHT;
    if (
      Math.abs(pCenterX - level.exit.x) <= 32 &&
      Math.abs(pBottom - level.exit.y) <= 36
    ) {
      state.status = 'escaped';
      state.events.push('level-escaped');
    }
  }

  // Check if player fell out of world
  if (state.player.y > WORLD_HEIGHT + 40) {
    state.player.alive = false;
    state.status = 'failed';
    state.failReason = 'Fell into the Clocktower Abyss!';
    state.events.push('player-died:fall');
    return;
  }

  state.tick += 1;

  // Sample keyframe every 6 ticks for smooth trajectory arc rendering
  if (state.tick % 6 === 0) {
    state.recordedKeyframes.push({
      tick: state.tick,
      x: Math.round(state.player.x),
      y: Math.round(state.player.y),
    });
  }
};

export const inferGhostRoleLabel = (state: SimulationState): string => {
  for (const sw of state.level.switches) {
    if (state.activeSwitches[sw.id]) {
      return sw.label;
    }
  }
  for (const sen of state.sentinels) {
    if (sen.alerted) {
      return 'Distracts hazard';
    }
  }
  if (state.keyCollected) {
    return 'Grabs Golden Key';
  }
  return `Attempt ${state.ghostRuns.length + 1} Clone`;
};

export const buildGhostRunFromState = (
  state: SimulationState,
  author: string,
  attemptNumber: number
): GhostRun => {
  const roleLabel = inferGhostRoleLabel(state);
  const keyframes = [...state.recordedKeyframes];
  keyframes.push({
    tick: state.tick,
    x: Math.round(state.player.x),
    y: Math.round(state.player.y),
  });

  return {
    id: `ghost-${state.level.id}-${attemptNumber}-${Date.now()}`,
    author,
    levelId: state.level.id,
    attemptNumber,
    inputs: [...state.recordedInputs],
    keyframes,
    durationTicks: state.tick,
    moves: Math.max(1, state.player.moveCount),
    roleLabel,
    skinId: state.player.skinId,
  };
};

export const ticksToMs = (ticks: number): number =>
  Math.round((ticks * 1000) / TICK_RATE);

export type RunVerification = {
  escaped: boolean;
  ticks: number;
  failReason: string;
};

/**
 * Replays a submitted run from spawn with the exact same deterministic engine
 * the client used. This is the source of truth for escapes, times and
 * "guaranteed solvable" player-made levels.
 */
export const verifyRun = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  winningInputs: InputBitmask[]
): RunVerification => {
  const sim = createInitialSimulation(level, ghostRuns);
  for (const input of winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
  }
  return {
    escaped: sim.status === 'escaped',
    ticks: sim.tick,
    failReason:
      sim.status === 'escaped'
        ? ''
        : sim.failReason || 'Run ended before reaching the exit',
  };
};

/**
 * Does this ghost, replayed alone, end up doing a job (holding a switch,
 * keeping a crate on one, carrying the key or baiting a sentinel)? Used to pick
 * relay ghosts that genuinely help instead of ones recorded from a fall.
 */
export const ghostDoesUsefulWork = (
  level: LevelDef,
  ghost: GhostRun
): boolean => {
  const sim = createInitialSimulation(level, [ghost]);
  // Spectator mode: the live player stays inert at spawn so only the ghost acts.
  sim.player.alive = false;
  // Let the recording finish (a boss may pause it), then settle briefly.
  const settleClock = ghost.inputs.length + 90;
  for (
    let i = 0;
    i < MAX_RUN_TICKS &&
    sim.status === 'running' &&
    sim.ghostClock < settleClock;
    i += 1
  ) {
    stepSimulation(sim, INPUT_NONE);
  }
  if (sim.status !== 'running') return false;
  const holdsSwitch = Object.values(sim.activeSwitches).some(Boolean);
  const baitsSentinel = sim.sentinels.some((s) => s.distractedByGhost);
  return holdsSwitch || baitsSentinel || sim.keyCollected;
};

export const calculateStars = (
  level: LevelDef,
  attempts: number,
  timeMs: number
): number => {
  if (attempts <= level.parAttempts && timeMs <= level.parTimeMs) {
    return 3;
  }
  if (attempts <= level.parAttempts + 1) {
    return 2;
  }
  return 1;
};
