# BootcampOS — Step-by-Step Build Worklist & Progress Tracker

Use this file to track every completed and remaining step across **Setup → Backend → Frontend → Testing & Deployment**.
Each step is designed to map to **one focused Git commit & push** so progress is easy to review on GitHub.

---

## Overall Progress Summary

| Phase / Track | Steps | Completed | Status |
| :--- | :---: | :---: | :--- |
| **0. Project & GitHub Setup** | Step 1 | 1 / 1 | 🟢 Completed |
| **1. Backend (API, DB & Services)** | Steps 2 – 11 | 10 / 10 | 🟢 Completed |
| **2. Frontend (Next.js UI & Dashboards)** | Steps 12 – 17 | 6 / 6 | 🟢 Completed |
| **3. Testing, Security & Deployment** | Step 18 | 1 / 1 | 🟢 Completed |
| **Total** | **18 Steps** | **18 / 18** | **100.0%** |

---

## Track 0 — Project Foundation & GitHub

- [x] **Step 1: Monorepo Scratch Setup & GitHub Init** *(Done — Commit `2db6ac9`)*
  - [x] Create `backend/` (Express + TypeScript + `/api/health`) and `frontend/` (Next.js + Tailwind CSS)
  - [x] Configure `.gitignore`, `docker-compose.yml` (PostgreSQL 16), and `.env.example` files
  - [x] Verify TypeScript typechecks and builds for both apps
  - [x] Initialize Git repository and push `main` to `DesuTaresa/bootcampos`

---

## Track 1 — Backend Implementation (One Module at a Time)

- [x] **Step 2: Database Setup & Core Prisma Schema** *(Code Complete — Ready for PostgreSQL DB)*
  - [x] Install Prisma ORM (`prisma`, `@prisma/client`) and `bcryptjs` in `backend/`
  - [x] Define normalized PostgreSQL schema covering all core & recommended entities (`prisma/schema.prisma`)
  - [x] Create Prisma client singleton (`src/lib/prisma.ts`) and `/api/health/db` endpoint
  - [x] Create idempotent seed script (`prisma/seed.ts`) with roles & sample accounts
  - [x] Validate schema (`prisma validate`), generate Prisma Client, and verify TypeScript build
  - [ ] Run `npx prisma migrate dev` & `npx prisma db seed` once PostgreSQL `DATABASE_URL` is configured in `backend/.env`
  - *Target commit:* `feat(backend): add Prisma PostgreSQL schema and seed script`

- [x] **Step 3: Authentication, Security & RBAC Middleware** *(Done)*
  - [x] Password hashing (`bcryptjs`), Zod request validation, standardized error handler
  - [x] Register, Login, Logout, `/me`, Email Verification, Password Reset, and Change Password endpoints
  - [x] JWT HTTP-only cookie session handling & rate limiting on auth routes
  - [x] Role-Based Access Control (`requireAuth`, `requireRole`) & Audit Log helper
  - [x] Unit and HTTP integration tests (`tests/auth.test.ts`)
  - *Target commit:* `feat(backend): implement auth, JWT sessions, RBAC, and audit logging`

- [x] **Step 4: User & Profile Management APIs** *(Done)*
  - [x] Super Admin / Admin user CRUD, role management, account activation/deactivation
  - [x] Student Profile & Trainer Profile endpoints (with ownership guards & trainer-batch scoping)
  - [x] Public guest trainer showcase & inquiry/application submission endpoints + Admin review
  - [x] Unit & HTTP guard tests (`tests/users.test.ts`)
  - *Target commit:* `feat(backend): add user, profile, and guest application endpoints`

- [x] **Step 5: Bootcamps, Batches & LMS Curriculum APIs** *(Done)*
  - [x] Bootcamp CRUD (published programs, objectives, completion rules, pricing) + public catalog endpoints
  - [x] Batch management (multi-batch support, date validation, trainer-to-batch assignments)
  - [x] Course → Module → Lesson hierarchy + downloadable material attachment metadata + trainer/student scoping
  - [x] Unit & HTTP guard tests (`tests/bootcamps.test.ts`)
  - *Target commit:* `feat(backend): implement bootcamps, batches, courses, and lessons APIs`

- [x] **Step 6: Student Enrollments & Learning Progress Engine** *(Done)*
  - [x] Student enrollment endpoints (batch capacity & duplicate checks, auto GamificationProfile & notification)
  - [x] Lesson visit & completion tracking (`+10 XP` on first completion) + "continue learning from last lesson" endpoint
  - [x] Weighted progress calculation service (35% lessons, 35% assignments, 15% quizzes, 15% attendance) & configurable completion eligibility check
  - [x] Unit & HTTP guard tests (`tests/enrollments_progress.test.ts`)
  - *Target commit:* `feat(backend): add enrollment and automatic progress tracking engine`

