'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useData, clean, formValues } from '@/lib/useData';
import { fmtDateTime, fmtMoney, label } from '@/lib/format';
import { Alert, Button, Card, EmptyState, Field, Loading, Modal, PageHeader, StatusBadge, Table, UserCell, errMsg, useToast } from '@/components/ui';

const INTERACTION_TYPES = ['CALL', 'EMAIL', 'MEETING', 'VISIT', 'SUPPORT', 'NOTE'];
const CUSTOMER_STATUSES = ['LEAD', 'PROSPECT', 'ONBOARDING', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'CHURNED'];

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const customer = useData<any>(`/customers/${id}`);
  const [logging, setLogging] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = customer.data;

  async function logInteraction(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = clean(formValues(e));
    setBusy(true);
    try {
      await api(`/customers/${id}/interactions`, {
        method: 'POST',
        body: {
          type: v.type,
          summary: v.summary,
          followUpAt: v.followUpAt ? new Date(v.followUpAt).toISOString() : undefined,
        },
      });
      toast.success('Interaction logged');
      setLogging(false);
      customer.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function patch(path: string, body: Record<string, unknown>, done: string) {
    try {
      await api(path, { method: 'PATCH', body });
      toast.success(done);
      customer.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  if (customer.error) return <Alert>{customer.error}</Alert>;
  if (!c) return <Loading rows={5} />;

  return (
    <>
      <PageHeader
        title={c.name}
        subtitle={[c.businessName, c.location].filter(Boolean).join(' · ') || 'Customer account'}
        actions={
          <select
            className="input"
            style={{ width: 'auto' }}
            value={c.status}
            aria-label="Customer status"
            onChange={(e) => patch(`/customers/${id}`, { status: e.target.value }, 'Status updated')}
          >
            {CUSTOMER_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 16, alignItems: 'start' }}>
        <Card title="Contact">
          <dl className="stack small" style={{ gap: 10 }}>
            <div className="row between"><dt className="muted">Contact person</dt><dd>{c.contactPerson ?? '—'}</dd></div>
            <div className="row between"><dt className="muted">Phone</dt><dd>{c.phone ?? '—'}</dd></div>
            <div className="row between"><dt className="muted">Email</dt><dd>{c.email ?? '—'}</dd></div>
            <div className="row between"><dt className="muted">Source</dt><dd>{c.source ?? '—'}</dd></div>
            <div className="row between"><dt className="muted">Project</dt><dd>{c.project?.name ?? '—'}</dd></div>
          </dl>
          {c.notes && <p className="small muted" style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>{c.notes}</p>}
        </Card>

        <div className="stack" style={{ gap: 16 }}>
          <Card title="Subscriptions" flush>
            <Table
              rowKey={(s: any) => s.id}
              rows={c.subscriptions ?? []}
              empty={<EmptyState title="No subscriptions" body="Create one from the Subscriptions tab." />}
              columns={[
                { key: 'plan', header: 'Plan', render: (s: any) => <span style={{ fontWeight: 550 }}>{s.plan}</span> },
                { key: 'amt', header: 'Amount', align: 'right', render: (s: any) => `${fmtMoney(s.amountCents)} / ${label(s.billingFrequency).toLowerCase()}` },
                { key: 'renew', header: 'Renews', render: (s: any) => (s.renewalDate ? fmtDateTime(s.renewalDate) : '—') },
                {
                  key: 'status',
                  header: 'Status',
                  render: (s: any) => (
                    <select className="input" style={{ width: 'auto', padding: '4px 8px' }} value={s.status} aria-label="Subscription status" onChange={(e) => patch(`/subscriptions/${s.id}`, { status: e.target.value }, 'Subscription updated')}>
                      {['PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED'].map((x) => <option key={x} value={x}>{label(x)}</option>)}
                    </select>
                  ),
                },
                {
                  key: 'pay',
                  header: 'Payment',
                  render: (s: any) => (
                    <select className="input" style={{ width: 'auto', padding: '4px 8px' }} value={s.paymentStatus} aria-label="Payment status" onChange={(e) => patch(`/subscriptions/${s.id}`, { paymentStatus: e.target.value }, 'Payment updated')}>
                      {['PAID', 'UNPAID', 'PARTIAL', 'OVERDUE'].map((x) => <option key={x} value={x}>{label(x)}</option>)}
                    </select>
                  ),
                },
              ]}
            />
          </Card>

          <Card title="Interactions" actions={<Button size="sm" onClick={() => setLogging(true)}>Log interaction</Button>} flush>
            <Table
              rowKey={(i: any) => i.id}
              rows={c.interactions ?? []}
              empty={<EmptyState title="No interactions yet" />}
              columns={[
                { key: 'when', header: 'When', render: (i: any) => fmtDateTime(i.occurredAt) },
                { key: 'type', header: 'Type', render: (i: any) => <StatusBadge status={i.type} text={label(i.type)} /> },
                { key: 'sum', header: 'Summary', render: (i: any) => i.summary },
                { key: 'follow', header: 'Follow up', render: (i: any) => (i.followUpAt ? fmtDateTime(i.followUpAt) : '—') },
                { key: 'by', header: 'By', render: (i: any) => <UserCell name={i.createdBy?.fullName} size="xs" /> },
              ]}
            />
          </Card>
        </div>
      </div>

      <Modal
        open={logging}
        title="Log interaction"
        onClose={() => setLogging(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setLogging(false)}>Cancel</Button>
            <Button type="submit" form="interaction-form" loading={busy}>Save</Button>
          </>
        }
      >
        <form id="interaction-form" className="stack" onSubmit={logInteraction}>
          <Field label="Type" required>
            <select className="input" name="type" required defaultValue="CALL">
              {INTERACTION_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
            </select>
          </Field>
          <Field label="Summary" required hint="At least 2 characters">
            <textarea className="input" name="summary" rows={3} required minLength={2} />
          </Field>
          <Field label="Schedule a follow-up">
            <input className="input" type="datetime-local" name="followUpAt" />
          </Field>
        </form>
      </Modal>
    </>
  );
}
