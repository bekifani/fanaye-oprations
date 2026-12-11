'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useProjects } from '@/lib/session';
import { useData, clean, formValues } from '@/lib/useData';
import { query } from '@/lib/query';
import { fmtDateTime, fmtMoney, label } from '@/lib/format';
import { Alert, Button, Card, EmptyState, Field, Loading, Metric, Modal, PageHeader, StatusBadge, Table, Tabs, UserCell, errMsg, useToast, } from '@/components/ui';

type Tab = 'directory' | 'renewals' | 'followups';
const CUSTOMER_STATUSES = ['LEAD', 'PROSPECT', 'ONBOARDING', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'CHURNED'];
const BILLING = ['MONTHLY', 'QUARTERLY', 'ANNUAL', 'CUSTOM', 'ONE_TIME'];

export default function CustomersPage() {
  const { selected, projects } = useProjects();
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('directory');
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [creatingSub, setCreatingSub] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const projectId = selected !== 'company' ? selected : undefined;

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'renewals' || t === 'followups') setTab(t);
  }, []);

  const customers = useData<any[]>(tab === 'directory' ? `/customers${query({ projectId })}` : null);
  const reminders = useData<any>(tab === 'renewals' ? `/subscriptions/reminders${query({ projectId })}` : null);
  const followUps = useData<any[]>(tab === 'followups' ? '/customers/follow-ups' : null);
  const allCustomers = useData<any[]>(creatingSub ? `/customers` : null);

  const rows = (customers.data ?? []).filter((c) => !search || `${c.name} ${c.businessName ?? ''} ${c.contactPerson ?? ''}`.toLowerCase().includes(search.toLowerCase()));

  async function createCustomer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await api<any>('/customers', { method: 'POST', body: clean(formValues(e)) });
      toast.success('Customer added');
      setCreatingCustomer(false);
      router.push(`/customers/${created.id}`);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function createSubscription(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = clean(formValues(e));
    setBusy(true);
    try {
      await api('/subscriptions', {
        method: 'POST',
        body: { ...v, amountCents: Math.round(Number(v.amount) * 100), amount: undefined },
      });
      toast.success('Subscription created');
      setCreatingSub(false);
      reminders.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function notify() {
    try {
      const r = await api<any>(`/subscriptions/reminders/notify${query({ projectId })}`, { method: 'POST' });
      toast.success(`Reminders sent to ${r?.notified ?? 0} people`);
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  const sum = reminders.data?.summary;

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Accounts, subscriptions and renewals for the selected project."
        actions={
          tab === 'directory' ? (
            <Button icon={<Plus size={16} />} onClick={() => setCreatingCustomer(true)}>New customer</Button>
          ) : tab === 'renewals' ? (
            <>
              <Button variant="secondary" onClick={notify} icon={<Bell size={16} />}>Notify renewals</Button>
              <Button icon={<Plus size={16} />} onClick={() => setCreatingSub(true)}>New subscription</Button>
            </>
          ) : undefined
        }
      />
      <div className="row wrap" style={{ marginBottom: 12, justifyContent: 'space-between' }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'directory', label: 'Directory', count: tab === 'directory' ? customers.data?.length : undefined },
            { value: 'renewals', label: 'Renewals', count: sum?.upcoming !== undefined ? sum.upcoming + sum.dueToday + sum.overdue : undefined },
            { value: 'followups', label: 'Follow-ups', count: tab === 'followups' ? followUps.data?.length : undefined },
          ]}
        />
        {tab === 'directory' && (
          <input className="input" style={{ width: 240 }} placeholder="Search customers" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers" />
        )}
      </div>

      {tab === 'directory' && (
        customers.error ? <Alert>{customers.error}</Alert> : customers.loading && !customers.data ? <Loading rows={5} /> : (
          <div className="card card-flush">
            <Table
              rowKey={(c: any) => c.id}
              rows={rows}
              onRowClick={(c: any) => router.push(`/customers/${c.id}`)}
              empty={<EmptyState title="No customers yet" body="Add a customer to start tracking subscriptions and follow-ups." />}
              columns={[
                { key: 'name', header: 'Customer', render: (c: any) => <div><div style={{ fontWeight: 550 }}>{c.name}</div><div className="caption">{c.businessName ?? c.location ?? ''}</div></div> },
                { key: 'contact', header: 'Contact', render: (c: any) => <span className="small">{c.contactPerson ?? '—'}{c.phone ? ` · ${c.phone}` : ''}</span> },
                { key: 'status', header: 'Status', render: (c: any) => <StatusBadge status={c.status} /> },
                { key: 'subs', header: 'Subscriptions', align: 'right', render: (c: any) => c._count?.subscriptions ?? c.subscriptions?.length ?? 0 },
              ]}
            />
          </div>
        )
      )}

      {tab === 'renewals' && (
        <>
          {reminders.error && <Alert>{reminders.error}</Alert>}
          {sum && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16, marginBottom: 16 }}>
              <Metric label="Renewing soon" value={sum.upcoming} sub="Within the reminder window" />
              <Metric label="Due today" value={sum.dueToday} />
              <Metric label="Overdue" value={sum.overdue} />
              <Metric label="Unpaid" value={sum.unpaid} />
              <Metric label="Monthly recurring revenue" value={fmtMoney(sum.monthlyRecurringRevenueCents)} sub={`${sum.activeSubscriptions} active`} />
            </div>
          )}
          <div className="card card-flush">
            <Table
              rowKey={(s: any) => s.id}
              rows={reminders.data?.items ?? []}
              empty={<EmptyState title="No renewals in the window" />}
              columns={[
                { key: 'cust', header: 'Customer', render: (s: any) => <span style={{ fontWeight: 550 }}>{s.customer?.name}</span> },
                { key: 'plan', header: 'Plan', render: (s: any) => <span className="small">{s.plan} · {label(s.billingFrequency)}</span> },
                { key: 'amount', header: 'Amount', align: 'right', render: (s: any) => fmtMoney(s.amountCents) },
                { key: 'renewal', header: 'Renews', render: (s: any) => (s.renewalDate ? fmtDateTime(s.renewalDate) : '—') },
                { key: 'bucket', header: 'When', render: (s: any) => <StatusBadge status={s.bucket} text={bucketText(s.bucket, s.daysLeft)} /> },
                { key: 'pay', header: 'Payment', render: (s: any) => <StatusBadge status={s.paymentStatus} /> },
                { key: 'am', header: 'Account manager', render: (s: any) => <UserCell name={s.accountManager?.fullName} size="xs" /> },
              ]}
            />
          </div>
        </>
      )}

      {tab === 'followups' && (
        <div className="card card-flush">
          <Table
            rowKey={(f: any) => f.id}
            rows={followUps.data ?? []}
            onRowClick={(f: any) => router.push(`/customers/${f.customer?.id ?? f.customerId}`)}
            empty={<EmptyState title="No follow-ups scheduled" />}
            columns={[
              { key: 'when', header: 'Follow up', render: (f: any) => fmtDateTime(f.followUpAt) },
              { key: 'cust', header: 'Customer', render: (f: any) => <span style={{ fontWeight: 550 }}>{f.customer?.name}</span> },
              { key: 'sum', header: 'Last note', render: (f: any) => <span className="small">{f.summary}</span> },
              { key: 'by', header: 'Owner', render: (f: any) => <UserCell name={f.createdBy?.fullName} size="xs" /> },
            ]}
          />
        </div>
      )}

      <Modal
        open={creatingCustomer}
        title="New customer"
        onClose={() => setCreatingCustomer(false)}
        width={640}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreatingCustomer(false)}>Cancel</Button>
            <Button type="submit" form="customer-form" loading={busy}>Add customer</Button>
          </>
        }
      >
        <form id="customer-form" className="stack" onSubmit={createCustomer}>
          <Field label="Project" required>
            <select className="input" name="projectId" required defaultValue={projectId ?? ''}>
              <option value="" disabled>Choose a project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Customer name" required><input className="input" name="name" required minLength={2} /></Field>
            <Field label="Business name"><input className="input" name="businessName" /></Field>
            <Field label="Contact person"><input className="input" name="contactPerson" /></Field>
            <Field label="Phone"><input className="input" name="phone" /></Field>
            <Field label="Email"><input className="input" type="email" name="email" /></Field>
            <Field label="Location"><input className="input" name="location" /></Field>
            <Field label="Source"><input className="input" name="source" placeholder="Referral, website…" /></Field>
            <Field label="Status">
              <select className="input" name="status" defaultValue="LEAD">
                {CUSTOMER_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Notes"><textarea className="input" name="notes" rows={2} /></Field>
        </form>
      </Modal>

      <Modal
        open={creatingSub}
        title="New subscription"
        onClose={() => setCreatingSub(false)}
        width={640}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreatingSub(false)}>Cancel</Button>
            <Button type="submit" form="sub-form" loading={busy}>Create subscription</Button>
          </>
        }
      >
        <form id="sub-form" className="stack" onSubmit={createSubscription}>
          <Field label="Customer" required>
            <select className="input" name="customerId" required defaultValue="">
              <option value="" disabled>Choose a customer</option>
              {(allCustomers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Plan" required><input className="input" name="plan" required minLength={2} /></Field>
            <Field label="Billing">
              <select className="input" name="billingFrequency" defaultValue="MONTHLY">
                {BILLING.map((b) => <option key={b} value={b}>{label(b)}</option>)}
              </select>
            </Field>
            <Field label="Amount (ETB)" required><input className="input" type="number" min="0" step="0.01" name="amount" required /></Field>
            <Field label="Start date" required><input className="input" type="date" name="startDate" required /></Field>
            <Field label="Renewal date"><input className="input" type="date" name="renewalDate" /></Field>
            <Field label="Payment status">
              <select className="input" name="paymentStatus" defaultValue="UNPAID">
                {['PAID', 'UNPAID', 'PARTIAL', 'OVERDUE'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </Field>
          </div>
        </form>
      </Modal>
    </>
  );
}

function bucketText(bucket: string, days: number): string {
  if (bucket === 'OVERDUE') return `Overdue by ${Math.abs(days)}d`;
  if (bucket === 'DUE_TODAY') return 'Due today';
  return `In ${days} days`;
}
