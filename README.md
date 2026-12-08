# PPE-conversietool

Web app for the Faculty of Humanities (Universiteit Utrecht) that converts foreign grades to the PPE scale
(1,0 – 5,0). Live at <https://drjordens.github.io/ppe-converter/>.

Built with React, TypeScript, Vite and Tailwind CSS. The website is static (hosted on GitHub Pages); the only server
component is a small Cloudflare Worker (`worker/`) that saves corrections to grade systems (see
[Correcting a grade system](#correcting-a-grade-system-corrigeer-cijfersysteem)).

## Using the tool

1. Choose a grade system.
2. Paste course names (optional) and grades, one per line. Comma and dot both work as decimal separator.
3. Optionally prioritise (step 3):
   - adjust the PPE value of a course with the **−/+** buttons, and/or
   - set **Hoe vaak meetellen?** (default 1, decimals allowed, 0 = not counted) to make a course count more than once.
4. Press **Converteren**. The result shows the PPE per course and the overall PPE: the weighted mean, rounded to the
   nearest valid PPE step. The weight column only appears in the result and the copy buttons when a weight differs
   from 1. Everything runs in the browser; no data about students is sent anywhere.

No password is needed to use the tool. Footer links let users report an error or request a new grade system by email
(`ADMIN_EMAIL` in `src/App.tsx`).

## Development

```bash
git pull          # always first: corrections made in the tool are committed to main automatically
npm ci
npm run dev       # dev server at http://localhost:5173/ppe-converter/
npm test          # unit and component tests (Vitest)
npm run lint      # oxlint
npm run build     # type-check + production build into dist/
npm run preview   # serve the production build locally
```

> **Pull before you edit.** Because the Worker commits corrections straight to `main`, the online repository can be
> ahead of your local folder. Run `git pull` before starting work and before pushing, otherwise your push is rejected.

Project layout:

| Path | Contents |
|---|---|
| `src/` | The app: `App.tsx`, `components/`, `hooks/`, `utils/` (conversion logic in `ppe.ts`, editing logic in `gradeSystemEdit.ts`), `api/` (client for the Worker) |
| `public/data/grade-systems.json` | All grade systems (the data the tool converts with) |
| `worker/` | Cloudflare Worker: validates and saves corrections, emails the administrator |
| `test-data/` | Sample CSV files with expected PPE values; checked automatically by the tests |
| `.github/workflows/deploy.yml` | Tests, build and publish to GitHub Pages on every push to `main` |

## Grade systems

All systems live in `public/data/grade-systems.json`. Each conversion row describes its own matchers, so one
system can contain exact grades and numeric scales without a separate `type` field:

- `{ grade, ppe }`: an exact grade (case-insensitive).
- `{ min, ppe }`: a threshold; the highest `min` not above the grade wins.
- `{ min, max, ppe }`: a bounded numeric range.
- `{ grade, min, ppe }`: equivalent letter and numeric forms mapping to the same PPE value.

`inverse: true` marks systems where a lower grade is better. `npm test` checks that ids are unique, that every `ppe` is
a valid PPE value and that the samples in `test-data/` convert as expected.

There are two ways to change a system:

- **Through the tool** (preferred for corrections of values): see the next section.
- **In the JSON file** (for new systems, or changes to name, country or `inverse`, which the tool cannot do).
  Commit and push to `main`; the deploy runs the tests first. Country search aliases live in `src/utils/searchTags.ts`.

## Correcting a grade system ("Corrigeer Cijfersysteem")

Under the selected grade system, staff can press **Corrigeer Cijfersysteem**:

1. A password prompt asks for the **shared edit password** (see below). Cancelling changes nothing.
2. A pop-up shows the system with editable values; rows can be added and removed. Invalid input blocks saving.
3. **Opslaan** opens a warning that the change applies to **all users**. Only **Ja, wijzigingen doorvoeren** saves.
   **Annuleer** (in any pop-up, or Escape) closes everything and changes nothing.

How a confirmed change reaches everyone:

1. The browser sends the old and new version of that one system, plus the password, to the Worker.
2. The Worker checks the password, validates the change (same rules as the browser, `src/utils/gradeSystemEdit.ts`),
   refuses it if someone else changed that system in the meantime, and **commits** it to
   `public/data/grade-systems.json` on `main` ("Correctie cijfersysteem: …").
3. The commit triggers the deploy workflow (tests, build, Pages), so everyone has it within a few minutes. The person
   who saved sees it immediately. If the tests fail, the deploy stops and the previous version stays online.
4. The Worker emails the administrator what changed, with a link to the commit.

To undo a change: correct the value again with the same button, or `git pull` and `git revert <commit-id>` and push.

### The shared edit password

- Chosen by the administrator and handed personally to the staff who may correct grade systems. It does not identify
  individuals: the history and email only show that someone with the password made the change.
- Stored only as the Worker secret `EDIT_PASSWORD` (at least 12 characters; the Worker refuses all edits otherwise),
  never in the repository or website. Sent over HTTPS in an `Authorization` header, compared in constant time.
- Kept in the browser's memory only: users are asked again after a page reload or when the server stops accepting it.
- Password guesses are limited to 10 requests per minute per IP address (rate limit in `worker/wrangler.toml`).

## Hosting and deployment

- **Website:** every push to `main` runs `.github/workflows/deploy.yml` (`npm ci`, `npm test`, `npm run build`,
  publish `dist/`). Requires **Settings → Pages → Source: GitHub Actions** (already set). The sub-path
  `/ppe-converter/` is set via `base` in `vite.config.ts`; use `/` when hosting at a domain root. Any static web
  server can host the contents of `dist/`.
- **Worker:** hosted on Cloudflare (free plan). Its settings are in `worker/wrangler.toml`; its secrets are stored in
  Cloudflare, not in this repository. Deploy changes to the Worker code with `npx wrangler deploy` in `worker/` (the
  website deploy does **not** update the Worker).
- **`API_URL`:** the repository variable (Settings → Secrets and variables → Actions → Variables) holding the Worker
  address, without trailing slash. The website reads it at build time, so re-run the deploy workflow after changing
  it. Without it, the Corrigeer button is disabled.

### Configuration reference

| Setting | Where | Purpose |
|---|---|---|
| `GITHUB_TOKEN` (secret) | Worker | Fine-grained GitHub token for this repository only, permission **Contents: Read and write**. Expires; see maintenance. |
| `RESEND_API_KEY` (secret) | Worker | Sends the notification emails via [Resend](https://resend.com). |
| `EDIT_PASSWORD` (secret) | Worker | The shared edit password. |
| `GITHUB_REPO`, `GITHUB_BRANCH`, `DATA_PATH` | `worker/wrangler.toml` | Which file in which repository the Worker edits. |
| `ALLOWED_ORIGINS` | `worker/wrangler.toml` | Website addresses allowed to call the Worker (`https://drjordens.github.io`). |
| `ADMIN_EMAIL`, `EMAIL_FROM` | `worker/wrangler.toml` | Recipient and sender of notification emails. |
| `API_URL` (variable) | GitHub repository | Worker address used by the website. |
| `ADMIN_EMAIL` | `src/App.tsx` | Address behind the "Fout melden" / "Cijfersysteem aanvragen" links. |

Set or replace a secret from the `worker` folder: `npx wrangler secret put <NAME>` (you are prompted for the value; it is
not shown while pasting). Generate a strong password with
`node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"`. Keep all secrets in a password
manager, never in the repository, email or chat.

## Maintenance

- **Change the edit password** (for example when someone leaves): `npx wrangler secret put EDIT_PASSWORD` in `worker/`,
  then tell the remaining staff. No website rebuild needed.
- **Renew the GitHub token** before it expires (calendar reminder!): create a new fine-grained token at
  <https://github.com/settings/personal-access-tokens/new> (only `ppe-converter`, **Contents: Read and write**), then
  `npx wrangler secret put GITHUB_TOKEN`. Until renewed, saving corrections fails.
- **Change the admin email:** edit `ADMIN_EMAIL` in `worker/wrangler.toml` and run `npx wrangler deploy`. With a free
  Resend account and the default sender, Resend only delivers to the address the Resend account was registered with.
- **New website address** (for example a `uu.nl` address): add it to `ALLOWED_ORIGINS` in `worker/wrangler.toml`, run
  `npx wrangler deploy`, and update `base` in `vite.config.ts`.
- **Dependencies:** `npm outdated` / `npm audit`. After upgrades run `npm test` and `npm run build`.

### Troubleshooting the Corrigeer button

| What you see | Likely cause and fix |
|---|---|
| Button is greyed out | `API_URL` is missing or wrong, the deploy was not re-run after setting it, or the browser shows an old version (Ctrl+F5). |
| "Geen verbinding met de opslagservice" | Wrong `API_URL`. Open `<API_URL>/api/health` in a browser; it must show `{"ok":true}`. |
| "Onjuist wachtwoord" | The password differs from the Worker secret. Run `npx wrangler secret put EDIT_PASSWORD` and use that one. |
| "Bewerken is niet geconfigureerd" | `EDIT_PASSWORD` is not set or shorter than 12 characters. |
| "Niet toegestaan" | The website address is missing from `ALLOWED_ORIGINS`; fix it and run `npx wrangler deploy`. |
| "Opslaan in de repository is mislukt" | GitHub token wrong, expired or without **Contents: Read and write** on this repository. Renew it (see above). |
| "…intussen door iemand anders gewijzigd" | Two people edited the same system. Cancel, reload and try again. |
| Saved, but no email | Check spam and the Resend settings above. The change itself is saved anyway. |
| Saved, but the site did not update | The deploy probably failed its tests: open the failed run in the repository's **Actions** tab. The previous version stays online. |
| `wrangler deploy` complains about `ratelimits` | Remove the `[[ratelimits]]` block from `worker/wrangler.toml` and deploy again (password guessing is then no longer rate limited). |

### Local testing of the Worker

Run `npm run dev` with `VITE_API_URL` set in a `.env.local` file, and put `ALLOWED_ORIGINS=http://localhost:5173` and a
test `EDIT_PASSWORD` in `worker/.dev.vars` (git-ignored) when running `npx wrangler dev` in `worker/`.