- [x] **Step 7: Live Classes & Attendance Telemetry APIs** *(Done)*
  - [x] Class scheduling CRUD (Zoom/Google Meet/Teams/Jitsi links, upcoming/past classes, recordings, student notifications)
  - [x] Manual/bulk attendance recording (`PRESENT`, `LATE`, `ABSENT`, `EXCUSED`) by assigned trainers/admins + low-attendance warnings
  - [x] Live session join/leave/duration telemetry & automatic qualification logic ($\ge 80\%$ Present, $50$–$79\%$ Late, $< 50\%$ Absent, `+25 XP`)
  - [x] Attendance percentage calculation, student history, batch summaries & poor-attendance reporting endpoints
  - [x] Unit & HTTP guard tests (`tests/attendance.test.ts`)
  - *Target commit:* `feat(backend): implement live class scheduling and attendance telemetry`

- [x] **Step 8: Assignments, Quizzes & Project Milestone APIs** *(Done)*
  - [x] Assignment CRUD, student submissions (files/GitHub/live links), resubmission policy enforcement (`+50 XP`)
  - [x] Trainer grading & feedback endpoints (scoped strictly to trainer's assigned batches, `+75 XP` bonus for $\ge 90\%$)
  - [x] Online Quizzes, Questions, Options (answer keys stripped for students) & auto-graded Quiz Attempts (`+50 XP` on first pass)
  - [x] Real-world Project & Milestone tracking with GitHub PR/repo reviews (`+100 XP` on approval)
  - [x] Unit & HTTP guard tests (`tests/assessments.test.ts`)
  - *Target commit:* `feat(backend): add assignments, quizzes, grading, and project milestones`

- [x] **Step 9: Early Warning System (EWS) & Trainer Performance APIs** *(Done)*
  - [x] EWS risk scoring heuristic (attendance deficit, overdue tasks, low grades, inactivity; `LOW`/`MODERATE`/`CRITICAL`)
  - [x] EWS evaluation trigger, alert listing (trainer batch-scoped + student `/my-alerts`), mentor intervention logging & resolution endpoints
  - [x] Trainer performance metrics (assigned courses/batches/students, schedule adherence, attendance consistency, completion rate, grading turnaround, student scores, material uploads, ratings) & period comparison deltas + student feedback submission
  - [x] Unit & HTTP guard tests (`tests/analytics.test.ts`)
  - *Target commit:* `feat(backend): add early warning system and trainer performance analytics`

- [x] **Step 10: Notifications, Announcements & Admin Reports APIs** *(Done)*
  - [x] Internal notification service (`GET /api/notifications`, unread counts, mark read/read-all, admin dispatch)
  - [x] Announcements CRUD (platform-wide for admins & batch-scoped for trainers, pinned priority, auto-notifies recipients)
  - [x] Platform analytics overview endpoint with filters (date range, bootcamp, batch, trainer, student) & enrollment trends
  - [x] Exportable reports in CSV, Excel (`.xlsx` via `exceljs`), and PDF (`pdfkit`) formats
  - [x] Unit & HTTP guard tests (`tests/communication_reports.test.ts`)
  - *Target commit:* `feat(backend): add notifications, announcements, and exportable reports`

- [x] **Step 11: Gamification, Digital Certificates & Tuition Billing APIs** *(Done — Backend Track Complete!)*
  - [x] XP ledger, study streaks, badge unlocks (`FIRST_STEP`, `CODE_WARRIOR`, `MASTER_DEVELOPER`, `PERFECT_ATTENDANCE`), and cohort leaderboard endpoint (with optional anonymous mode)
  - [x] Graduation eligibility verification (academic + tuition settled), SHA-256 HMAC certificate issuance, PDF certificate download & public `GET /api/verify/:code`
  - [x] Tuition invoices, payment history, installment tracking, simulated payment checkout & JSON/PDF receipt generation
  - [x] Unit & HTTP guard tests (`tests/extras.test.ts`)
  - *Target commit:* `feat(backend): add gamification, verifiable certificates, and tuition billing`

---

## Track 2 — Frontend Implementation (Role by Role)

- [x] **Step 12: Frontend Design System, API Client & App Shell** *(Done)*
  - [x] Configure Tailwind design tokens, CSS theme variables, and dark/light `ThemeProvider`
  - [x] Reusable UI components (`Button`, `Card`, `Badge`, `Input`, `Textarea`, `Select`, `Progress`, `Table`, `Modal`, loading/empty/error states)
  - [x] Typed API client (`lib/api.ts`), shared API types (`types/api.ts`) & `AuthProvider` session context
  - [x] Responsive `DashboardShell`, `TopNav` (theme toggle & live notification bell), and role-aware `Sidebar`
  - *Target commit:* `feat(frontend): build design system, API client, and dashboard shell`

- [x] **Step 13: Public Portal, Auth & Certificate Verification UI** *(Done)*
  - [x] Public landing page, searchable bootcamp catalog, `/bootcamps/[slug]` syllabus detail & trainer showcase
  - [x] Public admissions application / contact inquiry form (`POST /api/public/applications`)
  - [x] Login, Registration, Email Verification, Forgot Password & Reset Password pages
  - [x] Public Certificate Verification pages (`/verify` and `/verify/[code]`)
  - *Target commit:* `feat(frontend): implement public portal, auth pages, and cert verification`

- [x] **Step 14: Student Dashboard & LMS Learning Pages** *(Done)*
  - [x] Student overview dashboard (progress bars, "Continue Learning", graduation readiness, upcoming classes, EWS alerts & announcements)
  - [x] Course & lesson viewer (`/student/courses`, `/student/courses/[courseId]` with video player, PDF/resource downloads, visit tracking & `+10 XP` completion)
  - [x] Live classes room launcher, telemetry attendance heartbeats, recordings archive & personal attendance history (`/student/classes`)
  - *Target commit:* `feat(frontend): implement student dashboard, LMS viewer, and live classes`

- [x] **Step 15: Student Assessments, Projects, Gamification, Certificates & Tuition UI** *(Done)*
  - [x] Assignments submission modal, interactive online quiz runner & grades/feedback transcript (`/student/assessments`)
  - [x] Real-world project milestone tracker & GitHub repo/PR/demo submission UI (`/student/projects`)
  - [x] Cohort leaderboard (with anonymous toggle), XP ledger, study streaks & badges showcase (`/student/leaderboard`)
  - [x] Certificate eligibility/claim/PDF download (`/student/certificates`) & tuition invoices/installment payments/PDF receipts (`/student/invoices`)
  - *Target commit:* `feat(frontend): complete student projects, quizzes, leaderboard, certs, and billing`

- [x] **Step 16: Trainer Dashboard & Teaching Studio** *(Done)*
  - [x] Trainer overview (`/trainer` teaching stats, assigned batches, upcoming classes, EWS & roster progress)
  - [x] Course module/lesson builder & downloadable material linker (`/trainer/curriculum`)
  - [x] Live class scheduler & interactive Attendance Studio (`/trainer/classes`, `/trainer/attendance`)
  - [x] Assignment creation/grading, project PR milestone reviews, cohort EWS counseling & announcements (`/trainer/submissions`, `/trainer/ews`, `/trainer/announcements`)
  - *Target commit:* `feat(frontend): build trainer studio, attendance, and grading workflows`

- [x] **Step 17: Admin & Super Admin Operations Center** *(Done — Frontend Track Complete!)*
  - [x] Admin executive overview with Recharts enrollment trends & cohort performance charts (`/admin`)
  - [x] User, role, and admissions management (`/admin/users`) + bootcamp/batch/trainer assignment & enrollment console (`/admin/bootcamps`)
  - [x] Attendance matrix (`/admin/attendance`), trainer comparison (`/admin/trainers`), EWS center (`/admin/ews`) & broadcasts (`/admin/announcements`)
  - [x] Tuition finances & receipts (`/admin/finances`) + filtered CSV/Excel/PDF report export UI (`/admin/reports`)
  - *Target commit:* `feat(frontend): build admin and super-admin operations dashboards`

---

## Track 3 — Verification, Security Audit & Deployment

- [x] **Step 18: End-to-End Testing, Security Hardening & Deployment Docs** *(Done — All 18 Steps Complete!)*
  - [x] Automated 5-role RBAC, privilege escalation, and IDOR/cohort-isolation security test suite (`tests/rbac_security_e2e.test.ts`)
  - [x] Backend proxy/secret production hardening (`trust proxy`, `assertProductionConfig`) & frontend `error.tsx`, `not-found.tsx`, mobile overflow hardening
  - [x] Deployment & database migration documentation (`DEPLOYMENT.md`) and updated `README.md`
  - *Target commit:* `chore: add end-to-end verification tests and deployment docs`

---

## Daily Git Workflow Reminder

After each step is completed and verified:
```bash
git status
git add .
git commit -m "<target-commit-message>"
git push
```