export type RiotFlair = {
  text: string;
  backgroundColor: string;
  textColor: 'light' | 'dark';
};

const FLAIR_MAX = 64;

/**
 * Reddit user flair earned by playing: streak first ("⏳ 7-Day Riot"), then
 * total verified clears. Colour escalates with the streak.
 */
export const computeRiotFlair = (
  streak: number,
  clears: number
): RiotFlair | null => {
  const parts: string[] = [];
  if (streak >= 2) parts.push(`⏳ ${streak}-Day Riot`);
  if (clears > 0) parts.push(`🏁 ${clears} Clear${clears === 1 ? '' : 's'}`);
  if (parts.length === 0) return null;

  let backgroundColor = '#0f766e';
  let textColor: 'light' | 'dark' = 'light';
  if (streak >= 30) {
    backgroundColor = '#ffbe0b';
    textColor = 'dark';
  } else if (streak >= 7) {
    backgroundColor = '#d6246e';
  } else if (streak >= 3) {
    backgroundColor = '#7b2cbf';
  }
  return {
    text: parts.join(' · ').slice(0, FLAIR_MAX),
    backgroundColor,
    textColor,
  };
};

/** True when the text looks like flair this app wrote, so it is safe to replace. */
export const isRiotFlairText = (text: string): boolean =>
  /^(⏳ \d+-Day Riot|🏁 \d+ Clears?)/u.test(text);
