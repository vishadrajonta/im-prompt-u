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
- `api/rewrite.js`: the server function
- `lib/xai.js`: the only code that calls xAI
- `lib/config.js`: `FAST_MODEL` and `MAIN_MODEL`
- `lib/files.js`: reads `/prompts` files from the project folder
- `prompts/*.md`: the instructions sent to Grok
- `vercel.json`: ships `/prompts` with each function (`includeFiles`)
