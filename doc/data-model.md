# Data Model Summary

The PostgreSQL schema is defined in `api/prisma/schema.prisma` using Prisma 5.

## Core Domain Groups

### People & Access
- **`Department` & `Employee`:** One global identity per employee (`employeeCode`, `email`, `passwordHash`, `role`, `status`, `departmentId`, `managerId`).
- **`RolePermission`:** Stores permission grants keyed by `subjectType` (`ROLE` or `POSITION`), `subject`, and `permission`.

### Projects & Execution
- **`Project` & `ProjectAssignment`:** Projects (`INTERNAL_PRODUCT`, `CLIENT_PROJECT`, `SAAS_PRODUCT`, `MARKETING_INITIATIVE`, `BUSINESS_DEVELOPMENT`, `INTERNAL_OPERATIONS`) with optional `projectManager`, `operationalManager`, and `marketingManager`. Employees are assigned to projects with a `position` name.
- **`ChecklistItem` & `ChecklistCompletion`:** Recurring items scoped by project and position (or specific `assigneeId`), with per-employee daily completion records (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `BLOCKED`, `NOT_APPLICABLE`, `MISSED`).
- **`KpiDefinition` & `KpiSubmission`:** Weighted KPIs (`COUNT`, `PERCENTAGE`, `CURRENCY`, `DURATION`, `BOOLEAN`, `RATING`, `CUSTOM`) with period/aggregation rules and reviewable submissions (`value` vs `approvedValue`).
- **`Task` & `TaskComment`:** Hierarchical tasks (`parentId` self-relation for subtasks) with comments and `management` author flag.
- **`Evidence`:** File metadata (`fileName`, `mimeType`, `sizeBytes`, `storagePath`) linked optionally to a `KpiSubmission`, `ChecklistCompletion`, or `Task`.

### Attendance & Leave
- **`AttendanceRecord` & `AttendanceCorrection`:** Daily clock-in/out and break minutes per employee, plus immutable correction logs (`reason`, `before`, `after`).
- **`LeaveRequest`:** Leave requests (`ANNUAL`, `SICK`, `EMERGENCY`, `UNPAID`, or custom) with approval status and decider tracking.

### Customers & Finance
- **`Customer`, `CustomerInteraction`, & `Subscription`:** Project-scoped customer records, interaction history, and recurring/one-time subscriptions (`billingFrequency`, `amountCents`, `renewalDate`, `paymentStatus`).
- **`PayrollEntry`, `PaymentRecord`, & `CostEntry`:** Monthly employee payroll, incoming customer payments (`SUBSCRIPTION`, `SALE`, `OTHER_INCOME`), and operating costs stored in minor currency units (`*Cents`, default `ETB`).

### System
- **`Notification`:** Per-recipient alerts with `readAt` timestamp.
- **`ActivityLog`:** Unified activity feed and audit trail with `before`/`after` JSON snapshots.
- **`Setting`:** Key/value JSON store (holds the `company` settings object).
