# PPE Conversietool

Client-side web app for the Faculty of Humanities (Universiteit Utrecht) that converts foreign grades to the
PPE scale (1,0 – 5,0). Built with React, TypeScript, Vite and Tailwind CSS. There is no backend; all grade data
is a static file served with the app.

## How it works

1. Choose a grade system (see `public/data/grade-systems.json`).
2. Paste course names and grades, one per line.
3. Optionally adjust the PPE value per course.
4. Convert: the result table shows the per-course PPE and the overall PPE (mean, rounded to the nearest valid step).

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

Under the selected grade system, users can press **Corrigeer Cijfersysteem**. A pop-up shows the system with editable
values (add/remove rows too). **Opslaan** opens a second warning that the change applies to **all users**; only after
**Ja, wijzigingen doorvoeren** is anything saved. **Annuleer** (in either pop-up, or Escape) closes everything and changes nothing.

How a confirmed change reaches everyone:

1. The browser sends the old and new version of that one system to the Cloudflare Worker in `worker/`.
2. The Worker validates it (same rules as the browser, see `src/utils/gradeSystemEdit.ts`), refuses it if someone else
   changed that system in the meantime, and **commits** it to `public/data/grade-systems.json` on `main`.
3. The commit triggers the deploy workflow (tests, build, Pages), so everyone has the change within a few minutes.
   The user who saved sees it immediately.
4. The Worker emails the administrator which system changed and what changed, with a link to the commit.

Every change is therefore a git commit: to undo one, revert that commit on GitHub (the email links to it).
If the tests fail on a bad data change, the deploy stops and the previous version stays online.

> There is no login: anyone with the link can use the button. The protection is the double confirmation, server-side
> validation, the commit history and the email to the administrator.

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
   npx wrangler deploy        # prints the Worker URL, e.g. https://ppe-converter-api.<you>.workers.dev
   ```
   Check `GITHUB_REPO`, `ALLOWED_ORIGINS` and `ADMIN_EMAIL` in `worker/wrangler.toml` first.
4. In the GitHub repository go to Settings → Secrets and variables → Actions → **Variables** and add `API_URL` with the
   Worker URL (no trailing slash), then re-run the deploy workflow. Until `API_URL` is set, the button is disabled.

For local testing run `npm run dev` with `VITE_API_URL` set in a `.env.local` file, and add `http://localhost:5173` to
`ALLOWED_ORIGINS` in `worker/.dev.vars` when running `npx wrangler dev`.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages.
One-time setup: in the repository settings, set **Pages → Source** to **GitHub Actions**.
The app is served from `https://<owner>.github.io/ppe-converter/`; this sub-path is set via `base` in `vite.config.ts`
(change it to `/` when hosting at a domain root). Any static web server can host the contents of `dist/`.

## Configuration

The address used by the "Fout melden" and "Cijfersysteem aanvragen" links is `ADMIN_EMAIL` in `src/App.tsx`.
