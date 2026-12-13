/**
 * Sample data for local development. Safe to re-run: records are matched by unique keys
 * and created only when missing. Run with: npm run db:seed (after migrations).
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { addDays, dateOnly, todayKey } from './common/time';

const prisma = new PrismaClient();
export const SEED_PASSWORD = 'ChangeMe@123';

async function main() {
  const hash = await bcrypt.hash(SEED_PASSWORD, 10);
  const today = todayKey(180);

  // Departments
  for (const name of ['Management', 'Operations', 'Marketing', 'Sales', 'Business Development', 'Engineering']) {
    await prisma.department.upsert({ where: { name }, update: {}, create: { name } });
  }
  const dept = (name: string) => prisma.department.findUniqueOrThrow({ where: { name } });

  // Employees (one global identity each). These are the real team; everyone else joins by invite link.
  const people = [
    { code: 'EMP-0001', fullName: 'Bereket Mesefen', email: 'bereket@restorch.com', role: 'SUPER_ADMIN', jobTitle: 'Founder & CEO', d: 'Management' },
    { code: 'EMP-0002', fullName: 'Abraham Shiferaw', email: 'abraham@restorch.com', role: 'ADMIN', jobTitle: 'Admin & Operations Manager', d: 'Operations' },
    { code: 'EMP-0003', fullName: 'Danay Birhane', email: 'danay@restorch.com', role: 'MARKETING_MANAGER', jobTitle: 'Marketing & Sales', d: 'Marketing' },
    { code: 'EMP-0004', fullName: 'Natnael Samuel', email: 'natnael@restorch.com', role: 'STRATEGY_CUSTOMER_RELATIONS', jobTitle: 'Partnership & Collaboration', d: 'Business Development' },
    { code: 'EMP-0005', fullName: 'Minilik Belachew', email: 'minilik@restorch.com', role: 'TECH_LEAD', jobTitle: 'Tech Lead', d: 'Engineering' },
    { code: 'EMP-0006', fullName: 'Arsema Habtamu', email: 'arsema@restorch.com', role: 'SOCIAL_MEDIA_MANAGER', jobTitle: 'Sales & Social Media', d: 'Sales' },
  ] as const;

  const emp: Record<string, { id: string }> = {};
  for (const p of people) {
    const d = await dept(p.d);
    emp[p.email] = await prisma.employee.upsert({
      where: { email: p.email },
      update: {
        fullName: p.fullName,
        role: p.role as any,
        jobTitle: p.jobTitle,
        departmentId: d.id,
      },
      create: {
        employeeCode: p.code,
        fullName: p.fullName,
        email: p.email,
        passwordHash: hash,
        role: p.role as any,
        jobTitle: p.jobTitle,
        departmentId: d.id,
        joinedAt: dateOnly(addDays(today, -400)),
      },
    });
  }
  const ops = emp['abraham@restorch.com'].id;
  const mktg = emp['danay@restorch.com'].id;

  // Projects
  const projectDefs = [
    { name: 'Restorch', category: 'SAAS_PRODUCT', color: '#F47735', status: 'ACTIVE', marketing: mktg },
    { name: 'Tena Meaza', category: 'CLIENT_PROJECT', color: '#3674B9', status: 'ACTIVE', marketing: null },
    { name: 'SpeedOps', category: 'INTERNAL_PRODUCT', color: '#16865B', status: 'PLANNING', marketing: null },
    { name: 'TefTef', category: 'MARKETING_INITIATIVE', color: '#A86A12', status: 'ACTIVE', marketing: mktg },
  ] as const;
  const project: Record<string, { id: string }> = {};
  for (const p of projectDefs) {
    project[p.name] = await prisma.project.upsert({
      where: { name: p.name },
      update: {},
      create: {
        name: p.name,
        category: p.category as any,
        color: p.color,
        status: p.status as any,
        operationalManagerId: ops,
        marketingManagerId: p.marketing,
        startDate: dateOnly(addDays(today, -90)),
      },
    });
  }

  // Team assignments
  const assign = async (email: string, projectName: string, position: string) => {
    await prisma.projectAssignment.upsert({
      where: { employeeId_projectId_position: { employeeId: emp[email].id, projectId: project[projectName].id, position } },
      update: { active: true },
      create: { employeeId: emp[email].id, projectId: project[projectName].id, position, startDate: dateOnly(addDays(today, -60)) },
    });
  };
  await assign('bereket@restorch.com', 'Restorch', 'Super Admin');
  await assign('abraham@restorch.com', 'Restorch', 'Admin & Operations Manager');
  await assign('danay@restorch.com', 'Restorch', 'Marketing & Sales');
  await assign('natnael@restorch.com', 'Restorch', 'Partnership & Collaboration');
  await assign('minilik@restorch.com', 'Restorch', 'Tech Lead');
  await assign('arsema@restorch.com', 'Restorch', 'Sales Representative');
  await assign('arsema@restorch.com', 'Restorch', 'Social Media Editor');
  await assign('danay@restorch.com', 'Tena Meaza', 'Marketing & Sales');
  await assign('arsema@restorch.com', 'Tena Meaza', 'Social Media Editor');
  await assign('minilik@restorch.com', 'SpeedOps', 'Tech Lead');
  await assign('natnael@restorch.com', 'SpeedOps', 'Partnership & Collaboration');
  await assign('danay@restorch.com', 'TefTef', 'Marketing & Sales');

  // Daily checklist items (from the specification). Everyone can get their own via invite links.
  const items: Array<[string, string, string, string[], string]> = [
    ['Restorch', 'Customer Support', 'Check all incoming customer inquiries', ['Check inbox and chat', 'Note any urgent issues'], '09:00'],
    ['Restorch', 'Customer Support', 'Follow up on unresolved customer issues', [], '11:00'],
    ['Restorch', 'Customer Support', 'Contact customers who need assistance', [], '14:00'],
    ['Restorch', 'Customer Support', 'Update customer support records', [], '16:00'],
    ['Restorch', 'Customer Support', 'Escalate unresolved technical issues', [], '16:30'],
    ['Restorch', 'Customer Support', 'Submit daily support summary', [], '17:00'],
    ['Restorch', 'Social Media Editor', 'Review assigned content', [], '09:30'],
    ['Restorch', 'Social Media Editor', 'Complete assigned video editing', [], '13:00'],
    ['Restorch', 'Social Media Editor', 'Prepare graphics where required', [], '15:00'],
    ['Restorch', 'Social Media Editor', 'Submit completed content for review', [], '16:30'],
    ['Restorch', 'Social Media Editor', 'Update content production status', [], '17:00'],
    ['Restorch', 'Sales Representative', 'Review assigned leads', [], '09:00'],
    ['Restorch', 'Sales Representative', 'Contact new prospects', [], '11:00'],
    ['Restorch', 'Sales Representative', 'Follow up with previous prospects', [], '14:00'],
    ['Restorch', 'Sales Representative', 'Update sales pipeline', [], '16:00'],
    ['Restorch', 'Sales Representative', 'Record demonstrations', [], '16:30'],
    ['Restorch', 'Sales Representative', 'Submit daily sales activity', [], '17:00'],
    ['Restorch', 'Implementation Specialist', 'Onboard new customers', [], '10:00'],
    ['Restorch', 'Implementation Specialist', 'Prepare training materials', [], '13:00'],
    ['Restorch', 'Implementation Specialist', 'Record implementation challenges', [], '16:00'],
  ];
  for (const [proj, position, title, instructions, due] of items) {
    const exists = await prisma.checklistItem.findFirst({ where: { projectId: project[proj].id, position, title } });
    if (exists) continue;
    await prisma.checklistItem.create({
      data: {
        projectId: project[proj].id,
        position,
        title,
        instructions: instructions.join('. ') || null,
        dueTime: due,
        priority: 'MEDIUM',
        recurrence: 'EVERY_WORKDAY',
        requiresEvidence: title.toLowerCase().includes('video') || title.toLowerCase().includes('demonstrations'),
      },
    });
  }

  const weeklyItems: Array<[string, string, string]> = [
    ['Restorch', 'Customer Support', 'Weekly support quality review'],
    ['Restorch', 'Social Media Editor', 'Weekly content performance review'],
    ['Restorch', 'Sales Representative', 'Review weekly sales pipeline'],
    ['Restorch', 'Implementation Specialist', 'Weekly implementation recap'],
    ['Restorch', 'Marketing & Sales', 'Weekly marketing results review'],
  ];
  for (const [proj, position, title] of weeklyItems) {
    const exists = await prisma.checklistItem.findFirst({ where: { projectId: project[proj].id, position, title } });
    if (exists) continue;
    await prisma.checklistItem.create({
      data: {
        projectId: project[proj].id,
        position,
        title,
        recurrence: 'WEEKLY',
        weekdays: '6',
        priority: 'HIGH',
      },
    });
  }

  // KPIs (dynamic definitions)
  const kpis: Array<any> = [
    { position: 'Sales Representative', name: 'Prospects contacted', target: 50, period: 'WEEKLY', unit: 'prospects', aggregation: 'SUM', requiresEvidence: false, assignee: 'arsema@restorch.com' },
    { position: 'Sales Representative', name: 'Product demonstrations conducted', target: 10, period: 'WEEKLY', unit: 'demos', aggregation: 'SUM', requiresEvidence: true },
    { position: 'Sales Representative', name: 'New customers acquired', target: 5, period: 'MONTHLY', unit: 'customers', aggregation: 'SUM', requiresEvidence: false },
    { position: 'Social Media Editor', name: 'Videos edited', target: 10, period: 'WEEKLY', unit: 'videos', aggregation: 'SUM', requiresEvidence: true },
    { position: 'Social Media Editor', name: 'Graphics delivered', target: 15, period: 'WEEKLY', unit: 'graphics', aggregation: 'SUM', requiresEvidence: true },
    { position: 'Customer Support', name: 'Inquiries handled', target: 15, period: 'DAILY', unit: 'inquiries', aggregation: 'SUM', requiresEvidence: false },
    { position: 'Customer Support', name: 'Tickets resolved', target: 90, period: 'WEEKLY', unit: '%', measurementType: 'PERCENTAGE', aggregation: 'LATEST', requiresEvidence: false },
    { position: 'Implementation Specialist', name: 'Customers onboarded', target: 5, period: 'WEEKLY', unit: 'customers', aggregation: 'SUM', requiresEvidence: true },
    { position: 'Implementation Specialist', name: 'Implementations completed', target: 20, period: 'MONTHLY', unit: 'implementations', aggregation: 'SUM', requiresEvidence: false },
  ];
  for (const k of kpis) {
    const exists = await prisma.kpiDefinition.findFirst({ where: { projectId: project.Restorch.id, name: k.name } });
    if (exists) continue;
    const assignee = k.assignee ? emp[k.assignee].id : null;
    await prisma.kpiDefinition.create({
      data: {
        projectId: project.Restorch.id,
        position: k.assignee ? null : k.position,
        name: k.name,
        target: k.target,
        period: k.period,
        unit: k.unit,
        measurementType: k.measurementType ?? 'COUNT',
        aggregation: k.aggregation,
        requiresEvidence: k.requiresEvidence,
        requiresApproval: true,
        assigneeId: assignee,
        createdById: ops,
        startDate: dateOnly(addDays(today, -60)),
      },
    });
  }

  // Customers and a subscription that renews soon (to show reminders)
  const existingCustomer = await prisma.customer.findFirst({ where: { projectId: project.Restorch.id, name: 'Lakeside Restaurant' } });
  if (!existingCustomer) {
    const c = await prisma.customer.create({
      data: {
        projectId: project.Restorch.id,
        name: 'Lakeside Restaurant',
        businessName: 'Lakeside Restaurant PLC',
        contactPerson: 'Samson Lemma',
        phone: '+251 911 000 001',
        email: 'owner@lakeside.example',
        location: 'Addis Ababa',
        source: 'Referral',
        status: 'ACTIVE',
        salesRepId: mktg,
        supportRepId: emp['natnael@restorch.com'].id,
        implementerId: emp['minilik@restorch.com'].id,
      },
    });
    await prisma.subscription.create({
      data: {
        customerId: c.id,
        projectId: project.Restorch.id,
        plan: 'Restorch Pro',
        billingFrequency: 'MONTHLY',
        amountCents: 4900,
        startDate: dateOnly(addDays(today, -60)),
        renewalDate: dateOnly(addDays(today, 5)),
        status: 'ACTIVE',
        paymentStatus: 'UNPAID',
        accountManagerId: emp['arsema@restorch.com'].id,
      },
    });
  }

  // ---------- 200 sample tasks (idempotent: only tasks this seeder created are replaced) ----------
  const taskTemplates = [
    'Prepare onboarding guide for a new customer',
    'Review weekly sales pipeline',
    'Fix reported bug in the dashboard',
    'Draft social media calendar',
    'Follow up with a warm lead',
    'Update the project status page',
    'Write release notes',
    'Schedule a training session',
    'Audit customer subscription renewals',
    'Design a landing page mockup',
    'Record a product demo video',
    'Analyze support ticket trends',
    'Plan next sprint backlog',
    'Improve API error messages',
    'Collect feedback from pilot users',
    'Reconcile monthly expenses',
    'Prepare the quarterly report',
    'Test the mobile layout',
    'Reply to partnership inquiries',
    'Optimize the slow database query',
    'Migrate legacy customer records',
    'Write a blog post about a feature',
    'Interview candidates for a role',
    'Set up monitoring alerts',
    'Document the deployment process',
  ];
  const statuses = ['NOT_STARTED', 'NOT_STARTED', 'IN_PROGRESS', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'DONE', 'SKIPPED'];
  const priorities = ['LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'URGENT'];

  await prisma.task.deleteMany({ where: { title: { startsWith: '[seed] ' } } });
  const projectList = Object.values(project);
  const employeeList = people.map((p) => emp[p.email].id);
  const createdTasks: Array<{ id: string }> = [];
  for (let i = 0; i < 200; i++) {
    const status = statuses[i % statuses.length];
    const assignee = employeeList[i % employeeList.length];
    const creator = employeeList[(i + 2) % employeeList.length];
    const t = await prisma.task.create({
      data: {
        projectId: projectList[i % projectList.length].id,
        title: `[seed] ${taskTemplates[i % taskTemplates.length]}`,
        description: `Sample task #${i + 1} for testing lists, filters and boards.`,
        priority: priorities[i % priorities.length] as any,
        status: status as any,
        dueDate: dateOnly(addDays(today, (i % 20) - 7)),
        completedAt: status === 'DONE' ? new Date() : null,
        createdById: creator,
        assigneeId: assignee,
      },
    });
    createdTasks.push(t);
  }
  // Subtasks and comments on the first few tasks so detail views have data.
  for (let i = 0; i < 20; i++) {
    await prisma.task.create({
      data: { projectId: projectList[i % projectList.length].id, title: `[seed] Subtask ${i + 1}`, createdById: employeeList[i % employeeList.length], parentId: createdTasks[i].id },
    });
    await prisma.taskComment.create({
      data: { taskId: createdTasks[i].id, authorId: employeeList[(i + 1) % employeeList.length], body: `Sample comment on task ${i + 1}.`, management: i % 4 === 0 },
    });
  }

  console.log('Seed complete.');
  console.log(`Team accounts (password: ${SEED_PASSWORD}):`);
  for (const p of people) console.log(`  ${p.email}  (${p.role})`);
  console.log('Generate invite links for new people from Employees or Settings → Team invites.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
