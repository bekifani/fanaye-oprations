/**
 * Seed real Restorch daily/weekly checklists (+ marketing / social KPIs) for go-live.
 *
 * Roles (Restorch only):
 *   - Tech Lead                 → minilik@restorch.com
 *   - Marketing & Sales         → danay@restorch.com
 *   - Admin & Operations Manager → abraham@restorch.com
 *   - Sales Representative      → arsema@restorch.com  (daily sales report)
 *   - Social Media Editor       → arsema@restorch.com  (social media report)
 *   - Partnership & Collaboration → natnael@restorch.com
 *
 * Prerequisite: npm run db:purge-work  (or ensure old fake checklists/tasks are gone)
 * Run: npm run db:seed-ops
 */
import 'dotenv/config';
import { PrismaClient, ChecklistRecurrence, Priority } from '@prisma/client';

const prisma = new PrismaClient();

const DAY: Record<string, string> = {
  Monday: '1',
  Tuesday: '2',
  Wednesday: '3',
  Thursday: '4',
  Friday: '5',
  Saturday: '6',
  Sunday: '7',
};

type ItemSpec = {
  title: string;
  description?: string;
  dueTime?: string | null;
  recurrence: ChecklistRecurrence;
  weekdays?: string | null;
  priority?: Priority;
  requiresEvidence?: boolean;
};

async function ensureAssignment(employeeId: string, projectId: string, position: string) {
  await prisma.projectAssignment.upsert({
    where: { employeeId_projectId_position: { employeeId, projectId, position } },
    update: { active: true },
    create: { employeeId, projectId, position, startDate: new Date(), active: true },
  });
}

async function seedItems(
  projectId: string,
  position: string,
  assigneeId: string,
  items: ItemSpec[],
) {
  let created = 0;
  for (const it of items) {
    const exists = await prisma.checklistItem.findFirst({
      where: { projectId, position, title: it.title, assigneeId },
    });
    if (exists) continue;
    await prisma.checklistItem.create({
      data: {
        projectId,
        position,
        assigneeId,
        title: it.title,
        description: it.description ?? null,
        dueTime: it.dueTime ?? null,
        recurrence: it.recurrence,
        weekdays: it.weekdays ?? null,
        priority: it.priority ?? 'MEDIUM',
        requiresEvidence: it.requiresEvidence ?? false,
        active: true,
      },
    });
    created++;
  }
  return created;
}

async function upsertKpi(data: {
  projectId: string;
  position?: string | null;
  assigneeId?: string | null;
  name: string;
  description?: string;
  target: number;
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  unit: string;
  measurementType?: 'COUNT' | 'PERCENTAGE' | 'CURRENCY' | 'DURATION';
  aggregation?: 'SUM' | 'AVERAGE' | 'LATEST';
  requiresEvidence?: boolean;
  weight?: number;
  createdById: string;
}) {
  const existing = await prisma.kpiDefinition.findFirst({
    where: {
      projectId: data.projectId,
      name: data.name,
      ...(data.assigneeId ? { assigneeId: data.assigneeId } : { position: data.position ?? undefined }),
    },
  });
  if (existing) {
    await prisma.kpiDefinition.update({
      where: { id: existing.id },
      data: {
        target: data.target,
        period: data.period,
        unit: data.unit,
        measurementType: data.measurementType ?? 'COUNT',
        aggregation: data.aggregation ?? 'SUM',
        requiresEvidence: data.requiresEvidence ?? false,
        weight: data.weight ?? 1,
        active: true,
        description: data.description ?? existing.description,
        assigneeId: data.assigneeId ?? null,
        position: data.assigneeId ? null : data.position ?? null,
      },
    });
    return 'updated';
  }
  await prisma.kpiDefinition.create({
    data: {
      projectId: data.projectId,
      position: data.assigneeId ? null : data.position ?? null,
      assigneeId: data.assigneeId ?? null,
      name: data.name,
      description: data.description ?? null,
      target: data.target,
      period: data.period,
      unit: data.unit,
      measurementType: data.measurementType ?? 'COUNT',
      aggregation: data.aggregation ?? 'SUM',
      requiresEvidence: data.requiresEvidence ?? false,
      requiresApproval: true,
      weight: data.weight ?? 1,
      createdById: data.createdById,
      active: true,
      startDate: new Date(),
    },
  });
  return 'created';
}

