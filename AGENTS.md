# AGENTS.md

## Cursor Cloud specific instructions

This is a client-side-only tower defense game (React + Vue + TypeScript + Vite). No backend, database, or external services are required.

### Running the dev server

```bash
npm run dev -- --host 0.0.0.0
```

The Vite dev server starts on port 5173 with HMR.

### Type checking and build

```bash
npx tsc --noEmit       # type check only
npm run build          # type check + production build
```

### Key notes

- Node.js 22 is required (matches CI config in `.github/workflows/deploy-pages.yml`).
- No linter or test framework is configured in this repo; `tsc --noEmit` is the primary static analysis tool.
- The project uses both React (game loop, Canvas, HUD) and Vue (codex panel). Vite handles both via `@vitejs/plugin-react` and `@vitejs/plugin-vue`.
- No environment variables are needed for local development. `VITE_BASE_PATH` is only used for GitHub Pages deployment builds.
