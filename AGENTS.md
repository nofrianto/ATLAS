# AGENTS.md

ATLAS — Archive, Translation, Library & AI System. See `README.md` for the full
feature list, demo accounts, DB schema, and standard run commands.

## Cursor Cloud specific instructions

Three services make up the app: **PostgreSQL 16** (local cluster), the **FastAPI
backend** (port 8000), and the **Next.js frontend** (port 3000). Docker is NOT
installed in the cloud VM, so the committed `docker-compose.yml` is not used here —
run everything with the manual/local workflow (README "Opsi B").

### PostgreSQL
- A local cluster is pre-installed (not the Docker one). Role, password, and
  database are all `atlas` (`postgresql+psycopg2://atlas:atlas@localhost:5432/atlas`).
- It does NOT auto-start. Start it each session with:
  `sudo pg_ctlcluster 16 main start`
- The backend creates tables and seeds demo data automatically on startup
  (`Base.metadata.create_all` + `seed_data.py`); there are no migrations.

### Backend (FastAPI, port 8000)
- Virtualenv lives at `backend/.venv` (the update script keeps it in sync).
- Requires `backend/.env`. The repo's `.env.example` points `DATABASE_URL` at the
  Docker host `db`; for local dev it must be `localhost` instead. `.env` is
  gitignored, so recreate it if missing:
  ```
  DATABASE_URL=postgresql+psycopg2://atlas:atlas@localhost:5432/atlas
  JWT_SECRET_KEY=change-this-secret-in-production
  ACCESS_TOKEN_EXPIRE_MINUTES=720
  CORS_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]
  UPLOAD_DIR=uploads
  ```
- Run (from `backend/`): `source .venv/bin/activate && uvicorn app.main:app --reload --port 8000`
- API is under `/api/v1`; interactive docs at `http://localhost:8000/docs`.

### Frontend (Next.js 16 + Turbopack, port 3000)
- Requires `frontend/.env.local` (gitignored) with `NEXT_PUBLIC_API_URL=http://localhost:8000`.
  The frontend client appends `/api/v1` itself, so this URL must NOT include a path.
- Run (from `frontend/`): `npm run dev`. Lint: `npm run lint`.

### Tests
- There is no automated test suite (no pytest/jest/vitest configured). Lint
  (`npm run lint`) plus manual end-to-end verification are the available checks.
