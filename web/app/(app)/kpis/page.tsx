'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { COMPANY_ROLES, useAuth, useProjects } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { isoDate, query, autoGrid } from '@/lib/query';
import { fmtDateTime, fmtPct, label } from '@/lib/format';
import { AttachEvidence, EvidenceList, EvidenceSection } from '@/components/evidence';
import { Alert, Badge, Button, Card, EmptyState, Field, Loading, Metric, Modal, PageHeader, Progress, StatusBadge, Table, Tabs, UserCell, achievementTone, errMsg, useToast } from '@/components/ui';

type Tab = 'mine' | 'team';
const EDITABLE = ['DRAFT', 'REJECTED', 'REVISION_REQUESTED'];

export default function KpisPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { selected, selectedProject } = useProjects();
  const toast = useToast();
  const isCompany = can('company.view');
  const [tab, setTab] = useState<Tab>('mine');
  const [busy, setBusy] = useState(false);
  // { kpi } = add entries to a KPI for the period; { submission } = edit one existing entry.
  const [modal, setModal] = useState<null | { kpi?: any; submission?: any }>(null);
  const [formKey, setFormKey] = useState(0);

  const projectId = selected !== 'company' ? selected : undefined;
  const perf = useData<any>(`/kpis/my${query({ projectId, date: isoDate() })}`);
  const subs = useData<any[]>(`/kpis/submissions${query({ projectId })}`);
  const team = useData<any>(isCompany && projectId && tab === 'team' ? `/kpis/project-summary${query({ projectId, date: isoDate() })}` : null);

  const p = perf.data;
  const items: any[] = p?.items ?? [];
  const editingSub = modal?.submission;
  // Live copy of the KPI for the open dialog, so new entries and evidence show up without closing it.
  const liveItem = modal?.kpi ? items.find((i) => i.kpi.id === modal.kpi.kpi.id) ?? modal.kpi : null;
  const entries: any[] = liveItem?.submissions ?? [];
  // Live copy of a report being edited, so evidence uploads show up without closing the dialog.
  const liveSub = editingSub ? (subs.data ?? []).find((s: any) => s.id === editingSub.id) ?? editingSub : null;
  const reportForm = () => document.getElementById('kpi-report-form') as HTMLFormElement;

  function refresh() {
    subs.reload();
    perf.reload();
  }

  async function save(form: HTMLFormElement, draftOnly: boolean) {
    if (!form.reportValidity()) return;
    const v: Record<string, string> = {};
    new FormData(form).forEach((val, k) => {
      if (typeof val === 'string' && val !== '') v[k] = val;
    });
    setBusy(true);
    try {
      if (editingSub) {
        await api(`/kpis/submissions/${editingSub.id}`, { method: 'PATCH', body: { value: Number(v.value), notes: v.notes } });
        if (!draftOnly) await api(`/kpis/submissions/${editingSub.id}/submit`, { method: 'POST' });
        toast.success(draftOnly ? 'Draft saved' : 'Report submitted for review');
        if (draftOnly) {
          refresh();
          setModal({ submission: { ...editingSub, value: Number(v.value), notes: v.notes } });
          return;
        }
        setModal(null);
        refresh();
        return;
      }

      // New entry: save it as a draft first, so evidence can be attached to it.
      const created = await api<any>('/kpis/submissions', {
        method: 'POST',
        body: { kpiId: modal!.kpi.kpi.id, value: Number(v.value), notes: v.notes, periodDate: v.periodDate, draft: true },
      });
      if (draftOnly) {
        toast.success('Entry saved as draft. Attach evidence, then submit it.');
        setFormKey((k) => k + 1);
        refresh();
        return;
      }
      await api(`/kpis/submissions/${created.id}/submit`, { method: 'POST' });
      toast.success('Entry submitted for review');
      setFormKey((k) => k + 1);
      refresh();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitDraft(id: string) {
    try {
      await api(`/kpis/submissions/${id}/submit`, { method: 'POST' });
      toast.success('Submitted for review');
      refresh();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  return (
    <>
      <PageHeader
        title="KPI performance"
        subtitle={selectedProject ? `${selectedProject.name} · report each result as it happens. Approved entries count toward the period total.` : 'Report results for each KPI. Only approved entries count toward performance.'}
      />
      {isCompany && projectId && (
        <div style={{ marginBottom: 12 }}>
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { value: 'mine', label: 'My KPIs' },
              { value: 'team', label: 'Team' },
            ]}
          />
        </div>
      )}

      {tab === 'mine' && (
        <>
          {perf.error && <Alert>{perf.error}</Alert>}
          {perf.loading && !p ? (
            <Loading rows={4} />
          ) : (
            <>
              <div style={autoGrid(190)}>
                <Metric label="Weighted performance" value={fmtPct(p?.weighted ?? null)} sub="Approved results, weighted by KPI" />
                <Metric label="Daily checklist" value={p?.ops?.dailyPct != null ? `${p.ops.dailyPct}%` : '—'} sub="Filled from completed daily work" />
                <Metric label="Weekly checklist" value={p?.ops?.weeklyPct != null ? `${p.ops.weeklyPct}%` : '—'} sub="Filled from Saturday weekly work" />
                <Metric label="Awaiting review" value={items.reduce((s, i) => s + (i.pendingCount ?? 0), 0)} />
              </div>
              <div style={{ marginTop: 16 }} className="card card-flush">
                <Table
                  rowKey={(i: any) => i.kpi.id}
                  rows={items}
                  empty={<EmptyState title="No KPIs assigned" body="Your manager sets KPI targets for your position." />}
                  columns={[
                    { key: 'name', header: 'KPI', render: (i: any) => <div><div style={{ fontWeight: 550 }}>{i.kpi.name}</div><div className="caption">{label(i.kpi.period)} · weight {i.weight}</div></div> },
                    { key: 'actual', header: 'Actual / target', render: (i: any) => `${i.actual} / ${i.target}${i.kpi.unit ? ` ${i.kpi.unit}` : ''}` },
                    {
                      key: 'ach',
                      header: 'Achievement',
                      render: (i: any) => (
                        <div style={{ minWidth: 140 }}>
                          <span className={`small tone-${achievementTone(i.achievement)}`} style={{ fontWeight: 600 }}>{fmtPct(i.achievement)}</span>
                          <Progress value={i.achievement} tone={achievementTone(i.achievement)} />
                        </div>
                      ),
                    },
                    { key: 'entries', header: 'Entries', align: 'right', render: (i: any) => i.submissions?.length ?? 0 },
                    { key: 'pending', header: 'Pending', align: 'right', render: (i: any) => (i.pendingCount ? <Badge tone="info">{i.pendingCount}</Badge> : '—') },
                    {
                      key: 'act',
                      header: '',
                      align: 'right',
                      render: (i: any) => <Button size="sm" onClick={() => { setFormKey((k) => k + 1); setModal({ kpi: i }); }}>Report result</Button>,
                    },
                  ]}
                />
              </div>
            </>
          )}

          <div style={{ marginTop: 16 }}>
            <Card title="My reports" flush>
              {subs.loading && !subs.data ? (
                <div className="card-body"><Loading rows={3} /></div>
              ) : (
                <Table
                  rowKey={(s: any) => s.id}
                  rows={subs.data ?? []}
                  empty={<EmptyState title="No reports yet" />}
                  columns={[
                    { key: 'kpi', header: 'KPI', render: (s: any) => <span style={{ fontWeight: 550 }}>{s.kpi?.name}</span> },
                    { key: 'period', header: 'Period', render: (s: any) => fmtDateTime(s.periodStart) },
                    { key: 'value', header: 'Reported', align: 'right', render: (s: any) => s.value },
                    { key: 'approved', header: 'Approved', align: 'right', render: (s: any) => s.approvedValue ?? '—' },
                    { key: 'status', header: 'Status', render: (s: any) => <StatusBadge status={s.status} /> },
                    { key: 'evidence', header: 'Evidence', render: (s: any) => <EvidenceList items={s.evidence ?? []} /> },
                    {
                      key: 'act',
                      header: '',
                      align: 'right',
                      render: (s: any) => (
                        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
                          {s.status !== 'APPROVED' && <AttachEvidence kind="KPI_SUBMISSION" refId={s.id} onUploaded={subs.reload} label="Evidence" />}
                          {EDITABLE.includes(s.status) && <Button size="sm" variant="ghost" onClick={() => setModal({ submission: s })}>Edit</Button>}
                          {s.status === 'DRAFT' && <Button size="sm" onClick={() => submitDraft(s.id)}>Submit</Button>}
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </Card>
          </div>
        </>
      )}

      {tab === 'team' && isCompany && (
        <Card title="Team performance this week" flush>
          {team.loading && !team.data ? (
            <div className="card-body"><Loading rows={4} /></div>
          ) : (
            <Table
              rowKey={(r: any) => r.employee?.id ?? r.employeeId}
              rows={Array.isArray(team.data) ? team.data : team.data?.rows ?? []}
              empty={<EmptyState title="No team data" />}
              columns={[
                { key: 'name', header: 'Employee', render: (r: any) => <UserCell name={r.employee?.fullName ?? r.fullName} /> },
                { key: 'pos', header: 'Position', render: (r: any) => r.position ?? '—' },
                { key: 'weighted', header: 'Weighted', align: 'right', render: (r: any) => fmtPct(r.weighted ?? null) },
                { key: 'pending', header: 'Pending reports', align: 'right', render: (r: any) => r.pendingCount ?? (r.items ?? []).reduce((s: number, i: any) => s + (i.pendingCount ?? 0), 0) },
              ]}
            />
          )}
        </Card>
      )}

      <Modal
        open={!!modal}
        title={editingSub ? 'Edit entry' : `Report: ${modal?.kpi?.kpi?.name ?? ''}`}
        onClose={() => setModal(null)}
        width={640}
        footer={
          editingSub ? (
            <>
              <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
              <Button variant="secondary" loading={busy} onClick={() => save(reportForm(), true)}>Save draft</Button>
              <Button loading={busy} onClick={() => save(reportForm(), false)}>Submit for review</Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setModal(null)}>Done</Button>
              <Button variant="secondary" loading={busy} onClick={() => save(reportForm(), true)}>Save entry</Button>
              {!liveItem?.kpi?.requiresEvidence && (
                <Button loading={busy} onClick={() => save(reportForm(), false)}>Save and submit</Button>
              )}
            </>
          )
        }
      >
        {!editingSub && liveItem && (
          <div className="card" style={{ padding: 14, marginBottom: 16, background: 'var(--surface-solid)' }}>
            <div className="row between small">
              <span>Period total</span>
              <strong>{liveItem.actual} / {liveItem.target}{liveItem.kpi?.unit ? ` ${liveItem.kpi.unit}` : ''}</strong>
            </div>
            <Progress value={liveItem.achievement} tone={achievementTone(liveItem.achievement)} />
            <div className="caption" style={{ marginTop: 6 }}>
              {liveItem.remaining > 0 ? `${liveItem.remaining} to go` : 'Target reached'} · {label(liveItem.kpi?.period ?? '')} · only approved entries count
            </div>
          </div>
        )}

        {!editingSub && (
          <div style={{ marginBottom: 18 }}>
            <div className="row between" style={{ marginBottom: 8 }}>
              <strong>Entries this period</strong>
              <span className="small muted">{entries.length}</span>
            </div>
            {entries.length === 0 ? (
              <p className="small muted">No entries yet. Add the first result below.</p>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {entries.map((s: any) => (
                  <div key={s.id} className="card" style={{ padding: 12 }}>
                    <div className="row between small" style={{ marginBottom: 6 }}>
                      <span>
                        <strong>{s.value}</strong> · {fmtDateTime(s.submittedAt)}
                        {s.notes ? <span className="faint"> · {s.notes}</span> : null}
                      </span>
                      <StatusBadge status={s.status} />
                    </div>
                    <EvidenceList items={s.evidence ?? []} />
                    <div className="row" style={{ justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
                      {s.status !== 'APPROVED' && (
                        <AttachEvidence kind="KPI_SUBMISSION" refId={s.id} onUploaded={refresh} label="Evidence" />
                      )}
                      {s.status === 'DRAFT' && <Button size="sm" onClick={() => submitDraft(s.id)}>Submit</Button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <form
          key={editingSub ? `edit-${editingSub.id}` : `new-${formKey}`}
          id="kpi-report-form"
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            save(e.currentTarget, false);
          }}
        >
          {!editingSub && <strong>Add an entry</strong>}
          <p className="small muted">
            Target: {modal?.kpi?.target ?? editingSub?.kpi?.target}{modal?.kpi?.kpi?.unit ? ` ${modal.kpi.kpi.unit}` : ''}. Results are checked by a manager before they count.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label={editingSub ? 'Result' : 'Result for this entry'} required>
              <input className="input" type="number" step="any" min="0" name="value" required defaultValue={editingSub?.value ?? ''} />
            </Field>
            {!editingSub && (
              <Field label="Period date" hint="Any day in the period">
                <input className="input" type="date" name="periodDate" defaultValue={isoDate()} />
              </Field>
            )}
          </div>
          <Field label="Notes">
            <textarea className="input" name="notes" rows={2} defaultValue={editingSub?.notes ?? ''} />
          </Field>
        </form>

        {editingSub && (
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
            <div className="row between" style={{ marginBottom: 10 }}>
              <strong>Evidence</strong>
              <span className="small muted">Photos, files or a voice note</span>
            </div>
            {liveSub ? (
              <EvidenceSection
                kind="KPI_SUBMISSION"
                refId={liveSub.id}
                items={liveSub.evidence ?? []}
                onChanged={() => subs.reload()}
                disabled={liveSub.status === 'APPROVED'}
              />
            ) : (
              <p className="small muted">Save the draft first, then you can attach photos, files or a voice note.</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
