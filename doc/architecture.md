# Architecture & Security

## High-Level Design

The platform is split into a standalone REST API (`api/`) and a client-driven Next.js frontend (`web/`).

- **API (`api/src/`):**
  - Global prefix `/api` (default port `4000`).
  - Global `ValidationPipe` with `whitelist: true` and `transform: true`.
  - CORS configured via `CORS_ORIGIN` (defaults to `http://localhost:3000`).
  - Modular NestJS architecture: `AuthModule`, `EmployeesModule`, `ProjectsModule`, `ChecklistsModule`, `KpisModule`, `EvidenceModule`, `AttendanceModule`, `TasksModule`, `CustomersModule`, `ActivityModule`, `SettingsModule`, `DashboardModule`, `ReportsModule`, `PermissionsModule`, `FinanceModule`, `CommonModule`, and `PrismaModule`.
- **Web (`web/`):**
  - Next.js 14 App Router (`web/app/(app)/`) wrapped in a shared `Shell` component (`web/components/shell.tsx`) with collapsible sidebar navigation, route-level permission gating (`PAGE_GATES`), and a `localStorage`-stored bearer token (`ops_token`).
  - Communicates with the API via `web/lib/api.ts` (`NEXT_PUBLIC_API_URL`, defaulting to `http://localhost:4000/api`).

## Authentication & Authorization

1. **JWT Authentication (`JwtAuthGuard`):**
   - Registered globally in `AppModule`.
   - Every route requires a `Bearer` token unless decorated with `@Public()`.
   - Verifies the token, resolves the user's effective permission set, and attaches `{ sub, role, perms }` to `request.user`.
2. **Role & Position Permission Matrix (`PermissionGuard` & `PermissionsService`):**
   - Permissions are defined in `api/src/permissions/permission-keys.ts` (`page.*` keys for pages and action keys like `projects.create`, `finance.payroll`, `attendance.correct`).
   - Grants can be assigned both by **company role** (`SUPER_ADMIN`, `ADMIN`, `OPERATIONS_MANAGER`, `HR_MANAGER`, `MARKETING_MANAGER`, `EMPLOYEE`) and by **project position** (`RolePermission` table).
   - `SUPER_ADMIN` holds all permissions, including `projects.delete` (`SUPER_ONLY`).
   - On the frontend, `Shell` filters navigation items and blocks unauthorized page routes using the same permission keys.

## Timezone, Dates & Evidence

- **Company Timezone:** Configured in `SettingsService` (`timezoneOffsetMinutes`, default `180` for UTC+3). Date keys (`YYYY-MM-DD`) are stored as UTC midnight (`@db.Date`).
- **Evidence Uploads:** Files attached to KPI submissions, checklist completions, or tasks are stored on disk under `UPLOAD_DIR` (default `./uploads` inside `api/`) and tracked in the `Evidence` table.
- **Audit Trail:** `ActivityService` writes `ActivityLog` records with `actorId`, `subjectId`, `projectId`, `entityType`, `entityId`, and `before` / `after` JSON snapshots for key mutations.
