// Every question and every note gets one section id from this list.
export const SECTIONS = {
  goal: 'What the result is for',
  audience: 'Who will read or use the result',
  context: 'Facts that the model cannot guess',
  requirements: 'Specific details, numbers and names',
  limits: 'What not to do or change',
  format: 'The shape and length of the result',
  example: 'A sample of a good result',
  checks: 'How to tell that the result is good',
};

// Only Pro and Rage Prompt use these.
export const PRO_SECTIONS = {
  rules: 'How the model must work: what to read first, when to stop and ask',
  before: 'What the model must find out before it starts',
  errors: 'What to do when something fails',
  report: 'What the model must tell the user at the end',
  next: 'Later work to prepare for now',
};

export function sectionsFor(tier) {
  return tier === 'pro' || tier === 'rage' ? { ...SECTIONS, ...PRO_SECTIONS } : SECTIONS;
}

// The section list as text, for the end of a system message.
export function sectionsText(tier) {
  const lines = Object.entries(sectionsFor(tier)).map(([id, meaning]) => `- ${id}: ${meaning}`);
  return 'SECTION IDS\n' + lines.join('\n');
}
