import { isActorOnSwitch, type SimulationState } from './simulation';

export const TUTORIAL_LEVEL_ID = 'clocktower-tutorial';

/**
 * The guided first run forces the one idea that makes the game click:
 * stand on the switch, record (R), then watch your clone hold it for you.
 */
export type TutorialStep =
  'reach-switch' | 'record' | 'watch-clone' | 'escape' | 'done';

/** Id of the switch the live player is standing on, if any (same rule as the engine). */
export const playerSwitchId = (sim: SimulationState): string | null =>
  sim.level.switches.find((sw) => isActorOnSwitch(sim.player, sw))?.id ?? null;

export const nextTutorialStep = (
  step: TutorialStep,
  sim: SimulationState,
  cloneCount: number
): TutorialStep => {
  if (step === 'done' || sim.status === 'escaped') return 'done';
  if (cloneCount === 0) {
    return playerSwitchId(sim) ? 'record' : 'reach-switch';
  }
  return sim.exitUnlocked ? 'escape' : 'watch-clone';
};

export const canRecordInTutorial = (step: TutorialStep): boolean =>
  step === 'record';

export const TUTORIAL_COPY: Record<
  TutorialStep,
  { kicker: string; title: string; body: string }
> = {
  'reach-switch': {
    kicker: 'Step 1 of 3',
    title: 'Run to the golden switch',
    body: 'Hop across the slab and stand on the glowing plate.',
  },
  record: {
    kicker: 'Step 2 of 3',
    title: 'Now press R',
    body: 'You can’t hold the switch and reach the portal at once. Record this run as a clone.',
  },
  'watch-clone': {
    kicker: 'Step 3 of 3',
    title: 'That’s your clone',
    body: 'It replays your last run and parks on the switch. Head for the portal.',
  },
  escape: {
    kicker: 'Step 3 of 3',
    title: 'Your clone is holding it. Go!',
    body: 'The portal is open while your clone stands on the switch.',
  },
  done: {
    kicker: 'Tutorial complete',
    title: 'You teamed up with yourself',
    body: 'Every chamber is a puzzle for you and your past runs.',
  },
};
