# Contributing

1. Use Node 20 (`.nvmrc`). `npm ci` to install.
2. Work on a branch and open a pull request. The live app is published by hand after the merge. A push to `main` only updates the demo copy on GitHub Pages.
3. Before opening a PR run `npm run test:all` (typecheck, web tests, functions tests) and `npm run build`.
4. The interface is English only for now (`src/flags.ts`). New strings still get an Arabic entry in `src/i18n.ts`, so Arabic can come back.
5. Changes to weights or limits in `src/decision.ts` should update `docs/decision-engine.md`.
