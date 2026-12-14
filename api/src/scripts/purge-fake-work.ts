/**
 * Go-live cleanup: remove fake/demo work so real checklists & KPIs can be seeded.
 *
 * Deletes:
 *   - all tasks (+ comments; evidence attached to tasks)
 *   - all task templates
 *   - all checklist completions (+ their evidence) and checklist items
 *   - KPI submissions that are not the auto "checklist completion" ops notes
 *   - seeded demo KPI definitions (keeps auto Daily/Weekly checklist completion KPIs)
 *
 * Keeps: employees, projects, assignments, customers, settings, auth.
 *
 * Run: npm run db:purge-work
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const KEEP_KPI_NAMES = new Set(['Daily checklist completion', 'Weekly checklist completion']);

async function main() {
  console.log('Purging fake / demo work…');

  const evidenceTask = await prisma.evidence.deleteMany({ where: { taskId: { not: null } } });
  const evidenceCheck = await prisma.evidence.deleteMany({ where: { completionId: { not: null } } });
  console.log(`  evidence removed: tasks=${evidenceTask.count}, checklists=${evidenceCheck.count}`);

  const comments = await prisma.taskComment.deleteMany({});
  console.log(`  task comments removed: ${comments.count}`);

  const tasks = await prisma.task.deleteMany({});
  console.log(`  tasks removed: ${tasks.count}`);

  const templates = await prisma.taskTemplate.deleteMany({});
  console.log(`  task templates removed: ${templates.count}`);

  const completions = await prisma.checklistCompletion.deleteMany({});
  console.log(`  checklist completions removed: ${completions.count}`);

  const items = await prisma.checklistItem.deleteMany({});
  console.log(`  checklist items removed: ${items.count}`);

  // Drop manual KPI history so reporting starts clean; keep auto ops KPIs.
  const dropKpis = await prisma.kpiDefinition.findMany({
    where: { name: { notIn: [...KEEP_KPI_NAMES] } },
    select: { id: true, name: true },
  });
  if (dropKpis.length) {
    const ids = dropKpis.map((k) => k.id);
    const sub = await prisma.kpiSubmission.deleteMany({ where: { kpiId: { in: ids } } });
    const def = await prisma.kpiDefinition.deleteMany({ where: { id: { in: ids } } });
    console.log(`  KPI defs removed: ${def.count} (submissions ${sub.count})`);
  } else {
    console.log('  KPI defs: nothing to remove (or only ops KPIs remain)');
  }

  // Clear leftover submissions on kept ops KPIs (fresh start).
  const opsSubs = await prisma.kpiSubmission.deleteMany({
    where: { kpi: { name: { in: [...KEEP_KPI_NAMES] } } },
  });
  console.log(`  ops KPI submissions cleared: ${opsSubs.count}`);

  console.log('Purge complete. Next: npm run db:seed-ops');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
