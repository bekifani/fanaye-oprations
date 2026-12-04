'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api';

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'OPERATIONS_MANAGER' | 'HR_MANAGER' | 'MARKETING_MANAGER' | 'EMPLOYEE';

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  employeeCode: string;
  role: Role;
  jobTitle?: string | null;
  department?: { name: string } | null;
}

export const COMPANY_ROLES: Role[] = ['SUPER_ADMIN', 'ADMIN', 'OPERATIONS_MANAGER', 'HR_MANAGER'];
export const DIRECTORY_ROLES: Role[] = ['SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'OPERATIONS_MANAGER'];
export const ADMIN_ROLES: Role[] = ['SUPER_ADMIN', 'ADMIN'];
export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: 'Super administrator',
  ADMIN: 'Administrator',
  OPERATIONS_MANAGER: 'Operations manager',
  HR_MANAGER: 'HR manager',
  MARKETING_MANAGER: 'Marketing manager',
  EMPLOYEE: 'Employee',
};

export interface ProjectSummary {
  id: string;
  name: string;
  color: string;
  status: string;
  category: string;
  projectManagerId?: string | null;
  operationalManagerId?: string | null;
  marketingManagerId?: string | null;
  _count?: { assignments: number; tasks: number };
}

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setUser(await api<SessionUser>('/auth/me'));
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUnauthorized = () => setUser(null);
    window.addEventListener('ops:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ops:unauthorized', onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<{ token: string; user: SessionUser }>('/auth/login', { method: 'POST', body: { email, password } });
    setToken(r.token);
    setUser(r.user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, logout, refresh }), [user, loading, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

interface ProjectState {
  projects: ProjectSummary[];
  selected: string; // 'company' or a project id
  select: (id: string) => void;
  reloadProjects: () => Promise<void>;
  projectsLoading: boolean;
  selectedProject: ProjectSummary | null;
}

const ProjectContext = createContext<ProjectState | null>(null);
const SELECTED_KEY = 'ops_selected_project';

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [selected, setSelected] = useState<string>('company');

  useEffect(() => {
    const saved = window.localStorage.getItem(SELECTED_KEY);
    if (saved) setSelected(saved);
  }, []);

  const reloadProjects = useCallback(async () => {
    if (!user) return;
    setProjectsLoading(true);
    try {
      setProjects(await api<ProjectSummary[]>('/projects'));
    } finally {
      setProjectsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    reloadProjects();
  }, [reloadProjects]);

  const select = useCallback((id: string) => {
    setSelected(id);
    window.localStorage.setItem(SELECTED_KEY, id);
  }, []);

  const selectedProject = projects.find((p) => p.id === selected) ?? null;
  const value = useMemo(
    () => ({ projects, selected, select, reloadProjects, projectsLoading, selectedProject }),
    [projects, selected, select, reloadProjects, projectsLoading, selectedProject],
  );
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProjects(): ProjectState {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProjects must be used inside ProjectProvider');
  return ctx;
}
