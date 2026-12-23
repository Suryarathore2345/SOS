# SOS — Surya’s Own Splitwise
Every trip. Every rupee. Sorted.

Offline-first trip expense app (React + TypeScript + Vite + Tailwind, Supabase backend, PWA). **Status: Phases 1–5 complete** (trips, members, expenses, settlement, reports, exports). Data is stored on the device only. No backend is connected yet. See `docs/NEXT_PHASES.md` for setup and the remaining phases.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173/SOS/
npm test           # unit + property tests
npm run typecheck
npm run build
```

## Deploy to GitHub Pages
1. Create a public repo named `SOS` and push this project to the `main` branch.
2. In the repo go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml` and publishes to `https://<your-username>.github.io/SOS/`.
4. If your repo has a different name, set `VITE_BASE=/<repo-name>/` (see `.env.example`).

## Install on a phone
- **Android:** open the link in Chrome, then menu → *Install app*. Open it once online so it can work offline.
- **iPhone:** open in Safari, then Share → *Add to Home Screen*.

## Security
Only the public Supabase URL and anon key ever belong in the frontend. Never add a service-role key.
