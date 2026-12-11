'use client';

import React, { useState } from 'react';
import { api, qs } from '@/lib/api';
import { formValues, useData } from '@/lib/useData';
import { usePermissions } from '@/lib/permissions';
import { useProjects } from '@/lib/session';
import { fmtDay, label } from '@/lib/format';
import { COST_CATEGORIES, PAYMENT_KINDS, PAYMENT_METHODS, PRESET_LABEL, Preset, currentMonth, money, monthLabel, rangeFor } from '@/lib/finance';
import { Alert, Badge, Button, Card, EmptyState, Field, Loading, Metric, Modal, PageHeader, Table, Tabs, UserCell, errMsg, useToast } from '@/components/ui';
import { autoGrid } from '@/lib/query';

type Tab = 'overview' | 'payroll' | 'payments' | 'costs';

export default function FinancePage() {
  const { can, loading } = usePermissions();
  const [tab, setTab] = useState<Tab>('overview');
  const [preset, setPreset] = useState<Preset>('month');
  const range = rangeFor(preset);

  if (loading) return <Loading rows={3} />;
  if (!can('finance.view')) {
    return <Alert>You do not have access to finance. An administrator can grant it under Roles &amp; Permissions.</Alert>;
  }

  return (
    <>
      <PageHeader
        title="Finance"
        subtitle="Revenue from subscriptions and sales, employee payroll and other costs."
        actions={
          tab !== 'payroll' ? (
            <div className="row" style={{ gap: 6 }}>
              {(Object.keys(PRESET_LABEL) as Preset[]).map((p) => (
                <Button key={p} variant={preset === p ? 'primary' : 'secondary'} onClick={() => setPreset(p)}>
                  {PRESET_LABEL[p]}
                </Button>
              ))}
            </div>
          ) : undefined
        }
      />
      <Tabs<Tab>
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'payroll', label: 'Payroll' },
          { value: 'payments', label: 'Payments' },
          { value: 'costs', label: 'Other costs' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div style={{ marginTop: 16 }}>
        {tab === 'overview' && <OverviewTab from={range.from} to={range.to} />}
        {tab === 'payroll' && <PayrollTab />}
        {tab === 'payments' && <PaymentsTab from={range.from} to={range.to} canEdit={can('finance.payments')} />}
        {tab === 'costs' && <CostsTab from={range.from} to={range.to} canEdit={can('finance.costs')} />}
      </div>
    </>
  );
}

function OverviewTab({ from, to }: { from: string; to: string }) {
  const s = useData<any>(`/finance/summary${qs({ from, to })}`);
  if (s.error) return <Alert>{s.error}</Alert>;
  if (!s.data) return <Loading rows={4} />;
  const d = s.data;
  return (
    <>
      <div style={autoGrid(190)}>
        <Metric label="Revenue" value={money(d.revenue.total)} sub={`${d.from} to ${d.to}`} />
        <Metric label="Payroll" value={money(d.payroll)} sub="Net pay recorded" />
        <Metric label="Other costs" value={money(d.costs)} />
        <Metric label="Profit" value={money(d.profit)} sub={d.margin !== null ? `${d.margin}% margin` : 'No revenue in range'} />
      </div>
      <div style={{ ...autoGrid(320, 16), marginTop: 16, alignItems: 'start' }}>
        <Card title="Revenue by type">
          <div className="stack" style={{ gap: 10 }}>
            <div className="row between"><span className="muted">Subscriptions</span><strong>{money(d.revenue.subscription)}</strong></div>
            <div className="row between"><span className="muted">Sales</span><strong>{money(d.revenue.sale)}</strong></div>
            <div className="row between"><span className="muted">Other income</span><strong>{money(d.revenue.otherIncome)}</strong></div>
          </div>
        </Card>
        <Card title="By month" flush>
          {d.trend.length === 0 ? (
            <EmptyState title="No months in this range" />
          ) : (
            <Table
              rows={d.trend}
              rowKey={(r: any) => r.month}
              empty="No months in this range"
              columns={[
                { key: 'month', header: 'Month', render: (r: any) => monthLabel(r.month) },
                { key: 'revenue', header: 'Revenue', align: 'right', render: (r: any) => money(r.revenue) },
                { key: 'payroll', header: 'Payroll', align: 'right', render: (r: any) => money(r.payroll) },
                { key: 'costs', header: 'Other costs', align: 'right', render: (r: any) => money(r.costs) },
                { key: 'profit', header: 'Profit', align: 'right', render: (r: any) => <strong>{money(r.profit)}</strong> },
              ]}
            />
          )}
        </Card>
      </div>
    </>
  );
}