async function main() {
  const restorch = await prisma.project.findFirst({ where: { name: 'Restorch' } });
  if (!restorch) throw new Error('Project "Restorch" not found. Run the base seed first.');

  const minilik = await prisma.employee.findUnique({ where: { email: 'minilik@restorch.com' } });
  const danay = await prisma.employee.findUnique({ where: { email: 'danay@restorch.com' } });
  const abraham = await prisma.employee.findUnique({ where: { email: 'abraham@restorch.com' } });
  const arsema = await prisma.employee.findUnique({ where: { email: 'arsema@restorch.com' } });
  const natnael = await prisma.employee.findUnique({ where: { email: 'natnael@restorch.com' } });
  if (!minilik || !danay || !abraham || !arsema || !natnael) {
    throw new Error('Missing team accounts (minilik / danay / abraham / arsema / natnael).');
  }

  const POS = {
    tech: 'Tech Lead',
    marketing: 'Marketing & Sales',
    ops: 'Admin & Operations Manager',
    sales: 'Sales Representative',
    social: 'Social Media Editor',
    partnership: 'Partnership & Collaboration',
  } as const;

  await ensureAssignment(minilik.id, restorch.id, POS.tech);
  await ensureAssignment(danay.id, restorch.id, POS.marketing);
  await ensureAssignment(abraham.id, restorch.id, POS.ops);
  await ensureAssignment(arsema.id, restorch.id, POS.sales);
  await ensureAssignment(arsema.id, restorch.id, POS.social);
  await ensureAssignment(natnael.id, restorch.id, POS.partnership);

  // ---------- Tech Lead (Minilik) — Restorch ----------
  const techDaily: ItemSpec[] = [
    'Backup finished',
    'Server and database up',
    'No critical errors',
    'POS, tablets, and kitchen online',
    'Staff on correct shift',
    'Orders reach kitchen fast',
    'Bank verify working',
    'Cash dropped and drawer approved',
    'Day locked',
  ].map((title) => ({
    title,
    description: 'Tech Lead · Restorch daily ops health',
    recurrence: 'EVERY_WORKDAY' as const,
    dueTime: '17:00',
    priority: 'HIGH' as const,
  }));

  const techWeekly: ItemSpec[] = [
    'Test restore one backup',
    'Full DB backup off-server',
    'Review staff access',
    'Review failed transfers',
    'Check waiter table assignment',
    'Test printers and spare tablets',
    'Staging before production deploy',
  ].map((title) => ({
    title,
    description: 'Tech Lead · Restorch weekly ops',
    recurrence: 'WEEKLY' as const,
    weekdays: '6',
    priority: 'HIGH' as const,
  }));

  // ---------- Marketing & Sales (Danay) ----------
  const mktDaily: ItemSpec[] = [
    {
      title: 'Review the pipeline daily with the Cold Call Team and Door-to-Door Team',
      description: 'Focus: Pipeline Review',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '09:30',
    },
    {
      title: 'Verify every prospect is a decision maker',
      description: 'Focus: Pipeline Hygiene',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '10:00',
    },
    {
      title: 'Confirm cold calls are completed and logged with outcomes and demo notes',
      description: 'Focus: Cold Call Team · Target: 50 calls/person/day',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
      priority: 'HIGH',
    },
    {
      title: 'Confirm restaurant visits are completed and contacts are logged',
      description: 'Focus: Door-to-Door Team · Target: 7–8 visits/day',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
      priority: 'HIGH',
    },
    {
      title: 'Ensure demos are held daily',
      description: 'Focus: Demo Demonstration · Target: ≥1 demo/day',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Confirm social media replied to comments/DMs and passed leads to sales same day',
      description: 'Focus: Social Media Team',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:30',
    },
  ];

  const mktWeekly: ItemSpec[] = [
    {
      title: 'Approve and lock the content calendar one week ahead (and approve content budget)',
      description: 'Focus: Content Lock · Target: 1 week ahead',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Track progress toward the weekly demo target (10 demos)',
      description: 'Focus: Demo Target · Target: 10 demos/week',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Track completed demos, demo-to-paid conversion, and paid restaurants vs monthly target',
      description: 'Focus: Closing Target · Paid 1–2/week · conversion ≥25% · monthly 8/10/12',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'URGENT',
    },
    {
      title: 'Audit weekly cold calls per person and door-to-door visits',
      description: 'Focus: Outbound Volume · 250 calls/person · 35–40 visits',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Review weekly qualified leads from the marketing angle',
      description: 'Focus: Marketing & Spend',
      recurrence: 'WEEKLY',
      weekdays: '6',
    },
    {
      title: 'Review all lost deals and verify each has a logged reason',
      description: 'Focus: Lost-Deal Review',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Hold weekly one-on-one coaching with Sales Reps and Social Media Team',
      description: 'Focus: Team Coaching · based on weekly KPIs',
      recurrence: 'WEEKLY',
      weekdays: '6',
    },
    {
      title: 'Run scheduled high-priority demos and step in to close deals',
      description: 'Focus: Deal Execution',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
  ];

  // ---------- Operations (Abraham) ----------
  const opsDaily: ItemSpec[] = [
    { time: '08:30', task: 'Run 15-minute stand-up (done, plan, blocked-by)' },
    { time: '09:30', task: 'Confirm tech 9:00 health status is posted' },
    { time: '10:00', task: 'Pipeline scan: every lead has an owner, next step and date' },
    { time: '10:00', task: 'Chase agreed-but-unpaid deals and log the reasons' },
    { time: '11:00', task: 'Onboarding check: paid restaurants started in 24h, live in 3 days' },
    { time: '11:00', task: 'Client health: review Yellow/Red clients, tell the CEO about any Red' },
    { time: '12:00', task: 'Escalate anything blocked over 24h to the CEO and log it' },
    { time: '17:00', task: 'Confirm tech 5:00 check is done before the dinner rush' },
    { time: '18:00', task: "Read everyone's daily update and chase missing ones" },
    { time: '18:30', task: 'Send the CEO a 3-line summary: win, risk, blocked' },
    { time: '18:30', task: 'Record new paid, demos, open blockers and Red clients' },
  ].map((row) => ({
    title: row.task,
    description: `Operations · daily · due ${row.time}`,
    dueTime: row.time,
    recurrence: 'EVERY_WORKDAY' as const,
    priority: 'HIGH' as const,
  }));

  const opsWeekly: ItemSpec[] = [
    { day: 'Monday', task: 'Pre-fill the scorecard and chair the 60-minute review (Red clients, scorecard, pipeline, blockers)' },
    { day: 'Monday', task: "Agree each person's top 3 for the week" },
    { day: 'Tuesday', task: 'Review visits, calls, and the next testimonial, referral or case-study ask with Natnael' },
    { day: 'Wednesday', task: 'Mid-week pulse: paid restaurants, demos, go-lives, open bugs vs targets' },
    { day: 'Wednesday', task: 'Review the bug and feature log against the 3-client rule' },
    { day: 'Thursday', task: 'Check release notes reached sales and support, and manuals match the product' },
    { day: 'Thursday', task: 'Check days from payment to live for each new client' },
    { day: 'Friday', task: 'Collect all scorecards by 5 pm and Green/Yellow/Red ratings' },
    { day: 'Friday', task: 'Run the lost-deal review' },
    { day: 'Friday', task: 'Run the handoff audit (same day, 24 hours, 15 minutes)' },
    { day: 'Friday', task: 'Send the weekly summary to the CEO' },
  ].map((row) => ({
    title: row.task,
    description: `Operations · ${row.day}`,
    recurrence: 'SELECTED_WEEKDAYS' as const,
    weekdays: DAY[row.day],
    priority: 'HIGH' as const,
    dueTime: row.day === 'Friday' ? '17:00' : '10:00',
  }));

  // ---------- Arsema — Daily sales & Marketing report (Sales Representative) ----------
  const salesDaily: ItemSpec[] = [
    {
      title: 'Log customer contact details (business, person, status, next action)',
      description:
        'Daily sales report · Contact status: interested | not interested | no answer | follow up required | demo scheduled',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Record daily achievements (what I accomplished today)',
      description: 'Daily sales report · narrative',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:30',
      priority: 'HIGH',
    },
    {
      title: 'Record customer feedback (questions, concerns, objections)',
      description: 'Daily sales report · narrative',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:30',
    },
    {
      title: 'Record challenges faced today',
      description: 'Daily sales report · narrative',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:30',
    },
    {
      title: "Set tomorrow's sales priorities (up to 5)",
      description: 'Daily sales report · next working day priorities',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '18:00',
      priority: 'HIGH',
    },
  ];

  const salesWeekly: ItemSpec[] = [
    {
      title: 'Weekly sales contact review (pipeline statuses and next actions)',
      description: 'Weekly sales report · interested / follow-up / demos scheduled',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Weekly sales challenges and wins summary',
      description: 'Weekly sales report · narrative for leadership',
      recurrence: 'WEEKLY',
      weekdays: '6',
    },
    {
      title: 'Confirm next-week sales priorities with Marketing Lead',
      description: 'Weekly sales report · align with Danay',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
  ];

  // ---------- Arsema — Social media activities report (Social Media Editor) ----------
  const socialDaily: ItemSpec[] = [
    {
      title: 'Research content ideas (target: 4)',
      description: 'Social media daily · activity vs target',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '11:00',
      priority: 'HIGH',
    },
    {
      title: 'Prepare videos/posts (target: 2)',
      description: 'Social media daily · activity vs target',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '14:00',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Publish content (target: 2)',
      description: 'Social media daily · activity vs target',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '16:00',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Publish stories (target: 2)',
      description: 'Social media daily · activity vs target',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '16:30',
    },
    {
      title: 'Respond to all comments and messages',
      description: 'Social media daily · target: All · pass leads to sales same day',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
      priority: 'HIGH',
    },
    {
      title: 'Review competitor pages (target: 2 across platforms)',
      description: 'Social media daily · competitors',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '12:00',
    },
    {
      title: 'Complete audience engagement activities',
      description: 'Social media daily · engagement',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
    },
    {
      title: 'Log content publishing details (topic, type, platform, status, pillar)',
      description:
        'Social media daily · type: video/image/text · status: published/pending · pillars: natural/educational/funny/reviews',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:30',
      requiresEvidence: true,
    },
    {
      title: 'Record content performance (views, likes, comments, shares, saves, followers, visits, DMs)',
      description: 'Social media daily · performance indicators',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:45',
      priority: 'HIGH',
    },
    {
      title: 'Record audience engagement (inquiries, interested owners, demo requests)',
      description: 'Social media daily · lead funnel from social',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:45',
      priority: 'HIGH',
    },
    {
      title: 'Record challenges and observations (what worked / didn’t / audience feedback)',
      description: 'Social media daily · narrative',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '18:00',
    },
    {
      title: "Set tomorrow's social media priorities (up to 5)",
      description: 'Social media daily · next day plan',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '18:00',
      priority: 'HIGH',
    },
  ];

  const socialWeekly: ItemSpec[] = [
    {
      title: 'Weekly content performance review (views, engagement, followers)',
      description: 'Social media weekly · roll up daily performance',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Weekly content calendar lock for next week',
      description: 'Social media weekly · topics, pillars, platforms',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Weekly social lead summary (inquiries, interested owners, demo requests)',
      description: 'Social media weekly · handoff to sales',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Weekly social challenges and what to improve next week',
      description: 'Social media weekly · narrative',
      recurrence: 'WEEKLY',
      weekdays: '6',
    },
  ];

  // ---------- Natnael — Partnership & Collaboration ----------
  const partnershipDaily: ItemSpec[] = [
    {
      title: 'Confirm scheduled on-site restaurant/hotel visits for the day',
      description: 'Track A: Carryover Client Visits (Customer Satisfaction & Onboarding)',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '09:00',
      priority: 'HIGH',
    },
    {
      title: 'Conduct on-site CSAT or onboarding visit, record Health Score (Green/Yellow/Red), and collect supplier referrals',
      description: 'Track A: Carryover Client Visits (Customer Satisfaction & Onboarding)',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '16:00',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Call suppliers from the contact list to introduce Restorch and book in-person collaboration meetings',
      description: 'Track B: Supplier Collaboration & Outreach · Target: Minimum 10 Suppliers/week',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '11:00',
      priority: 'HIGH',
    },
    {
      title: 'Conduct scheduled in-person supplier meetings and present the collaboration pitch',
      description: 'Track B: Supplier Collaboration & Outreach',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '15:00',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: "Follow up with contacted suppliers and update each supplier's collaboration status and next step",
      description: 'Track B: Supplier Collaboration & Outreach',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '17:00',
      priority: 'HIGH',
    },
    {
      title: "Review and prepare tailored pitch talking points ahead of the day's client and supplier meetings",
      description: 'Track C: Internal Alignment & Weekly Reporting',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '08:45',
    },
    {
      title: 'Log daily outcomes (visits completed, suppliers called/met, and key takeaways) for the weekly report',
      description: 'Track C: Internal Alignment & Weekly Reporting',
      recurrence: 'EVERY_WORKDAY',
      dueTime: '18:00',
      priority: 'HIGH',
    },
  ];

  const partnershipWeekly: ItemSpec[] = [
    {
      title: 'Leftover Client #1 — Complete on-site CSAT audit / onboarding check-in, assign Health Score, collect supplier referrals',
      description: 'Track A: Carryover Client Visits',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Leftover Client #2 — Complete on-site CSAT audit / onboarding check-in, assign Health Score, collect supplier referrals',
      description: 'Track A: Carryover Client Visits',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: "Bonanza Addis Hotel Follow-Up — Compile Friday's requirements discovery notes into a gap summary for Bereket & tech team",
      description: 'Track A: Carryover Client Visits',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Supplier #1 — Tracon Trading PLC (Coffee / Import-Export): In-person B2B collaboration pitch and co-marketing / referral terms',
      description: 'Track B: Supplier Collaboration & Outreach',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Supplier #2 — Alvima Food Complex (Flour, Pasta, Macaroni): In-person collaboration meeting and mutual restaurant-network value',
      description: 'Track B: Supplier Collaboration & Outreach',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Supplier #3 — Scheduled Priority Supplier (e.g. Gerji Chicken & Egg / previously booked): Hold in-person collaboration discussion',
      description: 'Track B: Supplier Collaboration & Outreach',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Suppliers #4–#6 (Booked / Priority Pipeline): Complete in-person meetings with 3 additional vetted suppliers from last week’s call list',
      description: 'Track B: Supplier Collaboration & Outreach',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: 'Suppliers #7–#10+ (Pipeline Expansion): Contact and pitch at least 4 additional suppliers from the 30+ list to hit 10+/week',
      description: 'Track B: Supplier Collaboration & Outreach · Target: Minimum 10 Suppliers',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'URGENT',
    },
    {
      title: 'Collaboration Pitch Prep: Finalize one-page talking points for Tier 1 (Factories) vs Tier 2 (Wholesale / Merkato)',
      description: 'Track C: Internal Alignment & Weekly Reporting',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
    {
      title: 'Management & Sales Alignment: Confirm Tier 2 co-marketing model (lead sharing vs in-shop branding) with Bereket and Dani',
      description: 'Track C: Internal Alignment & Weekly Reporting',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
    },
    {
      title: "End-of-Week Report: Log final visit outcomes, supplier statuses, and next week's actions for Bereket",
      description: 'Track C: Internal Alignment & Weekly Reporting',
      recurrence: 'WEEKLY',
      weekdays: '6',
      priority: 'HIGH',
      requiresEvidence: true,
    },
  ];

  const nTech = await seedItems(restorch.id, POS.tech, minilik.id, [...techDaily, ...techWeekly]);
  const nMkt = await seedItems(restorch.id, POS.marketing, danay.id, [...mktDaily, ...mktWeekly]);
  const nOps = await seedItems(restorch.id, POS.ops, abraham.id, [...opsDaily, ...opsWeekly]);
  const nSales = await seedItems(restorch.id, POS.sales, arsema.id, [...salesDaily, ...salesWeekly]);
  const nSocial = await seedItems(restorch.id, POS.social, arsema.id, [...socialDaily, ...socialWeekly]);
  const nPartner = await seedItems(restorch.id, POS.partnership, natnael.id, [
    ...partnershipDaily,
    ...partnershipWeekly,
  ]);

  console.log(
    `Checklist items created: tech=${nTech}, marketing=${nMkt}, ops=${nOps}, sales=${nSales}, social=${nSocial}, partnership=${nPartner}`,
  );

  // ---------- Marketing KPIs (numeric reporting) ----------
  const kpiSpecs = [
    {
      name: 'Cold calls per person',
      description: 'Daily outbound calls logged per sales person',
      target: 50,
      period: 'DAILY' as const,
      unit: 'calls',
      weight: 1,
    },
    {
      name: 'Restaurant visits',
      description: 'Door-to-door restaurant visits per day (target 7–8)',
      target: 8,
      period: 'DAILY' as const,
      unit: 'visits',
      weight: 1,
    },
    {
      name: 'Demos held',
      description: 'Product demos completed (at least 1/day)',
      target: 1,
      period: 'DAILY' as const,
      unit: 'demos',
      requiresEvidence: true,
      weight: 1.2,
    },
    {
      name: 'Weekly demos',
      description: 'Demo target per week',
      target: 10,
      period: 'WEEKLY' as const,
      unit: 'demos',
      requiresEvidence: true,
      weight: 1.5,
    },
    {
      name: 'Paid restaurants (weekly)',
      description: 'New paid restaurants closed this week (target 1–2)',
      target: 2,
      period: 'WEEKLY' as const,
      unit: 'restaurants',
      weight: 2,
    },
    {
      name: 'Cold calls per person (weekly)',
      description: 'Weekly cold-call volume per person',
      target: 250,
      period: 'WEEKLY' as const,
      unit: 'calls',
      weight: 1,
    },
    {
      name: 'Door-to-door visits (weekly)',
      description: 'Weekly restaurant visits (target 35–40)',
      target: 40,
      period: 'WEEKLY' as const,
      unit: 'visits',
      weight: 1,
    },
    {
      name: 'Demo-to-paid conversion',
      description: 'Share of demos that convert to paid (minimum 25%)',
      target: 25,
      period: 'WEEKLY' as const,
      unit: '%',
      measurementType: 'PERCENTAGE' as const,
      aggregation: 'LATEST' as const,
      weight: 1.5,
    },
    {
      name: 'Paid restaurants (monthly)',
      description: 'Monthly paid restaurant target band 8 / 10 / 12 — tracking against 10',
      target: 10,
      period: 'MONTHLY' as const,
      unit: 'restaurants',
      weight: 2,
    },
  ];

  for (const k of kpiSpecs) {
    const action = await upsertKpi({
      projectId: restorch.id,
      position: POS.marketing,
      assigneeId: danay.id,
      createdById: abraham.id,
      ...k,
    });
    console.log(`  KPI ${action}: ${k.name} (Danay)`);
  }

  // ---------- Arsema social / sales KPIs ----------
  const arsemaKpis = [
    {
      name: 'Content ideas researched',
      description: 'Daily content ideas researched (target 4)',
      target: 4,
      period: 'DAILY' as const,
      unit: 'ideas',
      position: POS.social,
      weight: 1,
    },
    {
      name: 'Videos/posts prepared',
      description: 'Daily videos or posts prepared (target 2)',
      target: 2,
      period: 'DAILY' as const,
      unit: 'posts',
      requiresEvidence: true,
      position: POS.social,
      weight: 1.2,
    },
    {
      name: 'Content published',
      description: 'Daily content published (target 2)',
      target: 2,
      period: 'DAILY' as const,
      unit: 'posts',
      requiresEvidence: true,
      position: POS.social,
      weight: 1.5,
    },
    {
      name: 'Stories published',
      description: 'Daily stories published (target 2)',
      target: 2,
      period: 'DAILY' as const,
      unit: 'stories',
      position: POS.social,
      weight: 1,
    },
    {
      name: 'Competitor pages reviewed',
      description: 'Daily competitor pages reviewed across platforms (target 2)',
      target: 2,
      period: 'DAILY' as const,
      unit: 'pages',
      position: POS.social,
      weight: 0.8,
    },
    {
      name: 'Customer inquiries from social',
      description: 'Daily customer inquiries received via social',
      target: 3,
      period: 'DAILY' as const,
      unit: 'inquiries',
      position: POS.social,
      weight: 1.2,
    },
    {
      name: 'Interested restaurant owners',
      description: 'Daily interested restaurant owners from social',
      target: 2,
      period: 'DAILY' as const,
      unit: 'owners',
      position: POS.social,
      weight: 1.5,
    },
    {
      name: 'Demo requests from social',
      description: 'Daily demo requests generated from social',
      target: 1,
      period: 'DAILY' as const,
      unit: 'requests',
      position: POS.social,
      weight: 1.5,
    },
    {
      name: 'Weekly content published',
      description: 'Weekly published posts/videos rollup (≈10)',
      target: 10,
      period: 'WEEKLY' as const,
      unit: 'posts',
      requiresEvidence: true,
      position: POS.social,
      weight: 1.5,
    },
    {
      name: 'Weekly demo requests from social',
      description: 'Weekly demo requests generated via social',
      target: 5,
      period: 'WEEKLY' as const,
      unit: 'requests',
      position: POS.social,
      weight: 1.5,
    },
    {
      name: 'Sales contacts logged',
      description: 'Daily customer contacts logged with status and next action',
      target: 8,
      period: 'DAILY' as const,
      unit: 'contacts',
      requiresEvidence: true,
      position: POS.sales,
      weight: 1.5,
    },
    {
      name: 'Demos scheduled from contacts',
      description: 'Daily demos scheduled from sales outreach',
      target: 1,
      period: 'DAILY' as const,
      unit: 'demos',
      position: POS.sales,
      weight: 1.5,
    },
  ];

  for (const k of arsemaKpis) {
    const { position, ...rest } = k;
    const action = await upsertKpi({
      projectId: restorch.id,
      position,
      assigneeId: arsema.id,
      createdById: abraham.id,
      ...rest,
    });
    console.log(`  KPI ${action}: ${k.name} (Arsema · ${position})`);
  }

  // ---------- Natnael partnership KPIs ----------
  const natnaelKpis = [
    {
      name: 'On-site client visits',
      description: 'Daily CSAT / onboarding visits completed',
      target: 1,
      period: 'DAILY' as const,
      unit: 'visits',
      requiresEvidence: true,
      weight: 1.5,
    },
    {
      name: 'Suppliers called',
      description: 'Daily supplier outreach calls to book collaboration meetings',
      target: 5,
      period: 'DAILY' as const,
      unit: 'calls',
      weight: 1.2,
    },
    {
      name: 'In-person supplier meetings',
      description: 'Daily in-person supplier collaboration meetings held',
      target: 1,
      period: 'DAILY' as const,
      unit: 'meetings',
      requiresEvidence: true,
      weight: 1.5,
    },
    {
      name: 'Suppliers contacted / pitched (weekly)',
      description: 'Weekly supplier outreach toward minimum 10 suppliers',
      target: 10,
      period: 'WEEKLY' as const,
      unit: 'suppliers',
      weight: 2,
    },
    {
      name: 'In-person supplier collaborations (weekly)',
      description: 'Weekly completed in-person supplier collaboration meetings',
      target: 6,
      period: 'WEEKLY' as const,
      unit: 'meetings',
      requiresEvidence: true,
      weight: 2,
    },
    {
      name: 'Client health visits completed (weekly)',
      description: 'Weekly leftover / carryover CSAT or onboarding visits completed',
      target: 2,
      period: 'WEEKLY' as const,
      unit: 'visits',
      requiresEvidence: true,
      weight: 1.5,
    },
  ];

  for (const k of natnaelKpis) {
    const action = await upsertKpi({
      projectId: restorch.id,
      position: POS.partnership,
      assigneeId: natnael.id,
      createdById: abraham.id,
      ...k,
    });
    console.log(`  KPI ${action}: ${k.name} (Natnael)`);
  }

  const totals = await prisma.checklistItem.groupBy({
    by: ['position', 'recurrence'],
    where: { projectId: restorch.id, active: true },
    _count: true,
  });
  console.log('Restorch checklist summary:');
  for (const row of totals) {
    console.log(`  ${row.position} · ${row.recurrence}: ${row._count}`);
  }
  console.log('Seed-ops complete.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
