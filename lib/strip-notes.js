// Removes sentences from a result that repeat a sentence of prompts/notes.md.
// Comparison ignores case, whitespace, punctuation, list numbers ("1.") and a trailing "s"
// ("Say" copied from "A good prompt says ...").

function normalize(sentence) {
  return sentence
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => word.replace(/s$/, ''))
    .join(' ');
}

// Sentences of the notes, without the markdown title line or list numbers.
export function noteSentences(notes) {
  return notes
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .flatMap((line) => splitSentences(line.replace(/^\s*\d+[.)]\s+/, '')))
    .map(normalize)
    .filter((s) => s.split(' ').length >= 3);
}

function splitSentences(text) {
  return text.match(/[^.!?]+[.!?]*\s*/g) || [];
}

// True when the sentence is a notes sentence, or a shortened copy of one.
function isNoteCopy(sentence, notes) {
  const s = normalize(sentence);
  if (s.split(' ').length < 3) return false;
  return notes.some((n) => n === s || n.endsWith(' ' + s));
}

// Works line by line, so Pro specs keep their line breaks.
export function stripNotes(text, notesTextValue) {
  const notes = noteSentences(notesTextValue);
  const lines = [];
  for (const line of text.split('\n')) {
    // a list number at the start of the line is kept unless the whole line is removed
    const listNumber = line.match(/^\s*\d+[.)]\s+/)?.[0] || '';
    const sentences = splitSentences(line.slice(listNumber.length));
    const kept = sentences.filter((sentence) => !isNoteCopy(sentence, notes));
    if (sentences.length && !kept.length) continue; // every sentence was a notes copy
    lines.push((listNumber + kept.join('')).trimEnd());
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
