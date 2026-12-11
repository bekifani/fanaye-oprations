/**
 * Every permission the role and position matrix controls. Each page has a `page.*` key that gates
 * it, and each sensitive action has its own key. Admins hold all of them (see SUPER_ONLY).
 * To add a page: add its key here, gate the route with @RequirePermission and the web route map.
 */
export const PERMISSIONS = [
  // Your work
  { key: 'page.workspace', label: 'My workspace (daily checklist and KPIs)', group: 'Your work' },
  { key: 'page.tasks', label: 'My tasks', group: 'Your work' },
  { key: 'page.performance', label: 'My performance: KPI entries and evidence', group: 'Your work' },
  { key: 'page.kpi_history', label: 'KPI history', group: 'Your work' },
  { key: 'page.attendance', label: 'Attendance: clock in/out and own records', group: 'Your work' },
  { key: 'page.leave', label: 'HR & leave: own requests and balance', group: 'Your work' },
  { key: 'page.notifications', label: 'Notifications', group: 'Your work' },

  // Company
  { key: 'page.overview', label: 'Company overview (first page)', group: 'Company' },
  { key: 'company.view', label: 'See all projects and company-wide data', group: 'Company' },
  { key: 'page.projects', label: 'Project directory', group: 'Company' },
  { key: 'projects.create', label: 'Create projects', group: 'Company' },
  { key: 'projects.manage_all', label: 'Manage any project: team, checklists, KPIs, settings', group: 'Company' },
  { key: 'projects.delete', label: 'Delete projects (super admin only)', group: 'Company' },
  { key: 'page.customers', label: 'Customers and subscriptions', group: 'Company' },
  { key: 'page.approvals', label: 'Approvals queue', group: 'Company' },
  { key: 'page.activity', label: 'Activity logs', group: 'Company' },
  { key: 'page.reports', label: 'Reports', group: 'Company' },
  { key: 'reports.export', label: 'Export and rank reports', group: 'Company' },

  // People
  { key: 'page.employees', label: 'Employee directory and profiles', group: 'People' },
  { key: 'employees.create', label: 'Add employees', group: 'People' },
  { key: 'employees.edit', label: 'Edit employee profiles, managers and status', group: 'People' },
  { key: 'employees.assign_admin', label: 'Grant administrator roles', group: 'People' },
  { key: 'employees.departments', label: 'Create departments', group: 'People' },
  { key: 'attendance.view_all', label: 'See everyone\'s attendance and leave calendar', group: 'People' },
  { key: 'attendance.correct', label: 'Correct attendance records', group: 'People' },
  { key: 'leave.view_all', label: 'See everyone\'s leave requests', group: 'People' },
  { key: 'leave.decide', label: 'Approve or reject leave', group: 'People' },
  { key: 'kpis.review_all', label: 'Review any KPI report, not only direct reports', group: 'People' },

  // Finance
  { key: 'finance.view', label: 'View finance: summary, payroll, payments and costs', group: 'Finance' },
  { key: 'finance.payroll', label: 'Record and change payroll', group: 'Finance' },
  { key: 'finance.payments', label: 'Record sales and subscription payments', group: 'Finance' },
  { key: 'finance.costs', label: 'Record other costs', group: 'Finance' },
  { key: 'dashboard.financials', label: 'See profitability on the overview', group: 'Finance' },

  // Administration
  { key: 'settings.manage', label: 'Change company settings', group: 'Administration' },
  { key: 'permissions.manage', label: 'Change the roles and permissions matrix', group: 'Administration' },
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number]['key'];
export const ALL_PERMISSION_KEYS: string[] = PERMISSIONS.map((p) => p.key);

/** Keys that even administrators only get as super admin. */
export const SUPER_ONLY: string[] = ['projects.delete'];

/** Pages every employee can open by default. */
const SELF_SERVICE: string[] = [
  'page.workspace',
  'page.tasks',
  'page.performance',
  'page.kpi_history',
  'page.attendance',
  'page.leave',
  'page.notifications',
  'page.projects',
  'page.customers',
];

/** Starting grants per company role, applied when the matrix is empty. Admins hold everything anyway. */
export const ROLE_DEFAULTS: Record<string, string[]> = {
  EMPLOYEE: [...SELF_SERVICE],
  MARKETING_MANAGER: [...SELF_SERVICE, 'page.approvals'],
  TECH_LEAD: [...SELF_SERVICE, 'page.overview', 'page.employees', 'page.reports', 'page.approvals'],
  STRATEGY_CUSTOMER_RELATIONS: [...SELF_SERVICE, 'page.overview', 'page.reports', 'page.approvals'],
  SOCIAL_MEDIA_MANAGER: [...SELF_SERVICE, 'page.reports'],
  OPERATIONS_MANAGER: [
    ...SELF_SERVICE,
    'page.overview',
    'company.view',
    'page.employees',
    'employees.edit',
    'attendance.view_all',
    'leave.view_all',
    'page.activity',
    'page.reports',
    'reports.export',
    'projects.create',
    'projects.manage_all',
    'page.approvals',
  ],
  HR_MANAGER: [
    ...SELF_SERVICE,
    'page.overview',
    'company.view',
    'page.employees',
    'employees.create',
    'employees.edit',
    'attendance.view_all',
    'attendance.correct',
    'leave.view_all',
    'leave.decide',
    'page.activity',
    'page.reports',
    'reports.export',
    'page.approvals',
  ],
};
