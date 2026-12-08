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

// The section list as text, for the end of a system message.
export function sectionsText() {
  const lines = Object.entries(SECTIONS).map(([id, meaning]) => `- ${id}: ${meaning}`);
  return 'SECTION IDS\n' + lines.join('\n');
}
