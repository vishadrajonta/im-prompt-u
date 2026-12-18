// Side-by-side test order and teaching stats. No DOM code, so node tests can import it.

export const MAX_RECORDS = 500;

// true when the improved prompt is shown as A
export function improvedIsA(random = Math.random) {
  return random() < 0.5;
}

// Add a record and keep the last 500. The oldest goes first.
export function addRecord(records, record) {
  const next = [...records, record];
  return next.slice(-MAX_RECORDS);
}

// For each section: how many of the last 10 Standard/Pro/Rage Prompt runs covered it, and of the 10 before.
export function sectionCounts(records, sectionIds) {
  const runs = records.filter((r) => ['standard', 'pro', 'rage'].includes(r.tier));
  const last = runs.slice(-10);
  const before = runs.slice(-20, -10);
  const count = (list, id) => list.filter((r) => (r.covered || []).includes(id)).length;
  return sectionIds.map((id) => ({
    section: id,
    last: count(last, id), lastOf: last.length,
    before: count(before, id), beforeOf: before.length,
  }));
}

// For each tier: how many tests the improved prompt won, lost or tied.
export function tierResults(records) {
  const out = {};
  for (const tier of ['standard', 'pro', 'rage']) {
    const tests = records.filter((r) => r.tier === tier && r.test);
    out[tier] = {
      won: tests.filter((r) => r.test === 'won').length,
      lost: tests.filter((r) => r.test === 'lost').length,
      same: tests.filter((r) => r.test === 'same').length,
    };
  }
  return out;
}

// "A is better" etc. becomes won / lost / same for the improved prompt.
export function testResult(choice, improvedA) {
  if (choice === 'same') return 'same';
  return (choice === 'A') === improvedA ? 'won' : 'lost';
}
