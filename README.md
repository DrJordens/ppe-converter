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

Every change is therefore a git commit, so there is always a history of who-changed-what. To undo a change, either
correct the value again with the same button, or run `git revert <commit-id>` and push (the email contains the link to
the commit). If the tests fail on a bad data change, the deploy stops and the previous version stays online.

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

## Step-by-step: switch on "Corrigeer Cijfersysteem" (for beginners)

Until you do this, the button on the live site is **greyed out**. Everything else in the tool already works. You need
to do these steps **once**; it takes about 30–45 minutes. Nothing here costs money (free plans are enough).

What you are setting up, in plain words: the website itself is only files, so it cannot save anything. A tiny program
called a **Worker** (hosted for free by Cloudflare) receives the correction, checks the password, saves the change in
this GitHub repository, and sends you an email. To do that it needs three secrets, which you create in steps 1–3.

**Checklist**

- [ ] Step 1: choose the edit password
- [ ] Step 2: create a GitHub token
- [ ] Step 3: create a Resend account (for the emails)
- [ ] Step 4: create a Cloudflare account
- [ ] Step 5: deploy the Worker
- [ ] Step 6: give the Worker its secrets
- [ ] Step 7: tell the website where the Worker is
- [ ] Step 8: test it
- [ ] Step 9: share the password with your colleagues

> **Keep the three secrets (password, GitHub token, Resend key) in a password manager.** Never put them in the
> repository, in an email, or in a chat. GitHub and Resend only show them once.

### Step 1 — Choose the edit password

Open a terminal in VS Code (menu **Terminal → New Terminal**) and run:

```bash
node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
```

It prints something like `q3Zk8mP0vJt2xW9bLr5YhA7c`. That is your password: copy it into your password manager now.
(You may also make up your own, as long as it is at least 12 characters and hard to guess. The Worker refuses to work
with a shorter one.)

### Step 2 — Create a GitHub token (lets the Worker save changes in this repository)

1. Go to <https://github.com/settings/personal-access-tokens/new> (log in as `DrJordens`).
2. **Token name:** `ppe-converter-worker`.
3. **Expiration:** choose *1 year* and put a reminder in your calendar. When it expires, saving stops working and you
   must repeat this step (see "Maintenance" below).
4. **Resource owner:** `DrJordens`.
5. **Repository access:** choose **Only select repositories**, then pick `ppe-converter`.
6. Click **Add permissions** → **Contents**, then set its access to **Read and write**. (Leave everything else alone.)
7. Click **Generate token** and copy the token (it starts with `github_pat_`). You cannot see it again, so save it in
   your password manager.

### Step 3 — Create a Resend account (sends the "a grade system was changed" emails)

1. Go to <https://resend.com> and sign up **with `d.r.jordens@uu.nl`**. This matters: for a free account without its
   own domain, Resend only delivers to the address you signed up with.
2. Confirm your email address using the message Resend sends you.
3. In Resend choose **API Keys → Create API Key**, name it `ppe-converter`, set the permission to **Sending access**,
   and click **Add**.
4. Copy the key (it starts with `re_`) into your password manager.

### Step 4 — Create a Cloudflare account (hosts the Worker)

Go to <https://dash.cloudflare.com/sign-up>, sign up with the free plan and confirm your email address. You do not need
to add a website or a credit card.

### Step 5 — Deploy the Worker

1. In VS Code open a terminal and go to the `worker` folder:
   ```bash
   cd C:\Users\daanj\ppe-converter\worker
   ```
2. Log in to Cloudflare. A browser window opens; click **Allow**:
   ```bash
   npx wrangler login
   ```
   (If it asks to install `wrangler`, press `y` and Enter.)
3. Deploy:
   ```bash
   npx wrangler deploy
   ```
   - The first time, it asks you to choose a **workers.dev subdomain** (any name, for example `ppe-uu`). Type one and
     press Enter.
   - At the end it prints the address of your Worker, like
     `https://ppe-converter-api.ppe-uu.workers.dev`. **Copy this address.**
4. Check that it is running: open `<your Worker address>/api/health` in a browser, for example
   `https://ppe-converter-api.ppe-uu.workers.dev/api/health`. You should see `{"ok":true}`.

### Step 6 — Give the Worker its secrets

Still in the `worker` folder, run each command below. After pressing Enter it asks `Enter a secret value:`. Paste the
value and press Enter (in a terminal you will not see what you paste; that is normal. In VS Code paste with
**Ctrl+V** or right-click).

```bash
npx wrangler secret put GITHUB_TOKEN     # paste the token from step 2
npx wrangler secret put RESEND_API_KEY   # paste the key from step 3
npx wrangler secret put EDIT_PASSWORD    # paste the password from step 1
```

Each command should end with `Success! Uploaded secret ...`. You do not need to deploy again.

### Step 7 — Tell the website where the Worker is

1. Go to <https://github.com/DrJordens/ppe-converter/settings/variables/actions>
   (repository **Settings → Secrets and variables → Actions → Variables** tab).
