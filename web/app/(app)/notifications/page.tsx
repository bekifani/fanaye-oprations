'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useData } from '@/lib/useData';
import { fmtDateTime } from '@/lib/format';
import { Alert, Button, EmptyState, Loading, PageHeader, Table, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'unread' | 'all';

export default function NotificationsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('unread');
  const list = useData<any[]>(`/notifications${tab === 'unread' ? '?unread=true' : ''}`);

  async function markRead(id: string) {
    try {
      await api(`/notifications/${id}/read`, { method: 'PATCH' });
      list.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function markAll() {
    try {
      await api('/notifications/read-all', { method: 'POST' });
      toast.success('All notifications marked as read');
      list.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const rows = list.data ?? [];

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Task assignments, approvals, renewal reminders and leave decisions."
        actions={<Button variant="secondary" icon={<CheckCheck size={16} />} onClick={markAll} disabled={rows.length === 0}>Mark all read</Button>}
      />
      <div style={{ marginBottom: 12 }}>
        <Tabs<Tab> value={tab} onChange={setTab} items={[{ value: 'unread', label: 'Unread' }, { value: 'all', label: 'All' }]} />
      </div>
      {list.error && <Alert>{list.error}</Alert>}
      {list.loading && !list.data ? (
        <Loading rows={4} />
      ) : (
        <div className="card card-flush">
          <Table
            rowKey={(n: any) => n.id}
            rows={rows}
            empty={<EmptyState title={tab === 'unread' ? 'You are all caught up' : 'No notifications yet'} />}
            columns={[
              {
                key: 'title',
                header: 'Notification',
                render: (n: any) => (
                  <div style={{ opacity: n.readAt ? 0.65 : 1 }}>
                    <div style={{ fontWeight: n.readAt ? 400 : 600 }}>{n.title}</div>
                    {n.body && <div className="small muted">{n.body}</div>}
                  </div>
                ),
              },
              { key: 'when', header: 'When', render: (n: any) => fmtDateTime(n.createdAt) },
              {
                key: 'act',
                header: '',
                align: 'right',
                render: (n: any) => (
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {n.link && <Link href={n.link} className="small" onClick={() => !n.readAt && markRead(n.id)}>Open</Link>}
                    {!n.readAt && <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>Mark read</Button>}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}
    </>
  );
}
