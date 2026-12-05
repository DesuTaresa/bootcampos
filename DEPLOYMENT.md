# BootcampOS — Deployment & Database Migration Guide

This guide covers local setup, PostgreSQL provisioning, Prisma migrations, database seeding, verification checks, and production deployment for the **BootcampOS** monorepo (`backend/` + `frontend/`).

---

## 1. Prerequisites

- **Node.js**: 20 LTS or newer + `npm`
- **PostgreSQL**: PostgreSQL 16+ (or Docker Engine with Docker Compose)

---

## 2. Environment Configuration

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and set your environment values:

```env
PORT=4000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
DATABASE_URL="postgresql://bootcampos:bootcampos_dev@localhost:5432/bootcampos?schema=public"
JWT_SECRET="replace-with-a-strong-random-32-char-minimum-secret"
JWT_EXPIRES_IN=7d
BCRYPT_ROUNDS=10
CERTIFICATE_SIGNING_KEY="replace-with-a-strong-random-certificate-hmac-key"
```

Generate cryptographically strong secrets for `JWT_SECRET` and `CERTIFICATE_SIGNING_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> **Production Startup Check**: When `NODE_ENV=production`, `assertProductionConfig()` in `backend/src/config/env.ts` blocks server startup if `DATABASE_URL` is missing or if `JWT_SECRET` / `CERTIFICATE_SIGNING_KEY` uses default values or is shorter than 32 characters.

### Frontend (`frontend/.env.local`)

Copy `frontend/.env.example` to `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

In production, set `NEXT_PUBLIC_API_URL` to your deployed backend origin (for example `https://api.bootcampos.example.com`) and set `FRONTEND_URL` on the backend to your exact deployed frontend origin (`https://app.bootcampos.example.com`) so CORS and HTTP-only `bootcamp_session` cookies operate properly.

---

## 3. PostgreSQL Setup & Prisma Migrations

### Option A — Local Docker PostgreSQL

Start the included PostgreSQL 16 container from the repository root:

```bash
docker compose up -d
```

Default credentials defined in `docker-compose.yml`:
- Database: `bootcampos`
- User: `bootcampos`
- Password: `bootcampos_dev`
- Port: `5432`

### Option B — Managed PostgreSQL (Neon, Supabase, RDS, Render, Railway)

Provision a PostgreSQL 16 database and set its SSL-enabled connection string in `backend/.env` as `DATABASE_URL`.

### Validate, Generate, Migrate & Seed

From `backend/`:

```bash
cd backend
npm install

# 1. Validate schema & generate Prisma Client
npm run prisma:validate
npm run prisma:generate

# 2. Local development migration:
npm run prisma:migrate

# OR Production / CI schema migration (non-interactive):
npx prisma migrate deploy

# 3. Seed roles, sample users, badges, and starter cohort:
npm run prisma:seed
```

> **Note**: If initializing a fresh database before creating migration history files, you can run `npm run prisma:push` for prototyping or `npx prisma migrate dev --name init` to generate the initial SQL migration.

### Default Seeded Starter Accounts (`prisma/seed.ts`)

| Role | Email | Default Password |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | `admin@bootcampos.dev` | `Admin@12345` |
| `ADMIN` | `manager@bootcampos.dev` | `Admin@12345` |
| `TRAINER` | `trainer@bootcampos.dev` | `Trainer@12345` |
| `STUDENT` | `student@bootcampos.dev` | `Student@12345` |

**Important:** Change or deactivate starter accounts immediately after first login in non-local environments.

---

## 4. Verification & Test Suite

Run all checks across both packages before deploying:

```bash
# Backend TypeScript check + automated unit, HTTP, and 5-role RBAC/IDOR security suite
cd backend
npm run typecheck
NODE_ENV=test npm test

# Frontend TypeScript check + Next.js lint & production build
cd ../frontend
npm run typecheck
npm run build
```

Verify runtime health once started:

- Backend liveness: `GET /api/health`
- Database connectivity: `GET /api/health/db`

---

## 5. Production Deployment Architecture

### Backend Service (Render, Railway, Fly.io, or VM + PM2/Docker)

1. Build command:
   ```bash
   cd backend && npm ci && npm run prisma:generate && npm run build
   ```
2. Release / pre-start migration command:
   ```bash
   cd backend && npx prisma migrate deploy
   ```
3. Start command:
   ```bash
   cd backend && npm run start
   ```
4. Ensure TLS termination / reverse proxy sits in front of Express (`app.set("trust proxy", 1)` is configured in `backend/src/app.ts` so `express-rate-limit` and HTTPS proxy headers work accurately).
5. Because `setSessionCookie()` sets `secure: true` when `NODE_ENV=production` (`backend/src/lib/jwt.ts`), production deployments **must** be served over HTTPS.

### Frontend Web App (Vercel or Node Server)

1. Build command:
   ```bash
   cd frontend && npm ci && npm run build
   ```
2. Start command (when self-hosting):
   ```bash
   cd frontend && npm run start
   ```
3. Configure `NEXT_PUBLIC_API_URL` at build time so the browser client targets your live backend HTTPS URL.
4. Ensure `FRONTEND_URL` on the backend matches the deployed frontend origin without a trailing slash.
