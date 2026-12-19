import { diffWords } from './diff.js';
import { improvedIsA, addRecord, sectionCounts, tierResults, testResult } from './stats.js';
import { shouldBuildNow, answersToSend, proAnswersToSend, groupBySection } from './logic.js';

const $ = (id) => document.getElementById(id);
const promptBox = $('prompt');
const improveBtn = $('improve');
const errorBox = $('error');

// keep the text box content after a reload
promptBox.value = localStorage.getItem('pi.prompt') || '';
promptBox.addEventListener('input', () => localStorage.setItem('pi.prompt', promptBox.value));

// ---- passcode ----
function askPasscode(note) {
  return new Promise((resolve) => {
    const dialog = $('passcode-dialog');
    $('passcode-note').textContent = note || 'The site asks once and saves it in this browser.';
    $('passcode-input').value = '';
    dialog.showModal();
    dialog.addEventListener('close', () => {
      localStorage.setItem('pi.passcode', $('passcode-input').value);
      resolve();
    }, { once: true });
  });
}

// The API call flow: every request to /api sends the saved passcode in the x-passcode header.
// If the server answers 401 (missing or wrong passcode), ask again and repeat the request.
async function callApi(path, body) {
  if (!localStorage.getItem('pi.passcode')) await askPasscode();
  const start = performance.now();
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-passcode': localStorage.getItem('pi.passcode') },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    await askPasscode('That passcode is wrong. Try again.');
    return callApi(path, body);
  }
  // a reply that is not JSON (for example an HTML error page) becomes a clear message
  const data = await res.json().catch(() => null);
  if (data === null || typeof data !== 'object') {
    if (res.ok) throw new Error('The server sent an unreadable reply. Try again.');
    throw new Error(`Request failed (${res.status}). Try again.`);
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  data.seconds = (performance.now() - start) / 1000;
  return data;
}

// ---- showing results ----
function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = !message;
}

function setBusy(button, busyText, idleText, busy) {
  button.disabled = busy;
  button.textContent = busy ? busyText : idleText;
}

let resultText = '';

// green for added words, red with a line for removed words
function showDiff(before, after) {
  const output = $('output');
  output.replaceChildren();
  for (const part of diffWords(before, after)) {
    if (part.type === 'same') output.append(part.text);
    else if (part.type === 'add') output.append(Object.assign(document.createElement('ins'), { textContent: part.text }));
    else if (part.text.trim()) output.append(Object.assign(document.createElement('del'), { textContent: part.text }));
  }
}

let current = null; // { tier, original, improved, recordId }

function showResult(original, data, meta) {
  resultText = data.prompt;
  // Pro and Rage Prompt return open gaps (an array); Standard does not
  const isSpec = Array.isArray(data.open);
  // remember this result for the side-by-side test and its stats record
  current = { tier: run.tier, original, improved: data.prompt, recordId: null };
  $('test-box').hidden = true;
  const output = $('output');
  output.classList.toggle('spec', isSpec);
  $('result-title').textContent = isSpec ? 'Spec' : 'Improved prompt';
  if (isSpec) output.textContent = data.prompt; // specs show plain text, no diff marks
  else showDiff(original, data.prompt);
  $('meta').textContent = meta;

  // one line for each addition (Standard)
  const notes = $('notes');
  notes.replaceChildren();
  for (const item of data.added || []) {
    const li = document.createElement('li');
    li.append(tag(item.section), item.note);
    notes.append(li);
  }
  notes.hidden = !data.added?.length;

  // Pro and Rage Prompt: gaps the spec left open
  $('open').replaceChildren(...(data.open || []).map((line) => Object.assign(document.createElement('li'), { textContent: line })));
  $('open-box').hidden = !data.open?.length;

  $('result').hidden = false;
}

function tag(text) {
  return Object.assign(document.createElement('span'), { className: 'tag', textContent: text });
}

// ---- tier switch: Standard | Pro | Rage Prompt ----
let tier = localStorage.getItem('pi.tier');
if (!['standard', 'pro', 'rage'].includes(tier)) tier = 'standard'; // any other saved value, like the old "basic", becomes Standard
const tierButtons = document.querySelectorAll('.tier');

