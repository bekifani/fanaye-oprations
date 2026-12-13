'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  ListChecks,
  ChevronDown,
  ChevronsLeft,
  ClipboardCheck,
  Clock,
  ClipboardList,
  FolderKanban,
  Hash,
  History,
  Home,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Coffee,
  NotebookPen,
  PanelLeftOpen,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth, useProjects, ROLE_LABEL } from '../lib/session';
import { api } from '../lib/api';
import { todayLong } from '../lib/format';
import { Alert, Avatar, Loading, ProjectLogo, errMsg, useToast } from './ui';
import { usePermissions } from '../lib/permissions';
import { notifyClockChange, useClock } from '../lib/clock';
import { AttendanceReminders } from './attendance-reminders';
import { PwaInstallButton, PwaInstallCard } from './pwa';
import { projectEmoji } from './Logo';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string }>;
  perm: string;
};

type RailGroup = {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string }>;
  items: NavItem[];
};

const NAV: RailGroup[] = [
  {
    id: 'workspace',
    label: 'Home',
    icon: Home,
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard, perm: 'page.overview' },
      { href: '/workspace', label: 'My Workspace', icon: Briefcase, perm: 'page.workspace' },
      { href: '/notes', label: 'Notes', icon: NotebookPen, perm: 'page.workspace' },
      { href: '/tasks', label: 'My Tasks', icon: ListChecks, perm: 'page.tasks' },
      { href: '/kpis', label: 'My Performance', icon: Target, perm: 'page.performance' },
      { href: '/kpis/history', label: 'KPI History', icon: History, perm: 'page.kpi_history' },
      { href: '/notifications', label: 'Notifications', icon: Bell, perm: 'page.notifications' },
    ],
  },
  {
    id: 'company',
    label: 'Team',
    icon: Users,
    items: [
      { href: '/employees', label: 'Employees', icon: Users, perm: 'page.employees' },
      { href: '/checklists', label: 'Checklist matrix', icon: ClipboardList, perm: 'page.workspace' },
      { href: '/attendance', label: 'Attendance', icon: Clock, perm: 'page.attendance' },
      { href: '/leave', label: 'HR & Leave', icon: CalendarDays, perm: 'page.leave' },
      { href: '/activity', label: 'Activity Logs', icon: History, perm: 'page.activity' },
      { href: '/reports', label: 'Reports', icon: BarChart3, perm: 'page.reports' },
    ],
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: FolderKanban,
    items: [{ href: '/projects', label: 'All Projects', icon: FolderKanban, perm: 'page.projects' }],
  },
  {
    id: 'business',
    label: 'Business',
    icon: Building2,
    items: [
      { href: '/customers', label: 'Customers', icon: Building2, perm: 'page.customers' },
      { href: '/customers?tab=renewals', label: 'Subscriptions', icon: Repeat, perm: 'page.customers' },
      { href: '/finance', label: 'Finance', icon: Wallet, perm: 'finance.view' },
    ],
  },
  {
    id: 'management',
    label: 'Manage',
    icon: ShieldCheck,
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
  { path: '/notes', perm: 'page.workspace' },
  { path: '/tasks', perm: 'page.tasks' },
  { path: '/kpis/history', perm: 'page.kpi_history' },
  { path: '/kpis', perm: 'page.performance' },
  { path: '/employees', perm: 'page.employees', exact: true },
  { path: '/checklists', perm: 'page.workspace' },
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
  ['/notes', 'Notes'],
  ['/tasks', 'Tasks'],
  ['/projects', 'Projects'],
  ['/employees', 'Employees'],
  ['/checklists', 'Checklist matrix'],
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

function isLinkActive(href: string, pathname: string, currentTab: string | null) {
  const [base, query] = href.split('?');
  const hrefTab = query ? new URLSearchParams(query).get('tab') : null;
  const onPath = base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(base + '/');
  return onPath && (hrefTab ? currentTab === hrefTab : !(base === '/customers' && currentTab === 'renewals'));
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { can, loading: permsLoading } = usePermissions();
  const { projects, selected, select } = useProjects();
  const pathname = usePathname();
  const router = useRouter();
  const currentTab = useSearchParams().get('tab');

  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [activeRail, setActiveRail] = useState<string>('workspace');
  const [isNavigating, startNavigation] = useTransition();

  // Prefetch every in-app destination once, so clicks navigate instantly.
  useEffect(() => {
    const hrefs = [
      ...NAV.flatMap((g) => g.items.map((i) => i.href.split('?')[0])),
      ...projects.map((p: any) => `/projects/${p.id}`),
      '/projects',
      '/notifications',
      '/employees/me',
    ];
    Array.from(new Set(hrefs)).forEach((h) => router.prefetch(h));
  }, [router, projects]);

  /** Client-side navigation with a pending state so the click feels instant. */
  const go = (href: string) => {
    startNavigation(() => router.push(href));
    setNavOpen(false);
  };

  useEffect(() => {
    setCollapsed(window.localStorage.getItem('ops_sidebar') === 'collapsed');
  }, []);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  const visibleGroups = useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter((i) => can(i.perm)),
      })).filter((g) => g.items.length > 0),
    [can],
  );

  // Sync active rail section to the current route when navigating
  useEffect(() => {
    const matched = visibleGroups.find((g) => g.items.some((i) => isLinkActive(i.href, pathname, currentTab)));
    if (matched) setActiveRail(matched.id);
  }, [pathname, currentTab, visibleGroups]);

  if (!user) return null;

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem('ops_sidebar', next ? 'collapsed' : 'expanded');
  };

  const handleRailClick = (group: RailGroup) => {
    // Highlight immediately; keep it if we navigate, restore if we only revealed the panel.
    setActiveRail(group.id);
    if (collapsed) {
      setCollapsed(false);
      window.localStorage.setItem('ops_sidebar', 'expanded');
    }
    const alreadyInGroup = group.items.some((i) => isLinkActive(i.href, pathname, currentTab));
    if (!alreadyInGroup && group.items[0]) {
      go(group.items[0].href);
    }
  };

  const currentGroup = visibleGroups.find((g) => g.id === activeRail) ?? visibleGroups[0];
  const gate = gateFor(pathname);
  const currentTitle = TITLES.find(([p]) => pathname === p || (p !== '/' && pathname.startsWith(p + '/')))?.[1] ?? (pathname === '/' ? 'Overview' : '');

  return (
    <div className="app-shell" data-collapsed={collapsed ? 'true' : 'false'} data-nav-open={navOpen ? 'true' : 'false'}>
      <AttendanceReminders />
      <PwaInstallCard />
      {isNavigating && <div className="nav-progress" aria-hidden />}
      {/* Full-width compact topbar */}
      <header className="topbar">
        <div className="topbar-left">
          <button className="icon-btn mobile-only" onClick={() => setNavOpen((v) => !v)} aria-label="Open navigation">
            <Menu size={18} />
          </button>
          <ProjectSwitcher />
        </div>

        <QuickJump groups={visibleGroups} projects={projects} />

        <div className="topbar-right">
          <HeaderClock />
          <span className="topbar-date small muted">{todayLong()}</span>
          <NotificationsButton />
          <UserMenu />
        </div>
      </header>

      {/* 3-pane workspace frame: Far-left Rail | Separated Sidebar Panel | Main Content Panel */}
      <div className="workspace-frame">
        {/* 1. Far-left icon rail (always visible on desktop) */}
        <aside className="rail" aria-label="Workspace sections">
          <nav className="rail-nav">
            {visibleGroups.map((group) => {
              const Icon = group.icon;
              const isSelected = currentGroup?.id === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  className="rail-item"
                  data-active={isSelected ? 'true' : 'false'}
                  onClick={() => handleRailClick(group)}
                  title={group.label}
                >
                  <span className="rail-icon">
                    <Icon size={18} />
                  </span>
                  <span className="rail-label">{group.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="rail-foot">
            <button
              type="button"
              className="rail-item"
              onClick={toggleCollapsed}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <span className="rail-icon">
                {collapsed ? <PanelLeftOpen size={18} /> : <ChevronsLeft size={18} />}
              </span>
              <span className="rail-label">{collapsed ? 'Open' : 'Hide'}</span>
            </button>
          </div>
        </aside>

        {/* 2. Separated collapsible secondary sidebar panel */}
        <aside className="sidebar-panel" aria-label="Section navigation">
          <div className="sidebar-panel-head">
            <span className="sidebar-panel-title">{currentGroup?.label ?? 'Workspace'}</span>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <ChevronsLeft size={16} />
            </button>
          </div>

          <div className="sidebar-panel-scroll">
            {currentGroup && (
              <div className="panel-group">
                {currentGroup.items.map((item) => {
                  const active = isLinkActive(item.href, pathname, currentTab);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      className="panel-link"
                      aria-current={active ? 'page' : undefined}
                    >
                      <span className={`panel-icon${item.href === '/tasks' ? ' panel-icon-accent' : ''}`}><Icon size={14} /></span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}

            <div className="panel-divider" />

            <div className="panel-group">
              <div className="panel-section-head">
                <span>Projects</span>
                {can('page.projects') && (
                  <Link href="/projects" className="caption" title="All projects">
                    All
                  </Link>
                )}
              </div>
              {projects.length === 0 ? (
                <div className="caption" style={{ padding: '4px 10px' }}>No projects assigned</div>
              ) : (
                projects.map((p) => {
                  const activeProj = pathname === `/projects/${p.id}` || selected === p.id;
                  return (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      prefetch
                      onClick={() => select(p.id)}
                      className="panel-link"
                      aria-current={pathname === `/projects/${p.id}` ? 'page' : undefined}
                      style={{ opacity: activeProj ? 1 : 0.7, fontWeight: activeProj ? 600 : undefined }}
                    >
                      <Hash size={14} aria-hidden style={{ flexShrink: 0 }} />
                      {projectEmoji(p.name) && <span aria-hidden style={{ flexShrink: 0 }}>{projectEmoji(p.name)}</span>}
                      <span className="truncate">{p.name}</span>
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          <div className="sidebar-panel-foot">
            <Link href="/employees/me" className="panel-user">
              <Avatar name={user.fullName} size="sm" />
              <div style={{ minWidth: 0 }}>
                <div className="small truncate" style={{ fontWeight: 600 }}>{user.fullName}</div>
                <div className="caption truncate">{ROLE_LABEL[user.role]}</div>
              </div>
            </Link>
          </div>
        </aside>

        {/* 3. Separated main content panel */}
        <div className="main-panel">
          <div className="main-panel-bar">
            <div className="row" style={{ gap: 8 }}>
              {collapsed && (
                <button
                  type="button"
                  className="icon-btn icon-btn-sm desktop-only"
                  onClick={toggleCollapsed}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                >
                  <PanelLeftOpen size={16} />
                </button>
              )}
              <span className="small muted">{currentGroup?.label ?? 'Workspace'}</span>
              <span className="faint small">/</span>
              <span className="small" style={{ fontWeight: 600 }}>{currentTitle}</span>
            </div>
          </div>

          <div className="content-scroll" id="main">
            <main className="content">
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
      </div>
    </div>
  );
}

function QuickJump({
  groups,
  projects,
}: {
  groups: RailGroup[];
  projects: Array<{ id: string; name: string; color?: string }>;
}) {
  const router = useRouter();
  const { select } = useProjects();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const matchedPages = groups
    .flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })))
    .filter((i) => !q || i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q))
    .slice(0, 6);
  const matchedProjects = projects.filter((p) => !q || p.name.toLowerCase().includes(q)).slice(0, 4);

  return (
    <div className="topbar-search" ref={ref}>
      <div className="topbar-search-box">
        <Search size={14} className="muted" />
        <input
          ref={inputRef}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search pages or projects… (Ctrl+K)"
          aria-label="Quick search"
        />
      </div>
      {open && (matchedPages.length > 0 || matchedProjects.length > 0) && (
        <div className="project-menu" style={{ width: '100%', top: 'calc(100% + 6px)' }}>
          {matchedPages.length > 0 && (
            <>
              <div className="project-menu-label">Pages</div>
              {matchedPages.map((p) => (
                <button
                  key={p.href}
                  type="button"
                  className="project-option small"
                  onClick={() => {
                    router.push(p.href);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  <span className="grow">{p.label}</span>
                  <span className="caption">{p.group}</span>
                </button>
              ))}
            </>
          )}
          {matchedProjects.length > 0 && (
            <>
              <div className="project-menu-label">Projects</div>
              {matchedProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="project-option small"
                  onClick={() => {
                    select(p.id);
                    router.push(`/projects/${p.id}`);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  <span className="panel-dot" style={{ background: p.color || 'var(--brand)' }} />
                  <span className="grow">{p.name}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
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
  const label = selected === 'company' ? 'Fanaye Operations' : selectedProject?.name ?? 'Select project';
  return (
    <div className="project-select" ref={ref}>
      <button className="project-trigger project-trigger-compact" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {selected === 'company' ? <ProjectLogo name="Fanaye" /> : <ProjectLogo name={label} color={selectedProject?.color} />}
        <span className="truncate" style={{ fontWeight: 600, fontSize: 13 }}>{label}</span>
        <ChevronDown size={14} className="faint" />
      </button>
      {open && (
        <div className="project-menu" role="listbox" aria-label="Select project">
          {can('company.view') && (
            <>
              <div className="project-menu-label">Overview</div>
              <button role="option" aria-selected={selected === 'company'} className="project-option" onClick={() => { select('company'); setOpen(false); }}>
                <ProjectLogo name="Fanaye" />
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

function HeaderClock() {
  const clock = useClock();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function act(path: string, done: string) {
    setBusy(true);
    try {
      await api(path, { method: 'POST' });
      toast.success(done);
      notifyClockChange();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  if (clock.loading) return null;

  return (
    <div className="topbar-clock">
      {clock.clockedIn ? (
        <>
          <span className="topbar-clock-status">
            <span className="topbar-clock-dot" aria-hidden />
            {clock.onBreak ? 'On break' : 'Clocked in'}
          </span>
          {clock.onBreak ? (
            <button type="button" className="topbar-clock-btn ghost" disabled={busy} onClick={() => act('/attendance/break/end', 'Break ended')}>
              End break
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn"
              disabled={busy}
              title="Start lunch break"
              aria-label="Start lunch break"
              onClick={() => act('/attendance/break/start', 'Break started')}
            >
              <Coffee size={16} />
            </button>
          )}
          <button type="button" className="topbar-clock-btn out" disabled={busy} onClick={() => act('/attendance/clock-out', 'Clocked out')}>
            Clock out
          </button>
        </>
      ) : (
        <button type="button" className="topbar-clock-btn in" disabled={busy} onClick={() => act('/attendance/clock-in', 'Clocked in')}>
          <LogIn size={14} />
          Clock in
        </button>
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
      <Bell size={17} />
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
      <button className="icon-btn" style={{ width: 'auto', padding: '0 4px', gap: 8, display: 'inline-flex' }} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu">
        <Avatar name={user.fullName} size="sm" />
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
          <PwaInstallButton />
          <button className="project-option small" role="menuitem" onClick={() => { logout(); router.replace('/login'); }}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
