# BootcampOS — Full-Stack Coding Bootcamp Management & LMS Platform

A modular, step-by-step full-stack monorepo built with **Express + TypeScript + Prisma + PostgreSQL** (`backend/`) and **Next.js + React + TypeScript + Tailwind CSS** (`frontend/`).

## Repository Structure

```text
bootcampos/
├── backend/             # REST API & domain services (Express + TypeScript + Prisma)
├── frontend/            # Web application (Next.js App Router + Tailwind CSS)
├── docker-compose.yml   # Local PostgreSQL 16 service
└── package.json         # Root convenience scripts
```

## Build Roadmap (Step-by-Step)

See [`WORKLIST.md`](./WORKLIST.md) for the live checklist tracking completed and pending steps across Backend, Frontend, and Verification.

1. **Step 1 — Project & GitHub Setup** *(Completed)*: Monorepo scaffold, TypeScript setup, Express health endpoint, Next.js base app, Docker PostgreSQL config, GitHub push.
2. **Steps 2–11 — Backend Implementation**: Prisma + PostgreSQL schema, Auth/RBAC, Users, Bootcamps/LMS, Progress, Attendance Telemetry, Assessments/Projects, EWS/Trainer Metrics, Reports, Gamification/Certificates/Billing.
3. **Steps 12–17 — Frontend Implementation**: Design system, Public/Auth pages, Student Portal, Trainer Studio, Admin Operations Center.
4. **Step 18 — End-to-End Testing & Deployment**.

## Quick Start (Step 1)

```bash
# Backend
cd backend
cp .env.example .env
npm install
npm run dev   # http://localhost:4000/api/health

# Frontend (in another terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev   # http://localhost:3000
```
