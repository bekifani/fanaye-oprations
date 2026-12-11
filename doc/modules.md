# Functional Modules & Workflows

| Module | Route(s) | Summary |
| --- | --- | --- |
| **Overview** | `/` | Company-wide dashboard: headcount, attendance health, KPI performance, pending approvals, upcoming subscription renewals, project comparisons, and (when permitted) profitability. |
| **My Workspace** | `/workspace` | Personal daily hub: clock in/out, today's checklist items, assigned KPIs, tasks, and recent activity. |
| **Projects** | `/projects`, `/projects/[id]` | Project directory and per-project workspaces with category, status, managers (project, operational, marketing), team assignments by position, checklists, KPIs, and settings. |
| **Daily Checklists** | `/workspace`, `/projects/[id]` | Recurring operational items (`EVERY_WORKDAY`, `EVERY_CALENDAR_DAY`, `SELECTED_WEEKDAYS`, `WEEKLY`, `MONTHLY`) with optional due time and evidence requirement. `MISSED` status is derived for past dates. |
| **KPIs & Approvals** | `/kpis`, `/kpis/history`, `/approvals` | KPI definitions with measurement type, target, period (`DAILY`, `WEEKLY`, `MONTHLY`, `QUARTERLY`), aggregation (`SUM`, `AVERAGE`, `LATEST`), weight, and achievement cap (`maxContribution`, default `150%`). Submissions move through `DRAFT` → `SUBMITTED` → `UNDER_REVIEW` → `APPROVED` / `REJECTED` / `REVISION_REQUESTED`. Only approved values count toward scores. |
| **Tasks** | `/tasks`, `/tasks/[id]` | Project tasks with status (`NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `DONE`, `SKIPPED`), priority, due dates, subtasks (`parentId`), comments (with `management` flag), and evidence attachments. |
| **Attendance & Leave** | `/attendance`, `/leave` | Company-wide clock in/out, break tracking, late detection against `workStart` + `graceMinutes`, and manager corrections with a mandatory reason and `before`/`after` audit history. Leave management covers requests, approvals/rejections, team calendar, and annual balances per leave type. |
| **Employees** | `/employees`, `/employees/[id]` | Employee directory, profiles, departments, reporting lines (`managerId`), employment status, and individual activity timelines. |
| **Customers & Subscriptions** | `/customers`, `/customers/[id]` | CRM pipeline (`LEAD` → `PROSPECT` → `ONBOARDING` → `ACTIVE` / `INACTIVE` / `SUSPENDED` / `CHURNED`), interaction logs (`CALL`, `EMAIL`, `MEETING`, etc.) with follow-ups, subscriptions, and renewal reminders. |
| **Finance** | `/finance` | Tracks monthly `PayrollEntry` (base, allowances, deductions, net), customer `PaymentRecord` (`SUBSCRIPTION`, `SALE`, `OTHER_INCOME`), and operating `CostEntry` (rent, tools, ads, etc.) in minor units (`*Cents`, default currency `ETB`). |
| **Activity Logs** | `/activity` | Unified company activity feed and audit trail with before/after JSON diffs. |
| **Reports** | `/reports` | Team rankings, project reports, and CSV exports (KPIs, attendance, checklists, tasks, subscriptions). |
| **Notifications** | `/notifications` | In-app notifications for reviews, renewals, and assignments with read tracking. |
| **Roles & Permissions** | `/roles` | Interactive matrix to configure role and position permissions (`RolePermission`). |
| **Settings** | `/settings` | Company configuration: name, timezone offset, working hours/days, holidays, grace minutes, KPI achievement cap, renewal reminder days, and leave allowances. |
