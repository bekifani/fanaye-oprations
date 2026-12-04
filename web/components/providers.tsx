'use client';

import { AuthProvider, ProjectProvider } from '../lib/session';
import { ToastProvider } from './ui';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <ProjectProvider>{children}</ProjectProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
