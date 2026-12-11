# Company Operations Platform — Documentation

The **Company Operations Platform** is an internal operations management system for a multi-project company. It unifies project execution, daily checklists, KPI tracking with an approval workflow, task management, attendance and leave, CRM/subscriptions, company finance, and role/position-based access control.

## Tech Stack

- **Backend (`api/`):** NestJS 10, Prisma 5, PostgreSQL, JWT (`@nestjs/jwt`), `bcryptjs`, `class-validator`
- **Frontend (`web/`):** Next.js 14 (App Router), React 18, TypeScript, `recharts`, `lucide-react`
- **Local Database (`pgbin/`):** Embedded PostgreSQL binaries/data directory for local development

## Repository Layout

| Path | Purpose |
| --- | --- |
| `api/` | NestJS REST API (`/api` global prefix), Prisma schema, migrations, and seed script |
| `web/` | Next.js 14 web application (`app/(app)` authenticated shell + `app/login`) |
| `pgbin/` | Local embedded PostgreSQL instance (`@embedded-postgres`) |
| `doc/` | Project documentation |

## Documentation Index

- [Overview & Architecture](./architecture.md) — Backend/frontend architecture, authentication, permission matrix, and key design patterns
- [Modules & Workflows](./modules.md) — Brief guide to every functional module and its core workflow
- [Data Model](./data-model.md) — Summary of the PostgreSQL/Prisma schema, models, and enums
- [Setup & Running](./setup.md) — Prerequisites, environment variables, database setup, seeded accounts, and build commands
