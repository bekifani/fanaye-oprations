/**
 * Sample data for local development. Safe to re-run: records are matched by unique keys
 * and created only when missing. Run with: npm run db:seed (after migrations).
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { addDays, dateOnly, todayKey } from './common/time';

const prisma = new PrismaClient();
export const SEED_PASSWORD = 'ChangeMe@123';

async function main() {
  const hash = await bcrypt.hash(SEED_PASSWORD, 10);
  const today = todayKey(180);

  // Departments
  for (const name of ['Management', 'Operations', 'Human Resources', 'Marketing', 'Sales', 'Customer Success', 'Creative']) {
    await prisma.department.upsert({ where: { name }, update: {}, create: { name } });
  }
  const dept = (name: string) => prisma.department.findUniqueOrThrow({ where: { name } });

  // Employees (one global identity each)
  const people = [
    { code: 'EMP-0001', fullName: 'Daniel Kebede', email: 'admin@company.local', role: 'SUPER_ADMIN', jobTitle: 'Founder & CEO', d: 'Management' },
    { code: 'EMP-0002', fullName: 'Hana Girma', email: 'ops@company.local', role: 'OPERATIONS_MANAGER', jobTitle: 'Operations Manager', d: 'Operations' },
    { code: 'EMP-0003', fullName: 'Selam Bekele', email: 'hr@company.local', role: 'HR_MANAGER', jobTitle: 'HR Manager', d: 'Human Resources' },
    { code: 'EMP-0004', fullName: 'Dawit Mekonnen', email: 'marketing@company.local', role: 'MARKETING_MANAGER', jobTitle: 'Marketing Manager', d: 'Marketing' },
    { code: 'EMP-0005', fullName: 'Rahel Abebe', email: 'sales@company.local', role: 'EMPLOYEE', jobTitle: 'Sales Representative', d: 'Sales' },
    { code: 'EMP-0006', fullName: 'Kidus Haile', email: 'support@company.local', role: 'EMPLOYEE', jobTitle: 'Customer Support', d: 'Customer Success' },
    { code: 'EMP-0007', fullName: 'Meron Assefa', email: 'editor@company.local', role: 'EMPLOYEE', jobTitle: 'Social Media Editor', d: 'Creative' },
    { code: 'EMP-0008', fullName: 'Yonas Tadesse', email: 'implementation@company.local', role: 'EMPLOYEE', jobTitle: 'Implementation Specialist', d: 'Customer Success' },
  ] as const;

  const emp: Record<string, { id: string }> = {};
  for (const p of people) {
    const d = await dept(p.d);
    emp[p.email] = await prisma.employee.upsert({
      where: { email: p.email },
      update: {},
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
  const ops = emp['ops@company.local'].id;
  const mktg = emp['marketing@company.local'].id;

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
  await assign('marketing@company.local', 'Restorch', 'Marketing Manager');
  await assign('sales@company.local', 'Restorch', 'Sales Representative');
  await assign('support@company.local', 'Restorch', 'Customer Support');
  await assign('editor@company.local', 'Restorch', 'Social Media Editor');
  await assign('implementation@company.local', 'Restorch', 'Implementation Specialist');
  await assign('sales@company.local', 'Tena Meaza', 'Sales Representative');
  await assign('editor@company.local', 'Tena Meaza', 'Social Media Editor');
  await assign('implementation@company.local', 'SpeedOps', 'Implementation Specialist');
  await assign('support@company.local', 'SpeedOps', 'Customer Support');
  await assign('marketing@company.local', 'TefTef', 'Marketing Manager');

  // Daily checklist items (from the specification)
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

  // KPIs (dynamic definitions)
  const kpis: Array<any> = [
    { position: 'Sales Representative', name: 'Prospects contacted', target: 50, period: 'WEEKLY', unit: 'prospects', aggregation: 'SUM', requiresEvidence: false, assignee: 'sales@company.local' },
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
        salesRepId: emp['sales@company.local'].id,
        supportRepId: emp['support@company.local'].id,
        implementerId: emp['implementation@company.local'].id,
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
        accountManagerId: emp['sales@company.local'].id,
      },
    });
  }

  console.log('Seed complete.');
  console.log(`Sign in with any of these accounts (password: ${SEED_PASSWORD}):`);
  for (const p of people) console.log(`  ${p.email}  (${p.role})`);
  console.log('Change these passwords before using the system for real.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
