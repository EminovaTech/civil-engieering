# civil-engieering

- `docs/mockup.html`: original mockup (single file, unchanged).
- `docs/SPEC.md`: specification of the demo product.
- `api/openapi.yaml`: API contract.
- `src/`: the application (React, TypeScript, Vite, TanStack Query, MSW). Lots 1 to 6 are built (socle; project control, design control, CDE, My work; quality, risk, commercial, executive cockpit; tenders, readiness, opportunities; field app with offline queue, external portal; drawings and BOQ, communications hub, administration).

## Run

Node 22.12 or later.

```bash
npm install
npm run dev
```

`npm test` tests the mock API, `npm run build` type-checks and builds into `dist`, `npm run gen:api` regenerates the types after a change to the contract.

Set `VITE_API_URL` to use a real backend instead of the mock API. `VITE_DEMO_DATE` changes the demonstration date (default `2026-10-06`).

## Deploy

Render static site `civil-engieering`, deployed from `develop` on each push. Build command `npm ci && npm run build`, publish directory `dist`, rewrite `/*` to `/index.html`.

## Demo accounts

E-mail is `<role>@demo.test`, with role one of `md`, `bm`, `pm`, `tl`, `dl`, `eng`, `qs`, `qm`, `dc`, `site`, `com`, `client`, `admin`.
Password for all accounts: `demo-2026`.

These accounts protect nothing: with the mock API, accounts and data are readable in the code sent to the browser. Do not enter real data or a password used elsewhere.
