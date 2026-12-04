'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../lib/session';
import { Alert, Button, Field, errMsg } from '../../components/ui';
import { Logo } from '../../components/Logo';

export default function LoginPage() {
  const { user, login, loading } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace('/');
  }, [user, loading, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
      router.replace('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <aside className="login-brand" aria-hidden="false">
        <Logo product="Operations" variant="light" />
        <div>
          <div className="eyebrow" style={{ color: 'var(--gold)' }}>Company command centre</div>
          <h2 style={{ marginTop: 18 }}>Every project, person and promise in one place.</h2>
          <p>Daily checklists, KPI approvals, attendance, customers and renewals, run from a single calm workspace.</p>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(251, 249, 244, 0.5)' }}>Fanaye Consulting &amp; Engineering</div>
      </aside>

      <main className="login-form-side">
        <div className="card login-card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Sign in</div>
          <h2 style={{ marginBottom: 8 }}>Welcome back</h2>
          <p className="muted small" style={{ marginBottom: 28 }}>Use your company email to continue.</p>

          <form className="stack" onSubmit={onSubmit} noValidate>
            {error && <Alert>{error}</Alert>}
            <Field label="Email" required>
              <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password" required>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <Button size="lg" type="submit" loading={busy} icon={<ArrowRight size={16} />} style={{ width: '100%', marginTop: 4 }}>
              Sign in
            </Button>
          </form>

        </div>
      </main>
    </div>
  );
}
