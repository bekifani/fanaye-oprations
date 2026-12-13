'use client';

import { AuthProvider, ProjectProvider } from '../lib/session';
import { ToastProvider } from './ui';
import { PwaRegister } from './pwa';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <ProjectProvider>
          <PwaRegister />
          {children}
        </ProjectProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
