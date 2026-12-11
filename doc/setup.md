# Setup & Running Locally

## Prerequisites

- **Node.js 20+**
- **PostgreSQL** running locally on `localhost:5432` (an embedded Postgres setup is also present under `pgbin/`).

Create the database `ops_platform` once, and configure `api/.env`:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ops_platform?schema=public"
```

## First-Time Setup

Run from PowerShell:

```powershell
# 1. Backend API
cd api
npm install
npx prisma generate
npx prisma migrate dev
npm run db:seed
npm run start:dev
```

In a second terminal:

```powershell
# 2. Frontend Web App
cd web
npm install
npm run dev
```

- **API:** `http://localhost:4000/api`
- **Web:** `http://localhost:3000`

## Seeded Development Accounts

All seeded accounts in `api/src/seed.ts` use the password `ChangeMe@123`:

- `admin@company.local` (`SUPER_ADMIN`)
- `ops@company.local` (`OPERATIONS_MANAGER`)
- `hr@company.local` (`HR_MANAGER`)
- `marketing@company.local` (`MARKETING_MANAGER`)
- `sales@company.local`, `support@company.local`, `editor@company.local`, `implementation@company.local` (`EMPLOYEE`)

## Production Checklist & Build Verification

Before deploying to production:
- Replace `JWT_SECRET` in `api/.env` and rotate all seeded passwords.
- Set `CORS_ORIGIN` (API) and `NEXT_PUBLIC_API_URL` (Web) to production URLs.
- Set `NEXT_PUBLIC_SHOW_DEMO=false` in `web/.env.local` to hide demo login chips.
- Back up `UPLOAD_DIR` (default `./uploads` inside `api/`) alongside the PostgreSQL database.

Verify builds with:

```powershell
cd api && npm run build
cd web && npm run build
```
