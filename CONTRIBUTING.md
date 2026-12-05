# Contributing

1. Use Node 20 (`.nvmrc`). `npm ci` to install.
2. Work on a branch and open a pull request. Pushes to `main` redeploy the live site.
3. Before opening a PR run `npm run test:all` (typecheck, decision engine tests, functions tests) and `npm run build`.
4. New user-facing strings need an Arabic entry in `src/i18n.ts`. Check the page in both languages (RTL).
5. Changes to weights or limits in `src/decision.ts` should update `docs/decision-engine.md`.
