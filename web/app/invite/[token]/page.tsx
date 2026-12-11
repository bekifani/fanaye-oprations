'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { api } from '../../../lib/api';
import { Alert, Button, Field, Loading, errMsg } from '../../../components/ui';
import { Logo } from '../../../components/Logo';

/** The invitee sees who invited them, sets a password, then signs in. */
export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [invite, setInvite] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    api(`/auth/invites/${token}`).then(setInvite).catch((e: unknown) => setError(errMsg(e)));
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Use at least 8 characters');
    if (password !== confirm) return setError('Passwords do not match');
    setBusy(true);
    try {
      await api(`/auth/invites/${token}/accept`, { method: 'POST', body: { password } });
      setDone(true);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <aside className="login-brand">
        <Logo product="Operations" variant="light" />
        <div>
          <div className="eyebrow" style={{ color: 'var(--gold)' }}>You are invited</div>
          <h2 style={{ marginTop: 18 }}>Set your password and step into your workspace.</h2>
          <p>Your position and project are already assigned. Choose a password to activate your account.</p>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(251, 249, 244, 0.5)' }}>Fanaye Consulting &amp; Engineering</div>
      </aside>

      <main className="login-form-side">
        <div className="card login-card">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Join</div>
          {done ? (
            <>
              <h2 style={{ marginBottom: 8 }}>You are all set</h2>
              <p className="muted small" style={{ marginBottom: 20 }}>Your password is saved. Sign in to start.</p>
              <Button size="lg" icon={<ArrowRight size={16} />} style={{ width: '100%' }} onClick={() => router.replace('/login')}>
                Go to sign in
              </Button>
            </>
          ) : error && !invite ? (
            <Alert>{error}</Alert>
          ) : !invite ? (
            <Loading rows={3} />
          ) : (
            <>
              <h2 style={{ marginBottom: 8 }}>Welcome, {invite.fullName}</h2>
              <p className="muted small" style={{ marginBottom: 20 }}>
                {invite.email} · {invite.jobTitle ?? invite.role}
                {invite.positions?.length ? ` · ${invite.positions.join(', ')}` : ''}
              </p>
              <form className="stack" onSubmit={onSubmit} noValidate>
                {error && <Alert>{error}</Alert>}
                <Field label="New password" required>
                  <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </Field>
                <Field label="Confirm password" required>
                  <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
                </Field>
                <Button size="lg" type="submit" loading={busy} icon={<ArrowRight size={16} />} style={{ width: '100%', marginTop: 4 }}>
                  Set password
                </Button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
