'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronsLeft,
  ClipboardCheck,
  Clock,
  FolderKanban,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Repeat,
  Settings,
  ShieldCheck,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth, useProjects, ROLE_LABEL } from '../lib/session';
import { api } from '../lib/api';
import { todayLong } from '../lib/format';
import { Alert, Avatar, Loading, ProjectLogo } from './ui';
import { usePermissions } from '../lib/permissions';
import { LogoMark } from './Logo';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string }>;
  /** Permission from the role and position matrix that shows this item. */
  perm: string;
};

const NAV: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Workspace',
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard, perm: 'page.overview' },
      { href: '/workspace', label: 'My Workspace', icon: Briefcase, perm: 'page.workspace' },
      { href: '/tasks', label: 'My Tasks', icon: CheckSquare, perm: 'page.tasks' },
      { href: '/kpis', label: 'My Performance', icon: Target, perm: 'page.performance' },
      { href: '/kpis/history', label: 'KPI History', icon: History, perm: 'page.kpi_history' },
    ],
  },
  {
    title: 'Company',
    items: [
      { href: '/employees', label: 'Employees', icon: Users, perm: 'page.employees' },
      { href: '/attendance', label: 'Attendance', icon: Clock, perm: 'page.attendance' },
      { href: '/leave', label: 'HR & Leave', icon: CalendarDays, perm: 'page.leave' },
      { href: '/activity', label: 'Activity Logs', icon: History, perm: 'page.activity' },
      { href: '/reports', label: 'Reports', icon: BarChart3, perm: 'page.reports' },
    ],
  },
  {
    title: 'Projects',
    items: [{ href: '/projects', label: 'All Projects', icon: FolderKanban, perm: 'page.projects' }],
  },
  {
    title: 'Business operations',
    items: [
      { href: '/customers', label: 'Customers', icon: Building2, perm: 'page.customers' },
      { href: '/customers?tab=renewals', label: 'Subscriptions', icon: Repeat, perm: 'page.customers' },
      { href: '/finance', label: 'Finance', icon: Wallet, perm: 'finance.view' },
    ],
  },
  {
    title: 'Management',
    items: [
      { href: '/approvals', label: 'Approvals', icon: ClipboardCheck, perm: 'page.approvals' },
      { href: '/roles', label: 'Roles & Permissions', icon: ShieldCheck, perm: 'permissions.manage' },
      { href: '/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
    ],
  },
];

/** Every page and the permission that opens it. The first match wins. Pages not listed are open to all signed-in users. */
const PAGE_GATES: Array<{ path: string; perm: string; exact?: boolean }> = [
  { path: '/', perm: 'page.overview', exact: true },
  { path: '/workspace', perm: 'page.workspace' },
  { path: '/tasks', perm: 'page.tasks' },
  { path: '/kpis/history', perm: 'page.kpi_history' },
  { path: '/kpis', perm: 'page.performance' },
  { path: '/employees', perm: 'page.employees', exact: true },
  { path: '/attendance', perm: 'page.attendance' },
  { path: '/leave', perm: 'page.leave' },
  { path: '/activity', perm: 'page.activity' },
  { path: '/reports', perm: 'page.reports' },
  { path: '/projects', perm: 'page.projects' },
  { path: '/customers', perm: 'page.customers' },
  { path: '/approvals', perm: 'page.approvals' },
  { path: '/finance', perm: 'finance.view' },
  { path: '/roles', perm: 'permissions.manage' },
  { path: '/settings', perm: 'settings.manage' },
  { path: '/notifications', perm: 'page.notifications' },
];

function gateFor(pathname: string) {
  return PAGE_GATES.find((g) => (g.exact ? pathname === g.path : pathname === g.path || pathname.startsWith(g.path + '/')));
}

