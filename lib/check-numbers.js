// Lists each number in the spec that is not in the prompt or the answers.
// List numbers at the start of a line ("1. ", "2) ") are ignored.

function numbersIn(text) {
  return (text.match(/\d+(?:[.,]\d+)*/g) || []).map((n) => n.replace(/,/g, ''));
}

export function checkNumbers(spec, sources) {
  const known = new Set(numbersIn(sources.join('\n')));
  const invented = [];
  for (const line of spec.split('\n')) {
    const body = line.replace(/^\s*\d+[.)]\s+/, '');
    for (const n of numbersIn(body)) {
      if (!known.has(n) && !invented.includes(n)) invented.push(n);
    }
  }
  return invented;
}
