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

  // Real checklists + role KPIs: npm run db:seed-ops (after db:purge-work).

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

  // Demo board tasks are NOT seeded anymore (go-live). Use:
  //   npm run db:purge-work
  //   npm run db:seed-ops
  // for real Restorch daily/weekly checklists + marketing KPIs.

  console.log('Seed complete (accounts, projects, assignments).');
  console.log(`Team accounts (password: ${SEED_PASSWORD}):`);
  for (const p of people) console.log(`  ${p.email}  (${p.role})`);
  console.log('Go-live ops: npm run db:purge-work && npm run db:seed-ops');
  console.log('Generate invite links for new people from Employees or Settings → Team invites.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
