'use client';

import { PageHeader } from '@/components/ui';
import { NotesLayout } from '@/components/notes/notes-layout';

/** Shared working space: notes, plans and personal checklists for every employee. */
export default function NotesPage() {
  return (
    <>
      <PageHeader
        title="Notes"
        subtitle="A shared working space for every employee: write notes, plan, and keep your own checklists."
      />
      <div className="card">
        <NotesLayout />
      </div>
    </>
  );
}
