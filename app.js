import { diffWords } from './diff.js';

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
  $('result').hidden = false;
}

// ---- Improve ----
async function improve() {
  const prompt = promptBox.value;
  if (!prompt.trim() || improveBtn.disabled) return;
  showError('');
  setBusy(improveBtn, 'Improving…', 'Improve', true);
  try {
    const data = await callApi('/api/rewrite', { prompt, tier: 'basic' });
    showResult(prompt, data, `${data.seconds.toFixed(1)} s`);
  } catch (err) {
    showError(err.message);
  } finally {
    setBusy(improveBtn, 'Improving…', 'Improve', false);
  }
}

improveBtn.addEventListener('click', improve);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) improve();
});

$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(resultText);
  $('copy').textContent = 'Copied';
  setTimeout(() => ($('copy').textContent = 'Copy'), 1200);
});
