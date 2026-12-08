// The two models the site uses. Change them here only.
// FAST_MODEL: fast and low cost (no reasoning step). Basic and Standard.
export const FAST_MODEL = 'grok-4.20-0309-non-reasoning';
// MAIN_MODEL: the strongest general model. Pro.
export const MAIN_MODEL = 'grok-4.7';

export const MAX_PROMPT = 20000;

// Pro speed settings. grok-4.7 reasons at "high" by default, which made Pro slow.
// "low" keeps MAIN_MODEL for Pro (as the P1 brief says) but thinks less.
export const PRO_EFFORT = 'low';

// Each Pro call gives up after this time and the page shows a friendly error.
// 25 s + 35 s keeps the whole Pro flow (questions + spec) near one minute.
export const PRO_QUESTIONS_TIMEOUT_MS = 25000;
export const PRO_SPEC_TIMEOUT_MS = 35000;

// Longest Pro answer, including reasoning tokens.
export const PRO_QUESTIONS_MAX_TOKENS = 4000;
export const PRO_SPEC_MAX_TOKENS = 3000;