2. Click **New repository variable**.
3. **Name:** `API_URL` (exactly, capital letters).
4. **Value:** the Worker address from step 5, **without** a slash at the end and **without** `/api/health`, for example
   `https://ppe-converter-api.ppe-uu.workers.dev`.
5. Click **Add variable**.
6. The website only reads this variable when it is built, so rebuild it: go to the repository's **Actions** tab, click
   the latest run of **Deploy to GitHub Pages**, and click **Re-run all jobs** (top right). Wait about one minute until
   it shows a green check mark.

### Step 8 — Test it

1. Open <https://drjordens.github.io/ppe-converter/> and press **Ctrl+F5** to make sure you get the newest version.
2. Choose any grade system. The **Corrigeer Cijfersysteem** button under it should now be clickable (not grey).
3. Click it, enter the password from step 1, and click **Doorgaan**.
4. Change **one** PPE value (for example 3,0 → 3,25), click **Opslaan**, read the warning, and click
   **Ja, wijzigingen doorvoeren**. You should see a green message.
5. Check that it really worked:
   - You received an email at `d.r.jordens@uu.nl` that lists the change (also look in the spam folder the first time).
   - On GitHub, the repository's commit list shows a new commit "Correctie cijfersysteem: …".
   - After about a minute, the Actions tab shows a new green deploy.
6. **Put the original value back** the same way (open the button again and change the value back), so the test does
   not stay in your real data.

### Step 9 — Share the password

Give the password from step 1 to the colleagues who may correct grade systems, in person or by phone. Do not send it by
email. They only need the website address; nothing has to be installed. Everyone else can keep using the tool without
a password.

### If something goes wrong

| What you see | Likely cause and fix |
|---|---|
| The button is still grey | `API_URL` is missing or misspelled (step 7), or you did not re-run the deploy workflow afterwards, or your browser shows an old version (press Ctrl+F5). |
| "Geen verbinding met de opslagservice" | The `API_URL` value is wrong. Open `<API_URL>/api/health` in a browser; it must show `{"ok":true}`. |
| "Onjuist wachtwoord" | The password differs from the one stored in step 6. Run `npx wrangler secret put EDIT_PASSWORD` again and use the new one. |
| "Bewerken is niet geconfigureerd" | `EDIT_PASSWORD` was not set or is shorter than 12 characters (step 6). |
| "Niet toegestaan" | The website address is not listed in `ALLOWED_ORIGINS` in `worker/wrangler.toml` (it must be `https://drjordens.github.io`). Fix it and run `npx wrangler deploy` again. |
| "Opslaan in de repository is mislukt" | The GitHub token is wrong, expired, or lacks **Contents: Read and write** on `ppe-converter` (step 2). Make a new token and run `npx wrangler secret put GITHUB_TOKEN`. |
| "Dit cijfersysteem is intussen door iemand anders gewijzigd" | Two people edited the same system. Cancel, reload the page and try again. |
| Saved, but no email | Check spam. With a free Resend account the email only arrives at the address you signed up with (step 3). The change itself is saved anyway. |
| `npx wrangler deploy` complains about `ratelimits` | Remove the `[[ratelimits]]` block from `worker/wrangler.toml` and deploy again. The Worker works without it, but password guessing is then no longer rate limited. |
| A change was saved but the site did not update | Open the Actions tab: the deploy probably failed its tests, so the previous version stays online. Open the failed run to see which test failed. |

### Maintenance

- **Change the password** (for example when someone leaves): run `npx wrangler secret put EDIT_PASSWORD` in the
  `worker` folder, then tell the remaining colleagues. No website rebuild is needed.
- **Renew the GitHub token** before it expires: repeat step 2, then run `npx wrangler secret put GITHUB_TOKEN`.
- **Change the admin email** for notifications: edit `ADMIN_EMAIL` in `worker/wrangler.toml` (and keep the Resend
  account address in line with it), then run `npx wrangler deploy`.
- **Move to another website address** (for example a `uu.nl` address): put the new address in `ALLOWED_ORIGINS` in
  `worker/wrangler.toml`, run `npx wrangler deploy`, and update `base` in `vite.config.ts`.

### For developers: local testing

Run `npm run dev` with `VITE_API_URL` set in a `.env.local` file, and put `ALLOWED_ORIGINS=http://localhost:5173` and a
test `EDIT_PASSWORD` in `worker/.dev.vars` when running `npx wrangler dev` in the `worker` folder.

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages.
One-time setup: in the repository settings, set **Pages → Source** to **GitHub Actions**.
The app is served from `https://<owner>.github.io/ppe-converter/`; this sub-path is set via `base` in `vite.config.ts`
(change it to `/` when hosting at a domain root). Any static web server can host the contents of `dist/`.

## Configuration

The address used by the "Fout melden" and "Cijfersysteem aanvragen" links is `ADMIN_EMAIL` in `src/App.tsx`.
