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

// Pro: picks[id] = { choice, text, skip, decide }.
// "Let the model decide" sends decide: true and no answer text.
export function proAnswersToSend(questions, picks) {
  const answers = [];
  for (const q of questions) {
    const pick = picks[q.id] || {};
    if (pick.skip) continue;
    if (pick.decide) {
      answers.push({ section: q.section, question: q.question, answer: '', decide: true });
      continue;
    }
    const answer = (pick.text || '').trim() || pick.choice || '';
    if (answer) answers.push({ section: q.section, question: q.question, answer, decide: false });
  }
  return answers;
}

// Pro shows the questions in groups, one group for each section, in first-asked order.
export function groupBySection(questions) {
  const groups = new Map();
  for (const q of questions) {
    if (!groups.has(q.section)) groups.set(q.section, []);
    groups.get(q.section).push(q);
  }
  return groups;
}