function setTier(next) {
  tier = next;
  localStorage.setItem('pi.tier', tier);
  tierButtons.forEach((b) => b.setAttribute('aria-checked', b.dataset.tier === tier));
  $('build').textContent = buildLabel();
  // the note shows only when Pro or Rage Prompt is selected
  const note = WAIT_NOTES[tier] || '';
  for (const id of ['wait-note', 'build-wait-note']) {
    $(id).textContent = note;
    $(id).hidden = !note;
  }
}

// Pro and Rage Prompt use the main model, which is slower
const isSlow = (t) => t === 'pro' || t === 'rage';
const WAIT_NOTES = { pro: 'Pro can take up to 2 minutes.', rage: 'Rage Prompt writes a very long spec. It can take up to 2 minutes.' };

const buildLabel = () => (isSlow(tier) ? 'Build spec' : 'Build prompt');
tierButtons.forEach((b) => b.addEventListener('click', () => setTier(b.dataset.tier)));
setTier(tier);

// ---- questions (Standard) ----
let run = null; // { prompt, questions, picks, questionSeconds }

const SECTION_NAMES = {
  goal: 'What the result is for', audience: 'Who will read or use it', context: 'Facts the model cannot guess',
  requirements: 'Details, numbers and names', limits: 'What not to do', format: 'Shape and length',
  example: 'A sample of a good result', checks: 'How to tell it is good', rules: 'How the model must work',
  before: 'What to find out first', errors: 'When something fails', report: 'What to tell you at the end',
  next: 'Later work to prepare for',
};

function renderQuestions() {
  const list = $('question-list');
  list.replaceChildren();
  if (isSlow(run.tier)) {
    // one heading for each section
    for (const [section, questions] of groupBySection(run.questions)) {
      const title = Object.assign(document.createElement('h3'), { className: 'group-title', textContent: section });
      title.append(Object.assign(document.createElement('small'), { textContent: SECTION_NAMES[section] || '' }));
      list.append(title, ...questions.map(proQuestionCard));
    }
  } else {
    list.append(...run.questions.map(questionCard));
  }
  $('questions-title').textContent = isSlow(run.tier) ? 'Interview' : 'A few questions';
  $('questions-hint').textContent = isSlow(run.tier) ? 'Answer, let the model decide, or skip' : 'Tap an answer, type your own, or skip';
  $('questions').hidden = false;
}

function optionChips(q, onPick) {
  const chips = document.createElement('div');
  chips.className = 'chips';
  (Array.isArray(q.options) ? q.options : []).forEach((option, i) => {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.innerHTML = `<span class="letter">${'ABCDE'[i]}</span>`;
    chip.append(option);
    chip.addEventListener('click', () => onPick(option));
    chips.append(chip);
  });
  return chips;
}

// Pro question: optional chips, a text field, "Let the model decide" and "Skip"
function proQuestionCard(q) {
  const pick = (run.picks[q.id] = { choice: null, text: '', skip: false, decide: false });
  const card = document.createElement('div');
  card.className = 'question';
  card.append(Object.assign(document.createElement('p'), { textContent: q.question }));

  const chips = optionChips(q, (option) => {
    pick.choice = pick.choice === option ? null : option;
    pick.text = '';
    pick.decide = false;
    field.value = '';
    update();
  });

  const row = document.createElement('div');
  row.className = 'question-row';
  const field = Object.assign(document.createElement('input'), { type: 'text', placeholder: q.options.length ? 'Or type your answer…' : 'Your answer…' });
  field.addEventListener('input', () => { pick.text = field.value; pick.choice = null; pick.decide = false; update(); });
  const decide = Object.assign(document.createElement('button'), { className: 'ghost decide', textContent: 'Let the model decide' });
  decide.addEventListener('click', () => { pick.decide = !pick.decide; pick.skip = false; update(); });
  const skip = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Skip' });
  skip.addEventListener('click', () => { pick.skip = !pick.skip; pick.decide = false; update(); });
  row.append(field, decide, skip);

  function update() {
    chips.querySelectorAll('.chip').forEach((c, i) => c.classList.toggle('on', q.options[i] === pick.choice));
    decide.classList.toggle('on', pick.decide);
    skip.classList.toggle('on', pick.skip);
    card.classList.toggle('skipped', pick.skip);
    card.classList.toggle('decided', pick.decide);
  }

  if (q.options.length) card.append(chips);
  card.append(row);
  return card;
}

