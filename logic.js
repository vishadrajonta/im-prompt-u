// Page logic with no DOM code, so node tests can import it.

// With no questions, the page builds the prompt right away.
export function shouldBuildNow(questions) {
  return questions.length === 0;
}

// picks[id] = { choice, other, skip }. "Other" text wins over a chosen option.
// Skipped and unanswered questions are not sent.
export function answersToSend(questions, picks) {
  const answers = [];
  for (const q of questions) {
    const pick = picks[q.id] || {};
    const answer = (pick.other || '').trim() || pick.choice || '';
    if (pick.skip || !answer) continue;
    answers.push({ section: q.section, question: q.question, answer });
  }
  return answers;
}
