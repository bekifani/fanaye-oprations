'use client';

import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/session';
import { Shell } from '@/components/shell';
import { Loading } from '@/components/ui';

/** Everything inside (app) requires a signed-in user. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="content" style={{ maxWidth: 720 }}>
        <Loading rows={5} />
      </div>
    );
  }
  // Suspense is required because Shell reads the ?tab= query with useSearchParams.
  return (
    <Suspense fallback={null}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
