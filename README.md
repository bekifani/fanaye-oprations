# Company Operations Platform

Operations management system for a multi-project company: projects, daily checklists, KPIs with an approval workflow, tasks, attendance and leave, customers and subscriptions, notifications, audit logs, and reports.

- `api/` — NestJS 10 + Prisma 5 + PostgreSQL
- `web/` — Next.js 14 (App Router) + React 18

## Prerequisites

- Node.js 20 or newer
- PostgreSQL running locally on `localhost:5432`

The API reads its connection from `api/.env`:

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ops_platform?schema=public"
```

Create the empty database once (for example in pgAdmin or `psql`): `ops_platform`.

## First-time setup

Run these from the project root in PowerShell.

Set up the API:

```powershell
cd "D:\claude projects\company-ops-platform\api"
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run db:seed
```

Start the API (serves on http://localhost:4000/api):

```powershell
npm run start:dev
```

Set up and start the web app (in a second terminal):

```powershell
cd "D:\claude projects\company-ops-platform\web"
npm install
npm run dev
```

Open http://localhost:3000 and sign in with one of the seeded accounts. The password for every seeded account is `ChangeMe@123`.

Seeded accounts include `admin@company.local`, `ops@company.local`, `hr@company.local`, `marketing@company.local`, `sales@company.local`, `support@company.local`, `editor@company.local` and `implementation@company.local`. Check `api/src/seed.ts` for each account's role.

## Before real use

- Change `JWT_SECRET` in `api/.env`.
- Change every seeded password (sign in and use **Change password**, or reset them from Employees).
- Set `CORS_ORIGIN` and `NEXT_PUBLIC_API_URL` to your real hosts.
- Set `NEXT_PUBLIC_SHOW_DEMO=false` in `web/.env.local` to hide the demo account chips on the login page.
- Evidence uploads are stored in `UPLOAD_DIR` (default `./uploads` inside `api/`). Back this folder up with the database.

## Verification commands

```powershell
cd "D:\claude projects\company-ops-platform\api"
npm run build

cd "D:\claude projects\company-ops-platform\web"
npm run build
```

## Modules

| Area | What it covers |
| --- | --- |
| Workspace | Personal daily view: clock in/out, today's checklist, KPIs, tasks, activity |
| Overview | Company dashboard: people, attendance, KPI health, approvals, renewals, project comparison |
| Projects | Directory, workspace per project, team assignments, checklist items, KPI definitions, settings |
| Checklists | Recurring daily items (workday, calendar day, weekdays, weekly, monthly); MISSED is derived for past dates |
| KPIs | Definitions with weight and target; reports go DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED / REJECTED / REVISION_REQUESTED; only approved results count |
| Approvals | Review queue with evidence, approve, reject, request revision |
| Tasks | Projects' work items with subtasks, comments and evidence |
| Attendance | Clock in/out, breaks, late detection, corrections with a mandatory reason and before/after history, summary |
| Leave | Requests, approvals, calendar, balance per leave type |
| Employees | Directory, profiles, departments, timeline |
| Customers | Accounts, interactions, follow-ups, subscriptions, renewal reminders, monthly recurring revenue |
| Activity | Audit trail with before/after values |
| Reports | Team ranking, project report, CSV exports (KPI, attendance, checklist, tasks, subscriptions) |
| Settings | Working hours and days, holidays, grace minutes, timezone, KPI cap, reminder days, leave allowances |

## Known limits

- The database schema has not been migrated yet. Run `npx prisma migrate dev --name init` once (step above).
- CSV is the only export format. No Excel or PDF.
- Tasks support subtasks only: no recurring tasks and no dependencies.
- KPI achievement uses the current target, not a snapshot taken when each report was submitted.
- Leave balance counts calendar days.
- Dates use the company timezone offset; date keys are stored as UTC midnight.
