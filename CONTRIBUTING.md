# Contributing

Thanks for helping improve regex-lab!

1. Fork the repo and create a branch: `git checkout -b feat/my-change`.
2. `npm install`, then `npm run dev`.
3. Keep logic in `src/lib/` as pure, tested functions. Components should only render state and connect it to browser APIs.
4. Before opening a PR, run:
   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```
5. Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:` …) and add an entry under *Unreleased* in `CHANGELOG.md`.

Please keep the parser dependency-free and add a test (and an explainer expectation) for any new syntax.
