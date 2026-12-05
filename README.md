# BootcampOS — Full-Stack Coding Bootcamp Management & LMS Platform

A full-stack coding bootcamp operations and learning platform built with **Express + TypeScript + Prisma + PostgreSQL** (`backend/`) and **Next.js 14 App Router + React + TypeScript + Tailwind CSS** (`frontend/`).

## Repository Structure

```text
bootcampos/
├── backend/             # REST API & domain services (Express + TypeScript + Prisma)
├── frontend/            # Web application (Next.js App Router + Tailwind CSS)
├── docker-compose.yml   # Local PostgreSQL 16 service
├── DEPLOYMENT.md        # Setup, migrations, verification & production deployment guide
├── WORKLIST.md          # Complete 18-step build & progress tracker
└── package.json         # Root convenience scripts
```

## Core Capabilities

- **Public Portal & Credentials**: Published bootcamp catalog, syllabus & cohort previews, trainer showcase, guest admissions inquiry form, and SHA-256 certificate verification (`/verify` and `/verify/[code]`).
- **Role-Based Workspaces**: Dedicated portals for `SUPER_ADMIN`, `ADMIN`, `TRAINER`, `STUDENT`, and `GUEST` backed by JWT HTTP-only session cookies and server-side RBAC/IDOR enforcement.
- **Student LMS & Gamification**: Weighted progress tracking (`35%` lessons, `35%` assignments, `15%` quizzes, `15%` attendance), video/resource lesson viewer, live room telemetry attendance, quizzes, GitHub project milestones, leaderboard/badges, certificate download, and tuition billing receipts.
- **Trainer Studio**: Module/lesson authoring, live class scheduling & recordings archive, interactive attendance roll-call studio, assignment rubric grading, project PR reviews, EWS counseling, and cohort announcements.
- **Admin Operations Center**: Recharts executive analytics, user/role/admissions console, bootcamp/batch/trainer assignments, attendance matrix, trainer comparison scorecards, EWS interventions, tuition invoicing, and filtered CSV/Excel/PDF exports.

## Quick Start

See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for full instructions on PostgreSQL migrations, seeding, environment secrets, and production hosting.

```bash
# 1. Start PostgreSQL
docker compose up -d

# 2. Backend setup & start
cd backend
cp .env.example .env
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev   # http://localhost:4000/api/health

# 3. Frontend setup & start (in another terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev   # http://localhost:3000
```
