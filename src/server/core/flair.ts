import { context, reddit } from '@devvit/web/server';
import type { PlayerProfile } from '../../shared/api';
import { computeRiotFlair, isRiotFlairText } from '../../shared/flair';

const readCurrentFlairText = async (rawUsername: string): Promise<string> => {
  const user = await reddit.getUserByUsername(rawUsername);
  if (!user) return '';
  const flair = await user.getUserFlairBySubreddit(context.subredditName);
  return flair?.flairText ?? '';
};

/** Flair someone picked themselves (or a mod gave them) is never overwritten. */
const isOursToReplace = (
  currentText: string,
  profile: PlayerProfile
): boolean =>
  currentText === '' ||
  currentText === profile.flairText ||
  isRiotFlairText(currentText);

/**
 * Sets "⏳ 7-Day Riot | 🏁 12 Clears"-style flair when it changed. Mutates
 * profile.flairText; the caller persists the profile. Needs the app account to
 * moderate the subreddit with flair permission, so failures are non-fatal.
 */
export const applyRiotFlair = async (
  rawUsername: string,
  profile: PlayerProfile
): Promise<string | null> => {
  if (profile.flairOptOut) return null;
  const flair = computeRiotFlair(profile.streak, profile.totalClears);
  if (!flair || flair.text === profile.flairText) return null;
  try {
    const currentText = await readCurrentFlairText(rawUsername);
    if (!isOursToReplace(currentText, profile)) return null;
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username: rawUsername,
      text: flair.text,
      backgroundColor: flair.backgroundColor,
      textColor: flair.textColor,
    });
    profile.flairText = flair.text;
    return flair.text;
  } catch (err) {
    console.warn(`Could not set flair for ${rawUsername}:`, err);
    return null;
  }
};

/** Removes flair this app set (used when a player opts out). */
export const removeRiotFlair = async (
  rawUsername: string,
  profile: PlayerProfile
): Promise<void> => {
  if (!profile.flairText) return;
  try {
    const currentText = await readCurrentFlairText(rawUsername);
    if (currentText === profile.flairText || isRiotFlairText(currentText)) {
      await reddit.removeUserFlair(context.subredditName, rawUsername);
    }
  } catch (err) {
    console.warn(`Could not remove flair for ${rawUsername}:`, err);
  }
  profile.flairText = '';
};