function questionCard(q) {
  const pick = (run.picks[q.id] = { choice: null, other: '', skip: false });
  const card = document.createElement('div');
  card.className = 'question';
  card.append(tag(q.section), Object.assign(document.createElement('p'), { textContent: q.question }));

  // options as lettered chips: A, B, C, D
  const chips = optionChips(q, (option) => {
    pick.choice = pick.choice === option ? null : option;
    pick.other = '';
    other.value = '';
    update();
  });

  const row = document.createElement('div');
  row.className = 'question-row';
  const other = Object.assign(document.createElement('input'), { type: 'text', placeholder: 'Other…' });
  other.addEventListener('input', () => { pick.other = other.value; pick.choice = null; update(); });
  const skip = Object.assign(document.createElement('button'), { className: 'ghost', textContent: 'Skip' });
  skip.addEventListener('click', () => { pick.skip = !pick.skip; update(); });
  row.append(other, skip);

  function update() {
    chips.querySelectorAll('.chip').forEach((c, i) => c.classList.toggle('on', q.options[i] === pick.choice));
    skip.classList.toggle('on', pick.skip);
    card.classList.toggle('skipped', pick.skip);
  }

  card.append(chips, row);
  return card;
}

// ---- Improve and Build ----
async function improve() {
  const prompt = promptBox.value;
  if (!prompt.trim() || improveBtn.disabled) return;
  showError('');
  $('questions').hidden = true;
  setBusy(improveBtn, 'Improving…', 'Improve', true);
  try {
    // Standard, Pro and Rage Prompt all start with questions
    $('result').hidden = true;
    const data = await withTimer(improveBtn, 'Improving…', isSlow(tier), () => callApi('/api/questions', { prompt, tier }));
    // keep only questions with text, and make sure options is always a list
    const list = Array.isArray(data.questions) ? data.questions : [];
    run = { prompt, tier, questions: list.filter((q) => q && typeof q.question === 'string').map((q) => ({ ...q, options: Array.isArray(q.options) ? q.options : [] })), covered: data.covered || [], picks: {}, questionSeconds: data.seconds };
    if (shouldBuildNow(run.questions)) await build();
    else renderQuestions();
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(improveBtn, 'Improving…', 'Improve', false);
  }
}

async function build() {
  const buildBtn = $('build');
  if (!run || buildBtn.disabled) return;
  showError('');
  setBusy(buildBtn, 'Building…', buildLabel(), true);
  try {
    const pro = isSlow(run.tier); // Pro or Rage Prompt
    const answers = pro ? proAnswersToSend(run.questions, run.picks) : answersToSend(run.questions, run.picks);
    const data = await withTimer(buildBtn, 'Building…', pro, () => callApi('/api/rewrite', { prompt: run.prompt, tier: run.tier, answers }));
    let meta = `Questions ${run.questionSeconds.toFixed(1)} s · Build ${data.seconds.toFixed(1)} s`;
    if (pro && typeof data.tokens === 'number') meta += ` · ${data.tokens.toLocaleString('en-US')} tokens`;
    // Rage Prompt fell back to a spec built on the site, because the AI models did not answer
    if (data.fallback === 'local') meta += ' · built on the site (the AI did not answer)';
    showResult(run.prompt, data, meta);
    current.recordId = saveRecord({
      tier: run.tier,
      covered: run.covered,
      asked: run.questions.map((q) => q.section),
      answered: answers.map((a) => a.section),
    });
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(buildBtn, 'Building…', buildLabel(), false);
  }
}

// Pro calls are slow, so the button counts the seconds: "Building… 12 s"
async function withTimer(button, text, on, work) {
  if (!on) return work();
  const start = Date.now();
  const tick = setInterval(() => (button.textContent = `${text} ${Math.round((Date.now() - start) / 1000)} s`), 250);
  try {
    return await work();
  } finally {
    clearInterval(tick);
  }
}

