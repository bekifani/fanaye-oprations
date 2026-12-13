'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Alert, errMsg } from '@/components/ui';
import { LogoMark } from '@/components/Logo';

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

  const meta = invite
    ? [invite.email, invite.jobTitle ?? invite.role, invite.positions?.length ? invite.positions.join(', ') : null]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <main className="login-page">
      <div className="login-column">
        <div className="login-brandline">
          <LogoMark className="login-mark-img" />
        </div>

        {done ? (
          <>
            <h1 className="login-title">You are all set</h1>
            <p className="login-terms" style={{ marginTop: -10, marginBottom: 22 }}>
              Your password is saved. Sign in to start.
            </p>
            <button className="login-primary" type="button" onClick={() => router.replace('/login')}>
              <ArrowRight size={16} />
              Continue to sign in
            </button>
          </>
        ) : error && !invite ? (
          <>
            <h1 className="login-title">Invitation unavailable</h1>
            <Alert>{error}</Alert>
            <button className="login-primary" type="button" onClick={() => router.replace('/login')} style={{ marginTop: 16 }}>
              Go to sign in
            </button>
          </>
        ) : !invite ? (
          <>
            <h1 className="login-title">Join your workspace</h1>
            <p className="login-terms">Loading your invitation…</p>
          </>
        ) : (
          <>
            <h1 className="login-title">Welcome, {invite.fullName}</h1>
            <p className="login-terms" style={{ marginTop: -10, marginBottom: 22 }}>
              {meta}
            </p>
            <form className="login-form" onSubmit={onSubmit} noValidate>
              {error && <Alert>{error}</Alert>}
              <input
                className="login-field"
                type="password"
                autoComplete="new-password"
                placeholder="New password"
                aria-label="New password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <input
                className="login-field"
                type="password"
                autoComplete="new-password"
                placeholder="Confirm password"
                aria-label="Confirm password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
              <button className="login-primary" type="submit" disabled={busy}>
                {busy ? <Loader2 size={16} className="spin" /> : <ArrowRight size={16} />}
                Set password
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
