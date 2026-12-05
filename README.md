# LadderLab

A web platform for learning industrial automation (PLCs, HMIs, field wiring) on simulated hardware in the browser, without owning real equipment.

> LadderLab is an independent educational project and is not affiliated with any hardware or software vendor.

## Repository layout

| Path | What | Tooling |
|---|---|---|
| `apps/web` | Next.js frontend (`@ladderlab/web`) | pnpm, Biome, Vitest |
| `apps/api` | FastAPI backend (`ladderlab_api`) | uv, Ruff, pyright, pytest |
| `packages/sim-engine` | Browser simulation engine, pure TypeScript | Vitest |
| `packages/api-client` | API client **generated** from the backend's OpenAPI schema | Hey API |
| `docs/adr` | Architecture decision records | |
| `GLOSSARY.md` | Domain vocabulary: use these terms in code and conversation | |

## Prerequisites

- **Node.js 24** (see `.nvmrc`)
- **pnpm**: `npm install -g pnpm`
- **uv**: <https://docs.astral.sh/uv/>, which installs Python 3.13 itself
- A **Neon** project, with a `develop` branch for local work
- Docker Desktop, only for running the containers

## First-time setup

```sh
pnpm install

cd apps/api
uv sync
cp .env.example .env        # paste your Neon develop-branch connection string
uv run alembic upgrade head

cd ../web
cp .env.example .env.local
```

## Running (two terminals)

```sh
# terminal 1: API on http://localhost:8000 (docs at /docs)
cd apps/api
uv run fastapi dev

# terminal 2: web on http://localhost:3000
cd apps/web
pnpm dev
```

## Common tasks

| Task | Command |
|---|---|
| Regenerate the API client after backend changes | `pnpm gen:api` (repo root) |
| Lint / typecheck / test, all JS packages | `pnpm lint`, `pnpm typecheck`, `pnpm test` (repo root) |
| Lint / format Python | `uv run ruff check .`, `uv run ruff format .` (in `apps/api`) |
| Typecheck / test Python | `uv run pyright`, `uv run pytest` (in `apps/api`) |
| New migration | `uv run alembic revision --autogenerate -m "..."` (in `apps/api`) |
| Add a shadcn component | `pnpm dlx shadcn@latest add <name>` (in `apps/web`) |
| Run both apps in containers | `docker compose up --build` (repo root) |

## Branches

`develop` is the working branch. `main` only receives finished, stable work. Neon has a matching database branch for each.
