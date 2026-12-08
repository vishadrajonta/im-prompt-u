import { diffWords } from './diff.js';
import { shouldBuildNow, answersToSend } from './logic.js';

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
  showDiff(original, data.prompt);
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
  $('result').hidden = false;
}

function tag(text) {
  return Object.assign(document.createElement('span'), { className: 'tag', textContent: text });
}

// ---- tier switch: Basic | Standard ----
let tier = localStorage.getItem('pi.tier') || 'basic';
const tierButtons = document.querySelectorAll('.tier');

function setTier(next) {
  tier = next;
  localStorage.setItem('pi.tier', tier);
  tierButtons.forEach((b) => b.setAttribute('aria-checked', b.dataset.tier === tier));
}
tierButtons.forEach((b) => b.addEventListener('click', () => setTier(b.dataset.tier)));
setTier(tier);

// ---- questions (Standard) ----
let run = null; // { prompt, questions, picks, questionSeconds }

function renderQuestions() {
  const list = $('question-list');
  list.replaceChildren();
  for (const q of run.questions) {
    list.append(questionCard(q));
  }
  $('questions').hidden = false;
}

function questionCard(q) {
  const pick = (run.picks[q.id] = { choice: null, other: '', skip: false });
  const card = document.createElement('div');
  card.className = 'question';
  card.append(tag(q.section), Object.assign(document.createElement('p'), { textContent: q.question }));

  // options as lettered chips: A, B, C, D
  const chips = document.createElement('div');
  chips.className = 'chips';
  q.options.forEach((option, i) => {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.innerHTML = `<span class="letter">${'ABCDE'[i]}</span>`;
    chip.append(option);
    chip.addEventListener('click', () => {
      pick.choice = pick.choice === option ? null : option;
      pick.other = '';
      other.value = '';
      update();
    });
    chips.append(chip);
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
      const data = await callApi('/api/questions', { prompt, tier });
      run = { prompt, questions: data.questions, picks: {}, questionSeconds: data.seconds };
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
  setBusy(buildBtn, 'Building…', 'Build prompt', true);
  try {
    const answers = answersToSend(run.questions, run.picks);
    const data = await callApi('/api/rewrite', { prompt: run.prompt, tier: 'standard', answers });
    showResult(run.prompt, data, `Questions ${run.questionSeconds.toFixed(1)} s · Build ${data.seconds.toFixed(1)} s`);
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(buildBtn, 'Building…', 'Build prompt', false);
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
