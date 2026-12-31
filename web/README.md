# Treemetry Web Frontend (`web/`)

React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + MapLibre GL JS v6 + Recharts v3 frontend for the Treemetry WebGIS platform.

For full project overview, methodology, and system architecture, see:
- Root overview: [`README.md`](../README.md)
- System architecture: [`docs/architecture.md`](../docs/architecture.md)
- Carbon & MRV methodology: [`docs/methodology.md`](../docs/methodology.md)
- Locked data contract: [`pipelines/schemas/stats_schema.md`](../pipelines/schemas/stats_schema.md)

## Prerequisites

- **Node.js 22+** and `npm`

## Install & Run

```bash
npm ci
npm run dev
```

## Available Scripts (`package.json`)

| Script | Command | Description |
| --- | --- | --- |
| `dev` | `vite` | Start local Vite dev server with HMR |
| `build` | `tsc -b && vite build` | Run composite TypeScript check and build production bundle into `dist/` |
| `lint` | `oxlint` | Lint source and test files with Oxlint |
| `test` | `vitest run` | Run all Vitest unit and data schema contract tests once |
| `test:watch` | `vitest` | Run Vitest in interactive watch mode |
| `preview` | `vite preview` | Preview the built `dist/` bundle locally |

## CI Verification Sequence

Matches [`.github/workflows/web-ci.yml`](../.github/workflows/web-ci.yml):

```bash
npx tsc -b --noEmit
npm run lint
npm run test
npm run build
```
