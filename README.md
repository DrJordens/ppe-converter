# PPE Conversietool

Client-side web app for the Faculty of Humanities (Universiteit Utrecht) that converts foreign grades to the
PPE scale (1,0 – 5,0). Built with React, TypeScript, Vite and Tailwind CSS. There is no backend; all grade data
is a static file served with the app.

## How it works

1. Choose a grade system (see `public/data/grade-systems.json`).
2. Paste course names and grades, one per line.
3. Optionally adjust the PPE value per course, and/or set "Hoe vaak meetellen?" (default 1, decimals allowed, 0 = not
   counted) to make a course count more than once in the total.
4. Convert: the result table shows the per-course PPE and the overall PPE (the weighted mean, rounded to the nearest
   valid step). The weight column only appears in the result and exports when a weight differs from 1.

## Development

```bash
npm ci
npm run dev       # dev server at http://localhost:5173/ppe-converter/
npm test          # unit tests (Vitest)
npm run lint      # oxlint
npm run build     # type-check + production build into dist/
npm run preview   # serve the production build locally
```

`test-data/` contains sample CSV inputs for manual testing.

## Updating grade systems

Edit `public/data/grade-systems.json`. Each system has a `type`:

- `threshold`: `{ min, ppe }` entries; the highest `min` not above the grade wins.
- `range`: `{ min, max, ppe }` entries.
- `exact`: `{ grade, ppe }` entries (letters; case-insensitive).

`npm test` checks that ids are unique and that every `ppe` is a valid PPE value.

## Correcting a grade system from the tool ("Corrigeer Cijfersysteem")

Under the selected grade system, users can press **Corrigeer Cijfersysteem**. Using the tool itself needs no password,
but this button asks for the **shared edit password** first (see below). Once it is accepted, a pop-up shows the system
with editable values (add/remove rows too). **Opslaan** opens a second warning that the change applies to **all users**;
only after **Ja, wijzigingen doorvoeren** is anything saved. **Annuleer** (in any of the pop-ups, or Escape) closes
everything and changes nothing.

How a confirmed change reaches everyone:

1. The browser sends the old and new version of that one system, together with the edit password, to the Cloudflare
   Worker in `worker/`.
2. The Worker checks the password, validates the change (same rules as the browser, see
   `src/utils/gradeSystemEdit.ts`), refuses it if someone else changed that system in the meantime, and **commits** it
   to `public/data/grade-systems.json` on `main`.
3. The commit triggers the deploy workflow (tests, build, Pages), so everyone has the change within a few minutes.
   The user who saved sees it immediately.
4. The Worker emails the administrator which system changed and what changed, with a link to the commit.

Every change is therefore a git commit: to undo one, revert that commit on GitHub (the email links to it).
If the tests fail on a bad data change, the deploy stops and the previous version stays online.

### The shared edit password

- The administrator chooses one password and gives it personally to the staff who may correct grade systems.
- It is stored only as the Worker secret `EDIT_PASSWORD`, never in the repository or in the website code. The browser
  sends it in an `Authorization` header over HTTPS, and the Worker compares it in constant time.
- The Worker refuses all edits if the secret is missing or shorter than 12 characters. Use a long random one, for example
  `node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"`.
- The browser keeps it in memory only: users are asked again after reloading the page, and also when the server
  stops accepting it. It is never written to local storage.
- Password guesses are limited to 10 requests per minute per IP address (Cloudflare rate limit in `wrangler.toml`).
- **Changing the password** (for example when someone leaves): run `npx wrangler secret put EDIT_PASSWORD` in `worker/`
  and tell the remaining staff. No redeploy of the website is needed.
- The password does not identify who made a change. The commit history and the email only show that an authorised
  person did.

### One-time setup of the Worker

1. Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for this repository only
   with **Contents: Read and write**.
2. Email: create a [Resend](https://resend.com) API key. With the default sender (`onboarding@resend.dev`) Resend only
   delivers to the address the Resend account was registered with, so register with the administrator address
   (or verify your own domain and change `EMAIL_FROM` in `worker/wrangler.toml`).
3. Deploy the Worker (needs a free Cloudflare account):
   ```bash
   cd worker
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put EDIT_PASSWORD
   npx wrangler deploy        # prints the Worker URL, e.g. https://ppe-converter-api.<you>.workers.dev
   ```
   Check `GITHUB_REPO`, `ALLOWED_ORIGINS` and `ADMIN_EMAIL` in `worker/wrangler.toml` first.
4. In the GitHub repository go to Settings → Secrets and variables → Actions → **Variables** and add `API_URL` with the
   Worker URL (no trailing slash), then re-run the deploy workflow. Until `API_URL` is set, the button is disabled.

For local testing run `npm run dev` with `VITE_API_URL` set in a `.env.local` file, and put
`ALLOWED_ORIGINS=http://localhost:5173` and a test `EDIT_PASSWORD` in `worker/.dev.vars` when running `npx wrangler dev`.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages.
One-time setup: in the repository settings, set **Pages → Source** to **GitHub Actions**.
The app is served from `https://<owner>.github.io/ppe-converter/`; this sub-path is set via `base` in `vite.config.ts`
(change it to `/` when hosting at a domain root). Any static web server can host the contents of `dist/`.

## Configuration

The address used by the "Fout melden" and "Cijfersysteem aanvragen" links is `ADMIN_EMAIL` in `src/App.tsx`.
