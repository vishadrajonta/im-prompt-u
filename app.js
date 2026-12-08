import { diffWords } from './diff.js';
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

// POST to one of the /api functions. Asks for the passcode again on a 401.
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
  const data = await res.json().catch(() => ({}));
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

function showResult(original, data, meta) {
  resultText = data.prompt;
  const output = $('output');
  const pro = Array.isArray(data.open); // only Pro results have open gaps
  output.classList.toggle('spec', pro);
  if (pro) output.textContent = data.prompt; // no diff marks for Pro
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

  // Pro: numbers that are not in the prompt or answers, and skipped gaps
  const invented = data.invented || [];
  $('invented').textContent = `These numbers are not in your prompt or answers: ${invented.join(', ')}`;
  $('invented').hidden = invented.length === 0;
  $('open').replaceChildren(...(data.open || []).map((line) => Object.assign(document.createElement('li'), { textContent: line })));
  $('open-box').hidden = !data.open?.length;

  $('result').hidden = false;
}

function tag(text) {
  return Object.assign(document.createElement('span'), { className: 'tag', textContent: text });
}

// ---- tier switch: Basic | Standard | Pro ----
let tier = localStorage.getItem('pi.tier') || 'basic';
const tierButtons = document.querySelectorAll('.tier');

function setTier(next) {
  tier = next;
  localStorage.setItem('pi.tier', tier);
  tierButtons.forEach((b) => b.setAttribute('aria-checked', b.dataset.tier === tier));
  $('build').textContent = buildLabel();
}

const buildLabel = () => (tier === 'pro' ? 'Build spec' : 'Build prompt');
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
  if (run.tier === 'pro') {
    // one heading for each section
    for (const [section, questions] of groupBySection(run.questions)) {
      const title = Object.assign(document.createElement('h3'), { className: 'group-title', textContent: section });
      title.append(Object.assign(document.createElement('small'), { textContent: SECTION_NAMES[section] || '' }));
      list.append(title, ...questions.map(proQuestionCard));
    }
  } else {
    list.append(...run.questions.map(questionCard));
  }
  $('questions-title').textContent = run.tier === 'pro' ? 'Interview' : 'A few questions';
  $('questions-hint').textContent = run.tier === 'pro' ? 'Answer, let the model decide, or skip' : 'Tap an answer, type your own, or skip';
  $('questions').hidden = false;
}

function optionChips(q, onPick) {
  const chips = document.createElement('div');
  chips.className = 'chips';
  q.options.forEach((option, i) => {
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
    if (tier === 'basic') {
      const data = await callApi('/api/rewrite', { prompt, tier: 'basic' });
      showResult(prompt, data, `${data.seconds.toFixed(1)} s`);
    } else {
      $('result').hidden = true;
      const data = await withTimer(improveBtn, 'Improving…', tier === 'pro', () => callApi('/api/questions', { prompt, tier }));
      run = { prompt, tier, questions: data.questions, picks: {}, questionSeconds: data.seconds };
      if (shouldBuildNow(run.questions)) await build();
      else renderQuestions();
    }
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
    const pro = run.tier === 'pro';
    const answers = pro ? proAnswersToSend(run.questions, run.picks) : answersToSend(run.questions, run.picks);
    const data = await withTimer(buildBtn, 'Building…', pro, () => callApi('/api/rewrite', { prompt: run.prompt, tier: run.tier, answers }));
    let meta = `Questions ${run.questionSeconds.toFixed(1)} s · Build ${data.seconds.toFixed(1)} s`;
    if (pro) meta += ` · ${data.tokens.toLocaleString('en-US')} tokens`;
    showResult(run.prompt, data, meta);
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