function PayrollTab() {
  const { can } = usePermissions();
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth());
  const [modal, setModal] = useState<{ open: boolean; entry: any | null }>({ open: false, entry: null });
  const list = useData<any>(`/finance/payroll${qs({ month })}`);
  const canEdit = can('finance.payroll');
  const d = list.data;

  async function remove(id: string) {
    if (!window.confirm('Delete this payroll entry?')) return;
    try {
      await api(`/finance/payroll/${id}`, { method: 'DELETE' });
      toast.success('Payroll entry deleted');
      list.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  if (list.error) return <Alert>{list.error}</Alert>;
  return (
    <>
      <div className="row between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <Field label="Payroll month">
          <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
        {canEdit && <Button onClick={() => setModal({ open: true, entry: null })}>Record payroll</Button>}
      </div>
      {!d ? (
        <Loading rows={4} />
      ) : (
        <>
          <div style={autoGrid(190)}>
            <Metric label="Employees paid" value={d.entries.length} sub={monthLabel(month)} />
            <Metric label="Base" value={money(d.totals.base)} />
            <Metric label="Allowances" value={money(d.totals.allowances)} />
            <Metric label="Net payroll" value={money(d.totals.net)} sub={`${money(d.totals.deductions)} deducted`} />
          </div>
          <div style={{ marginTop: 16 }}>
            <Card title="Payroll entries" flush>
              <Table
                rows={d.entries}
                rowKey={(r: any) => r.id}
                empty="No payroll recorded for this month."
                columns={[
                  { key: 'employee', header: 'Employee', render: (r: any) => <UserCell name={r.employee?.fullName} /> },
                  { key: 'base', header: 'Base', align: 'right', render: (r: any) => money(r.base) },
                  { key: 'allowances', header: 'Allowances', align: 'right', render: (r: any) => money(r.allowances) },
                  { key: 'deductions', header: 'Deductions', align: 'right', render: (r: any) => money(r.deductions) },
                  { key: 'net', header: 'Net', align: 'right', render: (r: any) => <strong>{money(r.net)}</strong> },
                  { key: 'paidOn', header: 'Paid on', render: (r: any) => (r.paidOn ? fmtDay(r.paidOn) : '—') },
                  {
                    key: 'actions',
                    header: '',
                    align: 'right',
                    render: (r: any) =>
                      canEdit ? (
                        <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                          <Button variant="ghost" onClick={() => setModal({ open: true, entry: r })}>Edit</Button>
                          <Button variant="ghost" onClick={() => remove(r.id)}>Delete</Button>
                        </div>
                      ) : null,
                  },
                ]}
              />
            </Card>
          </div>
        </>
      )}
      <PayrollModal
        open={modal.open}
        entry={modal.entry}
        month={month}
        onClose={() => setModal({ open: false, entry: null })}
        onSaved={() => list.reload()}
      />
    </>
  );
}

function PayrollModal({
  open,
  entry,
  month,
  onClose,
  onSaved,
}: {
  open: boolean;
  entry: any | null;
  month: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const people = useData<any[]>(open && !entry ? '/employees' : null);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = formValues(e);
    setBusy(true);
    try {
      const body = {
        employeeId: entry ? entry.employee.id : raw.employeeId,
        month: entry ? month : raw.month,
        baseAmount: Number(raw.baseAmount || 0),
        allowances: Number(raw.allowances || 0),
        deductions: Number(raw.deductions || 0),
        paidOn: raw.paidOn || undefined,
        note: raw.note || undefined,
      };
      if (entry) await api(`/finance/payroll/${entry.id}`, { method: 'PUT', body });
      else await api('/finance/payroll', { method: 'POST', body });
      toast.success('Payroll saved');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={entry ? 'Edit payroll' : 'Record payroll'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {entry ? (
          <Field label="Employee"><input className="input" value={entry.employee?.fullName ?? ''} disabled readOnly /></Field>
        ) : (
          <>
            <Field label="Employee" required>
              <select className="input" name="employeeId" required defaultValue="">
                <option value="" disabled>Choose an employee</option>
                {(people.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.fullName}{p.jobTitle ? ` · ${p.jobTitle}` : ''}</option>
                ))}
              </select>
            </Field>
            <Field label="Month" required>
              <input className="input" type="month" name="month" required defaultValue={month} />
            </Field>
          </>
        )}
        <Field label="Base salary (ETB)" required>
          <input className="input" name="baseAmount" type="number" min={0} step="0.01" required defaultValue={entry?.base ?? ''} />
        </Field>
        <Field label="Allowances (ETB)">
          <input className="input" name="allowances" type="number" min={0} step="0.01" defaultValue={entry?.allowances ?? ''} />
        </Field>
        <Field label="Deductions (ETB)" hint="Tax, pension or other deductions">
          <input className="input" name="deductions" type="number" min={0} step="0.01" defaultValue={entry?.deductions ?? ''} />
        </Field>
        <Field label="Paid on">
          <input className="input" name="paidOn" type="date" defaultValue={entry?.paidOn ?? ''} />
        </Field>
        <Field label="Note">
          <input className="input" name="note" maxLength={300} defaultValue={entry?.note ?? ''} />
        </Field>
        <div className="row">
          <Button type="submit" loading={busy}>Save</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentsTab({ from, to, canEdit }: { from: string; to: string; canEdit: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const list = useData<any[]>(`/finance/payments${qs({ from, to })}`);

  async function remove(id: string) {
    if (!window.confirm('Delete this payment record?')) return;
    try {
      await api(`/finance/payments/${id}`, { method: 'DELETE' });
      toast.success('Payment deleted');
      list.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  if (list.error) return <Alert>{list.error}</Alert>;
  return (
    <>
      {canEdit && (
        <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 12 }}>
          <Button onClick={() => setOpen(true)}>Record payment</Button>
        </div>
      )}
      <Card title="Payments in range" flush>
        {!list.data ? (
          <div className="card-body"><Loading rows={3} /></div>
        ) : (
          <Table
            rows={list.data}
            rowKey={(r: any) => r.id}
            empty="No payments recorded in this range."
            columns={[
              { key: 'paidOn', header: 'Date', render: (r: any) => fmtDay(r.paidOn) },
              { key: 'kind', header: 'Type', render: (r: any) => <Badge tone="info">{label(r.kind)}</Badge> },
              { key: 'description', header: 'Description', render: (r: any) => r.description },
              { key: 'customer', header: 'Customer', render: (r: any) => r.customerName ?? '—' },
              { key: 'project', header: 'Project', render: (r: any) => r.project?.name ?? '—' },
              { key: 'amount', header: 'Amount', align: 'right', render: (r: any) => <strong>{money(r.amount)}</strong> },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (r: any) => (canEdit ? <Button variant="ghost" onClick={() => remove(r.id)}>Delete</Button> : null),
              },
            ]}
          />
        )}
      </Card>
      <PaymentModal open={open} onClose={() => setOpen(false)} onSaved={() => list.reload()} />
    </>
  );
}

function PaymentModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { projects } = useProjects();
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = formValues(e);
    setBusy(true);
    try {
      await api('/finance/payments', {
        method: 'POST',
        body: {
          kind: raw.kind,
          description: raw.description,
          amount: Number(raw.amount),
          paidOn: raw.paidOn,
          projectId: raw.projectId || undefined,
          customerName: raw.customerName || undefined,
          method: raw.method || undefined,
          reference: raw.reference || undefined,
        },
      });
      toast.success('Payment recorded');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Record payment" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Type" required>
          <select className="input" name="kind" required defaultValue="SUBSCRIPTION">
            {PAYMENT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </Field>
        <Field label="Description" required>
          <input className="input" name="description" required minLength={2} maxLength={200} placeholder="e.g. Annual plan renewal" />
        </Field>
        <Field label="Amount (ETB)" required>
          <input className="input" name="amount" type="number" min={0.01} step="0.01" required />
        </Field>
        <Field label="Date received" required>
          <input className="input" name="paidOn" type="date" required defaultValue={today} />
        </Field>
        <Field label="Customer">
          <input className="input" name="customerName" maxLength={150} />
        </Field>
        <Field label="Project">
          <select className="input" name="projectId" defaultValue="">
            <option value="">Not linked to a project</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Method">
          <select className="input" name="method" defaultValue="">
            <option value="">Not specified</option>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Reference" hint="Receipt or transaction number">
          <input className="input" name="reference" maxLength={120} />
        </Field>
        <div className="row">
          <Button type="submit" loading={busy}>Save</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}

function CostsTab({ from, to, canEdit }: { from: string; to: string; canEdit: boolean }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const list = useData<any[]>(`/finance/costs${qs({ from, to })}`);

  async function remove(id: string) {
    if (!window.confirm('Delete this cost entry?')) return;
    try {
      await api(`/finance/costs/${id}`, { method: 'DELETE' });
      toast.success('Cost deleted');
      list.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  if (list.error) return <Alert>{list.error}</Alert>;
  return (
    <>
      {canEdit && (
        <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 12 }}>
          <Button onClick={() => setOpen(true)}>Record cost</Button>
        </div>
      )}
      <Card title="Other costs in range" flush>
        {!list.data ? (
          <div className="card-body"><Loading rows={3} /></div>
        ) : (
          <Table
            rows={list.data}
            rowKey={(r: any) => r.id}
            empty="No other costs recorded in this range."
            columns={[
              { key: 'incurredOn', header: 'Date', render: (r: any) => fmtDay(r.incurredOn) },
              { key: 'category', header: 'Category', render: (r: any) => <Badge>{r.category}</Badge> },
              { key: 'description', header: 'Description', render: (r: any) => r.description },
              { key: 'project', header: 'Project', render: (r: any) => r.project?.name ?? 'Company-wide' },
              { key: 'amount', header: 'Amount', align: 'right', render: (r: any) => <strong>{money(r.amount)}</strong> },
              {
                key: 'actions',
                header: '',
                align: 'right',
                render: (r: any) => (canEdit ? <Button variant="ghost" onClick={() => remove(r.id)}>Delete</Button> : null),
              },
            ]}
          />
        )}
      </Card>
      <CostModal open={open} onClose={() => setOpen(false)} onSaved={() => list.reload()} />
    </>
  );
}

function CostModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { projects } = useProjects();
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = formValues(e);
    setBusy(true);
    try {
      await api('/finance/costs', {
        method: 'POST',
        body: {
          category: raw.category,
          description: raw.description,
          amount: Number(raw.amount),
          incurredOn: raw.incurredOn,
          projectId: raw.projectId || undefined,
        },
      });
      toast.success('Cost recorded');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Record cost" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Category" required>
          <input className="input" name="category" required minLength={2} maxLength={60} list="cost-categories" />
          <datalist id="cost-categories">
            {COST_CATEGORIES.map((c) => <option key={c} value={c} />)}
          </datalist>
        </Field>
        <Field label="Description" required>
          <input className="input" name="description" required minLength={2} maxLength={200} />
        </Field>
        <Field label="Amount (ETB)" required>
          <input className="input" name="amount" type="number" min={0.01} step="0.01" required />
        </Field>
        <Field label="Date" required>
          <input className="input" name="incurredOn" type="date" required defaultValue={today} />
        </Field>
        <Field label="Project" hint="Leave empty for a company-wide cost">
          <select className="input" name="projectId" defaultValue="">
            <option value="">Company-wide</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <div className="row">
          <Button type="submit" loading={busy}>Save</Button>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
