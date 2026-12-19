# Im-prompt-u

A website that turns a rough prompt into a better one with the xAI API (Grok).
Web Advanced final project, Fall 2026. Built by Vishad Onta.

**Live site:** https://im-prompt-u-psi.vercel.app/ (not published yet)

**What it does:** you paste a rough prompt and pick one of three tiers:

- **Standard**: fast, 3 questions, then a clearer prompt.
- **Pro**: a longer interview (up to 10 questions) and a full spec. Can take up to 2 minutes.
- **Rage Prompt**: up to 6 questions, then a very long, structured spec in the spirit of "rage prompting":
  GOAL, REFERENCES, KEYWORDS BY AREA (dense, real technical terms grouped by area), REQUIREMENTS,
  FEEL AND QUALITY BAR, LIMITS, CHECKS (SHOW PROOF), REPORT and ASSUMPTIONS. Can take up to 2 minutes.
  It has automatic fallback protection, so it still returns a usable result if the AI misbehaves:
  messy or cut-off replies are recovered, a failed or slow main model is retried with the fast model,
  and if both models fail the site builds the questions or spec itself (the result line then says
  "built on the site").

Grok asks questions, then writes a clearer prompt. A **Test** button sends the old and the new prompt to Grok side by side.

---

## SETUP (for the instructor)

You need three things: Node, the code, and an xAI API key. The tests need no key and cost nothing.

### 1. Install Node
Node 20 or newer (built and tested on Node 26.13.0, npm 11). Check with:

    node -v

If you do not have it: https://nodejs.org (LTS), or `brew install node` on a Mac.
No global installs are needed. Gulp is installed inside the project.

### 2. Get the code and install the packages

    cd path/to/im-prompt-u
    npm install

### 3. Get an xAI API key
The site calls Grok through the xAI API. That needs a key, and the key needs a few dollars of credit.
(Without credit, the page loads but every request fails.)

1. Go to https://console.x.ai and sign in with your X account (or create an xAI account).
2. Create your team if it asks (the name can stay "Personal"). If it shows a plan screen, you can click **Skip**
   and add credit in step 5.
3. In the left menu open **API Keys** and click **Create API key**. Give it any name.
4. **Copy the key right away.** It starts with `xai-` and is shown only once.
5. Add credit: **Billing**, then **Purchase credits**. The minimum is $5. A few dollars is plenty for testing.
   Please leave **auto top-up off**, so nothing is charged after the credit runs out.
   (The console may look a little different from these steps; the names stay close.)

The key is private. Do not paste it into the code, an email, or a chat.

### 4. Put the key in a file called .env.local
Copy the example file, then open the copy in any text editor:

    cp .env.example .env.local

It has two lines. Fill them in:

    XAI_API_KEY=xai-your-key-here
    SITE_PASSCODE=any-word-you-choose

- `XAI_API_KEY` is the key from step 3.
- `SITE_PASSCODE` is a simple password that the site asks for once, so strangers cannot spend the credit.
  Choose any word. You will type the same word into the page the first time you use it.

`.env.local` is in `.gitignore`, so it is never committed. The key stays on the server and never reaches the browser.

### 5. Run it

    npm start

This is the class gulp workflow. It builds the CSS and JavaScript into `dist/`, starts the server, and opens
http://localhost:3000. It reloads the page when you change a file in `src/`. Stop it with Ctrl+C.

The page asks for the passcode once (the word from step 4). Then try this in the box and click **Improve**:

    plan a 3 day trip to montreal for me and two friends

Other commands:

| Command | What it does |
| --- | --- |
| `npm start` | build + run with live reload on http://localhost:3000 (same as `gulp`) |
| `npm run build` | build only (Sass to `dist/css`, ES6 modules to `dist/js`) |
| `npm run serve` | run the server without gulp (run `npm run build` once first) |
| `npm test` | run the 56 tests |

### 6. Run the tests

    npm test

All 56 should pass. The tests replace the xAI call with a fake one, so they never use the key and never cost anything.

---

## How the gulp setup works (class 11 style)

- `src/sass/main.scss` is compiled, minified and prefixed to `dist/css/main.css`.
- `src/js/app.js` (plus `diff.js`, `logic.js`, `stats.js`, which it imports as ES6 modules) is bundled by webpack and
  babel into one file, `dist/js/scripts.js`.
- `index.html` loads those two files from `dist/`.
- `dist/` and `node_modules/` are generated, so they are not in git. `npm install` and `npm start` recreate them.
- Two small differences from the class boilerplate:
  1. The gulpfile is `gulpfile.cjs` (not `.js`) and the webpack config is `webpack.config.cjs`. The project's
     `package.json` says `"type": "module"` because the `/api` functions use ES6 modules, and gulp's `require` style needs the `.cjs` name.
  2. The class gulpfile serves static files with browser-sync. This site also has `/api` functions, so gulp starts
     `dev-server.js` (port 3100) and browser-sync (port 3000) sits in front of it as a proxy. You still get live reload.
- The folder layout (`/api`, `/lib`, `/prompts` next to `index.html`) is the one Vercel expects, so it can be deployed as it is.

## Secrets

`.env.local` (or `.env`) holds `XAI_API_KEY` and `SITE_PASSCODE`. Git ignores both. `.env.example` is the empty template.
`setup-key.sh` is only a helper for the author's Mac (it copies a key from his Keychain). You can ignore it.

## Files

- `index.html`: the page
- `src/sass/main.scss`: the styles
- `src/js/app.js`: the page code (buttons, calling /api, showing results)
- `src/js/diff.js`: word-level diff, no page code
- `src/js/logic.js`: page logic with no DOM code (which answers to send, Pro groups)
- `src/js/stats.js`: test order and teaching stats, no page code
- `api/questions.js`: Standard questions (fast model, up to 3), the Pro interview (main model, up to 10) and Rage Prompt questions (up to 6)
- `api/rewrite.js`: Standard, Pro and Rage Prompt rewrites
- `api/run.js`: side-by-side test, sends one prompt to the main model with no system message
- `lib/xai.js`: the only code that calls xAI (adds the key on the server)
- `lib/config.js`: `FAST_MODEL` and `MAIN_MODEL`
- `lib/files.js`: reads `/prompts` and `/examples` files from the project folder
- `lib/checks.js`: passcode and length checks that every function shares
- `lib/rage-safe.js`: Rage Prompt's fallback protection (recover messy replies, retry with the fast model, build a local result as a last resort)
- `lib/strip-notes.js`: removes leaked prompting notes from the output
- `lib/prompt-files.js`: picks the prompt files for each tier
- `lib/sections.js`: the section ids (goal, audience, and so on, plus the Pro-only ones)
- `prompts/*.md`: the instructions sent to Grok
- `examples/pro-example.txt`: a style example for Pro
- `dev-server.js`: small Node server that serves the page and runs `/api` like Vercel does
- `gulpfile.cjs`, `webpack.config.cjs`, `.babelrc`, `.jshintrc`: the build
- `vercel.json`: tells Vercel to run `npm run build`, ships `/prompts` and `/examples` with each function, and allows 300 s per function
- `test/`: the tests

## Deploying (Vercel)

1. Push the project to GitHub and import it at https://vercel.com (the free Hobby plan works).
2. Vercel reads `vercel.json`: build command `npm run build`, the `api/` folder becomes the server functions.
3. In **Settings, Environment Variables**, add `XAI_API_KEY` and `SITE_PASSCODE`. Deploy.
4. Put the live address at the top of this file.
