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

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages.
One-time setup: in the repository settings, set **Pages → Source** to **GitHub Actions**.
The app is served from `https://<owner>.github.io/ppe-converter/`; this sub-path is set via `base` in `vite.config.ts`
(change it to `/` when hosting at a domain root). Any static web server can host the contents of `dist/`.

## Configuration

The address used by the "Fout melden" and "Cijfersysteem aanvragen" links is `ADMIN_EMAIL` in `src/App.tsx`.
