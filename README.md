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

1. **Step 1 — Project & GitHub Setup** *(Current)*: Monorepo scaffold, TypeScript setup, Express health endpoint, Next.js base app, Docker PostgreSQL config, Git init.
2. **Step 2 — Backend Core & Database Schema**: Prisma ORM setup, PostgreSQL models, migrations, and seed structure.
3. **Step 3 — Backend Auth & RBAC**: Registration, login, JWT/session handling, password hashing, role middleware.
4. **Step 4 — Backend Bootcamp & LMS APIs**: Bootcamps, batches, courses, modules, lessons, enrollments.
5. **Step 5 — Backend Attendance, Classes & Assessments**: Scheduling, attendance telemetry, assignments, quizzes, projects.
6. **Step 6 — Backend Analytics, EWS, Gamification, Certificates & Billing**.
7. **Step 7+ — Frontend Implementation (Role by Role)**: Design system, Auth UI, Guest Catalog, Student Portal, Trainer Studio, Admin Operations Center.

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
