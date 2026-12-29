# NewLine

Internal project timeline management and tracker for small teams.

## Architecture (Monorepo)
- `backend/` — Go REST API (pure domain logic + PostgreSQL)
- `frontend/` — Next.js App Router + TypeScript + Tailwind CSS (Classic Slate UI)
- `.github/workflows/` — CI (`ci.yml`) and tag-based release (`release.yml`)

## Quick Start (Docker Compose)
```bash
cp .env.example .env
# Edit .env with your local values
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080/health`

## Releases
Releases are triggered automatically by pushing a semantic version tag:
```bash
git tag v1.0.0
git push origin v1.0.0
```
