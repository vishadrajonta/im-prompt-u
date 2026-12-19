// The two models the site uses. Change them here only.
// FAST_MODEL: fast and low cost (no reasoning step). Standard.
export const FAST_MODEL = 'grok-4.20-0309-non-reasoning';
// MAIN_MODEL: the strongest general model. Pro and Rage Prompt.
export const MAIN_MODEL = 'grok-4.7';

export const MAX_PROMPT = 20000;

// Rage Prompt uses the same 2-minute limit as Pro.
// Each Pro call is stopped after 2 minutes, and the page says to try again.
// The note on the page says "Pro can take up to 2 minutes."
export const PRO_QUESTIONS_TIMEOUT_MS = 120000;
export const PRO_SPEC_TIMEOUT_MS = 120000;
