# Prompt Improver

A website that turns a rough prompt into a better one with the xAI API (Grok).
Plain HTML, CSS and JavaScript. No framework, no build step, no npm packages.

## Run it on this Mac

```
cd "~/Desktop/SCHOOL/FALL 26/WEB/prompt-improver"
node dev-server.js
```

Then open http://localhost:3000.

`dev-server.js` stands in for `vercel dev`. It serves the page, runs the files in `/api`
with a Vercel-style `(req, res)`, and reads `.env.local`.

## Secrets

`.env.local` holds `XAI_API_KEY` and `SITE_PASSCODE`. Git ignores it.
`./setup-key.sh` copies the xAI key that FloatNote keeps in the Keychain into `.env.local`
without printing it.

## Tests

```
node --test test/*.test.js
```

The tests replace `lib/xai.js` with a fake, so they never call xAI.

## Files

- `index.html`, `style.css`, `app.js`: the page
- `diff.js`: word-level diff, no page code
- `logic.js`: page logic with no DOM code (which answers to send, Pro groups)
- `api/rewrite.js`: Basic, Standard and Pro rewrites
- `api/run.js`: side-by-side test, sends one prompt to the main model with no system message
- `stats.js`: test order and teaching stats, no page code
- `api/questions.js`: Standard questions (fast model, up to 3) and the Pro interview (main model, up to 10)
- `lib/xai.js`: the only code that calls xAI
- `lib/config.js`: `FAST_MODEL` and `MAIN_MODEL`
- `lib/files.js`: reads `/prompts` and `/examples` files from the project folder
- `lib/checks.js`: passcode and length checks that every function shares
- `lib/sections.js`: the section ids (goal, audience, …, plus the Pro-only ones)
- `lib/check-numbers.js`: lists numbers in a Pro spec that are not in the prompt or answers
- `examples/pro-example.txt`: the FloatNote F1 spec, a style example for Pro
- `prompts/*.md`: the instructions sent to Grok
- `vercel.json`: ships `/prompts` and `/examples` with each function (`includeFiles`), `maxDuration` 300 s
