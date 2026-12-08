import { readText } from './files.js';

// The user's prompting notes, wrapped in labeled tags with a warning,
// so the model uses them as guidance and does not copy them into the result.
export function notesBlock() {
  const label = readText('prompts', 'prompting-notes-label.md').trim();
  const notes = readText('prompts', 'notes.md').trim();
  return `${label}\n<prompting_notes>\n${notes}\n</prompting_notes>`;
}

export function notesText() {
  return readText('prompts', 'notes.md');
}
