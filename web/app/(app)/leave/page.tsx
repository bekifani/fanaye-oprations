'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { fmtDateTime, label } from '@/lib/format';
import { autoGrid } from '@/lib/query';
import { Alert, Button, Card, EmptyState, Field, Loading, Metric, PageHeader, StatusBadge, Table, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'mine' | 'decide';
const LEAVE_TYPES = ['ANNUAL', 'SICK', 'EMERGENCY', 'UNPAID', 'OTHER'];

export default function LeavePage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const toast = useToast();
  const canDecide = can('leave.decide');
  const [tab, setTab] = useState<Tab>('mine');
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();
  const leaves = useData<any[]>('/leave');
  const balance = useData<any>(`/leave/balance?year=${year}`);
  const decisions = useData<any[]>(tab === 'decide' ? '/leave' : null);

  async function request(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/leave', { method: 'POST', body: clean(formValues(e)) });
      toast.success('Leave request submitted');
      (e.target as HTMLFormElement).reset();
      leaves.reload();
      balance.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function decide(id: string, decision: 'APPROVE' | 'REJECT') {
    const note = decision === 'REJECT' ? window.prompt('Reason for rejecting (optional)') ?? undefined : undefined;
    try {
      await api(`/leave/${id}/decision`, { method: 'PATCH', body: { decision, note } });
      toast.success(decision === 'APPROVE' ? 'Leave approved' : 'Leave rejected');
      decisions.reload();
      leaves.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function cancel(id: string) {
    if (!window.confirm('Cancel this leave request?')) return;
    try {
      await api(`/leave/${id}/cancel`, { method: 'PATCH' });
      toast.success('Leave cancelled');
      leaves.reload();
      balance.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  // The API returns one row per leave type: { type, year, allowance, used, remaining }.
  const balanceRows: Array<{ type: string; allowance: number; used: number; remaining: number }> = Array.isArray(balance.data) ? balance.data : [];
  const list = tab === 'decide' ? decisions.data ?? [] : leaves.data ?? [];

  return (
    <>
      <PageHeader title="HR & Leave" subtitle="Request time off, track your balance, and decide requests." />
      {canDecide && (
        <div style={{ marginBottom: 12 }}>
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { value: 'mine', label: 'My leave' },
              { value: 'decide', label: 'Requests to decide', count: (decisions.data ?? []).filter((l) => l.status === 'PENDING').length },
            ]}
          />
        </div>
      )}

      {tab === 'mine' && (
        <>
          <div style={autoGrid(170)}>
            {balanceRows.length === 0 && <Metric label="Leave balance" value="—" sub="Not available yet" />}
            {balanceRows.map((row) => (
              <Metric
                key={row.type}
                label={`${label(row.type)} leave`}
                value={`${row.remaining ?? '—'} left`}
                sub={`${row.used ?? 0} used of ${row.allowance ?? '—'}`}
              />
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px,1fr) minmax(0,2fr)', gap: 16, marginTop: 16, alignItems: 'start' }}>
            <Card title="Request leave">
              <form className="stack" onSubmit={request}>
                <Field label="Type" required>
                  <select className="input" name="leaveType" required defaultValue="ANNUAL">
                    {LEAVE_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
                  </select>
                </Field>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Start" required><input className="input" type="date" name="startDate" required /></Field>
                  <Field label="End" required><input className="input" type="date" name="endDate" required /></Field>
                </div>
                <Field label="Reason"><textarea className="input" name="reason" rows={3} /></Field>
                <Button type="submit" loading={busy}>Submit request</Button>
              </form>
            </Card>
            <Card title="My requests" flush>
              {leaves.error && <div className="card-body"><Alert>{leaves.error}</Alert></div>}
              <LeaveTable rows={list} loading={leaves.loading && !leaves.data} onCancel={cancel} currentUserId={user?.id} />
            </Card>
          </div>
        </>
      )}

      {tab === 'decide' && (
        <Card title="Pending and recent requests" flush>
          {decisions.loading && !decisions.data ? (
            <div className="card-body"><Loading rows={4} /></div>
          ) : (
            <LeaveTable rows={list} showEmployee onDecide={decide} />
          )}
        </Card>
      )}
    </>
  );
}

function LeaveTable({
  rows,
  loading,
  showEmployee,
  onCancel,
  onDecide,
  currentUserId,
}: {
  rows: any[];
  loading?: boolean;
  showEmployee?: boolean;
  onCancel?: (id: string) => void;
  onDecide?: (id: string, d: 'APPROVE' | 'REJECT') => void;
  currentUserId?: string;
}) {
  if (loading) return <div className="card-body"><Loading rows={3} /></div>;
  return (
    <Table
      rowKey={(r: any) => r.id}
      rows={rows}
      empty={<EmptyState title="No leave requests" />}
      columns={[
        ...(showEmployee ? [{ key: 'emp', header: 'Employee', render: (r: any) => <span style={{ fontWeight: 550 }}>{r.employee?.fullName}</span> }] : []),
        { key: 'type', header: 'Type', render: (r: any) => label(r.leaveType) },
        { key: 'dates', header: 'Dates', render: (r: any) => `${fmtDateTime(r.startDate)} → ${fmtDateTime(r.endDate)}` },
        { key: 'reason', header: 'Reason', render: (r: any) => <span className="small muted">{r.reason ?? '—'}</span> },
        { key: 'status', header: 'Status', render: (r: any) => <StatusBadge status={r.status} /> },
        {
          key: 'act',
          header: '',
          align: 'right',
          render: (r: any) => {
            if (onDecide && r.status === 'PENDING') {
              return (
                <div className="row" style={{ justifyContent: 'flex-end' }}>
                  <Button size="sm" onClick={() => onDecide(r.id, 'APPROVE')}>Approve</Button>
                  <Button size="sm" variant="ghost" onClick={() => onDecide(r.id, 'REJECT')}>Reject</Button>
                </div>
              );
            }
            if (onCancel && r.status === 'PENDING' && r.employeeId === currentUserId) {
              return <Button size="sm" variant="ghost" onClick={() => onCancel(r.id)}>Cancel</Button>;
            }
            return null;
          },
        },
      ]}
    />
  );
}