improveBtn.addEventListener('click', improve);
$('build').addEventListener('click', build);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
  if (!$('questions').hidden) build();
  else improve();
});

$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(resultText);
  $('copy').textContent = 'Copied';
  setTimeout(() => ($('copy').textContent = 'Copy'), 1200);
});

// ---- records (localStorage, last 500) ----
const loadRecords = () => JSON.parse(localStorage.getItem('pi.records') || '[]');
const saveRecords = (records) => localStorage.setItem('pi.records', JSON.stringify(records));

function saveRecord(fields) {
  const record = { date: new Date().toISOString(), test: null, ...fields };
  saveRecords(addRecord(loadRecords(), record));
  return record.date;
}

// ---- side-by-side test ----
async function runTest() {
  if (!current) return;
  const improvedA = improvedIsA();
  const [a, b] = improvedA ? [current.improved, current.original] : [current.original, current.improved];
  current.improvedA = improvedA;

  $('test-box').hidden = false;
  $('test').disabled = true;
  $('test-status').textContent = 'Running both prompts…';
  for (const side of ['a', 'b']) { $(`out-${side}`).textContent = ''; $(`meta-${side}`).textContent = ''; $(`label-${side}`).textContent = ''; }
  document.querySelectorAll('#choices button').forEach((btn) => { btn.disabled = true; btn.classList.remove('on'); });

  try {
    // two requests at the same time
    const [ra, rb] = await Promise.all([callApi('/api/run', { prompt: a }), callApi('/api/run', { prompt: b })]);
    for (const [side, r] of [['a', ra], ['b', rb]]) {
      $(`out-${side}`).textContent = r.output;
      $(`meta-${side}`).textContent = `${(r.ms / 1000).toFixed(1)} s · ${r.tokens.toLocaleString('en-US')} tokens`;
    }
    $('test-status').textContent = 'Which output is better?';
    document.querySelectorAll('#choices button').forEach((btn) => (btn.disabled = false));
  } catch (err) {
    $('test-status').textContent = '';
    showError(err.message);
  } finally {
    $('test').disabled = false;
  }
}

function choose(choice, button) {
  const result = testResult(choice, current.improvedA);
  if (!current.recordId) current.recordId = saveRecord({ tier: current.tier, covered: [], asked: [], answered: [] });
  saveRecords(loadRecords().map((r) => (r.date === current.recordId ? { ...r, test: result } : r)));

  // reveal which output came from which prompt
  $('label-a').textContent = current.improvedA ? 'Improved prompt' : 'Original prompt';
  $('label-b').textContent = current.improvedA ? 'Original prompt' : 'Improved prompt';
  $('test-status').textContent = { won: 'The improved prompt won.', lost: 'The original prompt won.', same: 'About the same.' }[result];
  document.querySelectorAll('#choices button').forEach((btn) => { btn.disabled = true; btn.classList.toggle('on', btn === button); });
}

$('test').addEventListener('click', runTest);
document.querySelectorAll('#choices button').forEach((btn) => btn.addEventListener('click', () => choose(btn.dataset.choice, btn)));

// ---- "Your prompting" panel ----
$('open-stats').addEventListener('click', () => {
  const records = loadRecords();
  $('section-stats').replaceChildren(...sectionCounts(records, Object.keys(SECTION_NAMES)).map((c) => {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('span'), { textContent: c.section }),
      Object.assign(document.createElement('span'), { textContent: `${c.last} of ${c.lastOf} (before: ${c.before} of ${c.beforeOf})` }));
    return li;
  }));
  const results = tierResults(records);
  $('tier-stats').replaceChildren(...Object.entries(results).map(([tierName, r]) => {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('span'), { textContent: tierName }),
      Object.assign(document.createElement('span'), { textContent: `won ${r.won}, lost ${r.lost}, same ${r.same}` }));
    return li;
  }));
  $('stats-dialog').showModal();
});

$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(loadRecords(), null, 2)], { type: 'application/json' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'im-prompt-u-records.json' });
  link.click();
  URL.revokeObjectURL(link.href);
});
