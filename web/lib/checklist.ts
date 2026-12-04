import { api } from './api';

/** Checklist record status -> task board column. */
export const CHECK_TO_BOARD: Record<string, string> = {
  PENDING: 'NOT_STARTED',
  IN_PROGRESS: 'IN_PROGRESS',
  BLOCKED: 'BLOCKED',
  COMPLETED: 'DONE',
  NOT_APPLICABLE: 'SKIPPED',
  MISSED: 'SKIPPED',
};

/** Task board column -> checklist record status (what a move sends to the server). */
export const BOARD_TO_CHECK: Record<string, string> = {
  NOT_STARTED: 'PENDING',
  IN_PROGRESS: 'IN_PROGRESS',
  BLOCKED: 'BLOCKED',
  DONE: 'COMPLETED',
  SKIPPED: 'NOT_APPLICABLE',
};

/**
 * Returns the checklist record id for a day's row, creating it first if no one has touched
 * the item yet. Attaching evidence needs a record to hang on, so attaching marks it In progress.
 */
export async function ensureCompletion(row: any, date: string): Promise<string> {
  if (row.completion?.id) return row.completion.id;
  const saved = await api<any>('/checklists/completions', {
    method: 'POST',
    body: { checklistItemId: row.item.id, date, status: 'IN_PROGRESS' },
  });
  return saved.id;
}
