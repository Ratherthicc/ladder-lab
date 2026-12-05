# LadderLab

Learn PLC and HMI programming on simulated hardware in the browser. No real equipment needed.

> Independent educational project, not affiliated with any hardware or software vendor.

## Stack

| Part | Tech |
|---|---|
| Frontend (`apps/web`) | Next.js, TypeScript, shadcn/ui + Tailwind, TanStack Query, react-hook-form + Zod |
| Backend (`apps/api`) | FastAPI, Python 3.13 (uv), SQLAlchemy + Alembic |
| Database | PostgreSQL on Neon |
| Simulation (`packages/sim-engine`) | Pure TypeScript, runs in the browser |
| API client (`packages/api-client`) | Generated from the backend's OpenAPI schema |
| Tooling | pnpm, Biome, Vitest · Ruff, pyright, pytest · Docker |

## Run it

Requires Node 24, [pnpm](https://pnpm.io) and [uv](https://docs.astral.sh/uv/).

```sh
pnpm install
cp apps/api/.env.example apps/api/.env          # add your Neon connection string
cp apps/web/.env.example apps/web/.env.local
cd apps/api && uv run alembic upgrade head
```

Then start each app in its own terminal:

```sh
cd apps/api && uv run fastapi dev   # http://localhost:8000 (docs at /docs)
cd apps/web && pnpm dev             # http://localhost:3000
```

After changing the API, regenerate the client from the repo root: `pnpm gen:api`.