const TITLES: Array<[string, string]> = [
  ['/workspace', 'My Workspace'],
  ['/tasks', 'Tasks'],
  ['/projects', 'Projects'],
  ['/employees', 'Employees'],
  ['/attendance', 'Attendance'],
  ['/leave', 'HR & Leave'],
  ['/kpis/history', 'KPI History'],
  ['/kpis', 'KPI Management'],
  ['/approvals', 'Approvals'],
  ['/customers', 'Customers'],
  ['/activity', 'Activity Logs'],
  ['/reports', 'Reports'],
  ['/settings', 'Settings'],
  ['/notifications', 'Notifications'],
  ['/finance', 'Finance'],
  ['/roles', 'Roles & Permissions'],
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { can, loading: permsLoading } = usePermissions();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const currentTab = useSearchParams().get('tab');

  useEffect(() => {
    setCollapsed(window.localStorage.getItem('ops_sidebar') === 'collapsed');
  }, []);
  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  if (!user) return null;

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem('ops_sidebar', next ? 'collapsed' : 'expanded');
  };

  const gate = gateFor(pathname);
  const current = TITLES.find(([p]) => pathname === p || (p !== '/' && pathname.startsWith(p + '/')))?.[1] ?? (pathname === '/' ? 'Overview' : '');

  return (
    <div className="app" data-collapsed={collapsed ? 'true' : 'false'} data-nav-open={navOpen ? 'true' : 'false'}>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">
          <LogoMark variant="light" className="brand-mark" />
          <div>
            <div className="brand-name">Fanaye</div>
            <div className="brand-sub">Operations</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((section) => {
            const items = section.items.filter((i) => can(i.perm));
            if (items.length === 0) return null;
            return (
              <div key={section.title}>
                <div className="nav-section-title">{section.title}</div>
                {items.map((item) => {
                  const [base, query] = item.href.split('?');
                  const hrefTab = query ? new URLSearchParams(query).get('tab') : null;
                  const onPath = base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(base + '/');
                  // Items that share a path (Customers / Subscriptions) are told apart by the ?tab= query.
                  const active = onPath && (hrefTab ? currentTab === hrefTab : !(base === '/customers' && currentTab === 'renewals'));
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="nav-link"
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon size={18} />
                      <span className="nav-label">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <button className="nav-link" style={{ width: '100%', background: 'none', border: 0, cursor: 'pointer' }} onClick={toggleCollapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <ChevronsLeft size={18} style={{ transform: collapsed ? 'rotate(180deg)' : undefined }} />
            <span className="nav-label">{collapsed ? 'Expand' : 'Collapse'}</span>
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="icon-btn mobile-only" onClick={() => setNavOpen((v) => !v)} aria-label="Open navigation">
            <Menu size={18} />
          </button>
          <div className="topbar-title">
            <div className="crumbs">{todayLong()}</div>
            <div style={{ fontWeight: 600 }}>{current}</div>
          </div>
          <ProjectSwitcher />
          <div className="topbar-right">
            <NotificationsButton />
            <UserMenu />
          </div>
        </header>
        <main className="content" id="main">
          {gate && permsLoading ? (
            <Loading rows={3} />
          ) : gate && !can(gate.perm) ? (
            <Alert tone="warning">You do not have access to this page. An administrator can change your permissions under Roles &amp; Permissions.</Alert>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

function ProjectSwitcher() {
  const { user } = useAuth();
  const { projects, selected, select, selectedProject } = useProjects();
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!user) return null;
  const label = selected === 'company' ? 'Company overview' : selectedProject?.name ?? 'Select project';
  return (
    <div className="project-select" ref={ref}>
      <button className="project-trigger" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {selected === 'company' ? <span className="logo" style={{ background: 'var(--text)' }}>C</span> : <ProjectLogo name={label} color={selectedProject?.color} />}
        <span className="grow" style={{ textAlign: 'left' }}>
          <span className="truncate" style={{ display: 'block', fontWeight: 550 }}>{label}</span>
          {selectedProject && <span className="caption">{selectedProject.status.replace(/_/g, ' ').toLowerCase()}</span>}
        </span>
        <ChevronDown size={16} className="faint" />
      </button>
      {open && (
        <div className="project-menu" role="listbox" aria-label="Select project">
          {can('company.view') && (
            <>
              <div className="project-menu-label">Overview</div>
              <button role="option" aria-selected={selected === 'company'} className="project-option" onClick={() => { select('company'); setOpen(false); }}>
                <span className="logo" style={{ background: 'var(--text)' }}>C</span>
                <span>Company overview</span>
              </button>
            </>
          )}
          <div className="project-menu-label">Projects</div>
          {projects.length === 0 && <div className="small muted" style={{ padding: 8 }}>No projects assigned to you yet.</div>}
          {projects.map((p) => (
            <button key={p.id} role="option" aria-selected={selected === p.id} className="project-option" onClick={() => { select(p.id); setOpen(false); }}>
              <ProjectLogo name={p.name} color={p.color} />
              <span className="grow truncate">{p.name}</span>
              <span className="caption">{p.status.replace(/_/g, ' ').toLowerCase()}</span>
            </button>
          ))}
          <div className="hr" style={{ margin: '6px 0' }} />
          <Link href="/projects" className="project-option small" onClick={() => setOpen(false)}>
            <FolderKanban size={16} /> <span>Project directory</span>
          </Link>
        </div>
      )}
    </div>
  );
}

function NotificationsButton() {
  const [count, setCount] = useState(0);
  const pathname = usePathname();
  useEffect(() => {
    api<{ count: number }>('/notifications/unread-count').then((r) => setCount(r.count)).catch(() => undefined);
  }, [pathname]);
  return (
    <Link href="/notifications" className="icon-btn" aria-label={`Notifications, ${count} unread`}>
      <Bell size={18} />
      {count > 0 && <span className="dot-badge">{count > 99 ? '99+' : count}</span>}
    </Link>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!user) return null;
  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className="icon-btn" style={{ width: 'auto', padding: '0 6px 0 2px', gap: 8, display: 'inline-flex' }} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu">
        <Avatar name={user.fullName} />
      </button>
      {open && (
        <div className="project-menu" role="menu" style={{ right: 0, left: 'auto', width: 260 }}>
          <div style={{ padding: '8px' }}>
            <div style={{ fontWeight: 600 }}>{user.fullName}</div>
            <div className="caption">{user.email}</div>
            <div className="small muted" style={{ marginTop: 4 }}>{ROLE_LABEL[user.role]}{user.jobTitle ? ` · ${user.jobTitle}` : ''}</div>
          </div>
          <div className="hr" style={{ margin: '6px 0' }} />
          <Link href="/employees/me" className="project-option small" onClick={() => setOpen(false)} role="menuitem">
            <Users size={16} /> My profile
          </Link>
          <Link href="/settings?tab=password" className="project-option small" onClick={() => setOpen(false)} role="menuitem">
            <Settings size={16} /> Change password
          </Link>
          <button className="project-option small" role="menuitem" onClick={() => { logout(); router.replace('/login'); }}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
