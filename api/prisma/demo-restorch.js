/**
 * Demo data for the Restorch positions (from "Restorch Positions: Checklists and KPIs").
 *
 *  - Creates the 13 positions as people, departments, project assignments and manager links
 *  - Creates the daily / weekly / monthly checklist items and KPI definitions for every position
 *  - Generates three months of history (checklist completions and KPI entries) for the people
 *
 * Run from the api folder:   node prisma/demo-restorch.js
 * Safe to re-run: existing items, KPIs and people are reused. History is only generated once.
 *
 * Dummy logins for the new people: <their email> / Demo@12345
 * The CEO account (bereketmesefen@gmail.com) keeps its existing password.
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const PROJECT_ID = 'cmx8htzq1000518qxapodcfdj'; // Restorch
const DEMO_PASSWORD = 'Demo@12345';
const HISTORY_FROM = '2026-09-04';
const HISTORY_TO = '2026-12-03';
const PENDING_FROM = '2026-11-28'; // entries from this date onward stay awaiting review
const ASSIGNED_FROM = new Date('2026-09-01T00:00:00Z');

const POS = {
  CEO: 'CEO & Product Owner',
  OPS: 'Operations Manager',
  GROWTH: 'Head of Growth (Marketing & Sales)',
  HUNTER: 'Sales Rep 1: Hunter',
  CLOSER: 'Sales Rep 2: Closer',
  CONTENT: 'Social Media: Content & Video',
  COMMUNITY: 'Social Media: Community & Leads',
  PUBLISH: 'Social Media: Publishing & Prices',
  CS: 'Customer Success Lead',
  IMPL: 'Implementation Specialist',
  SUPPORT: 'Support Representative',
  TECH: 'Tech Lead & Operations',
  DEV: 'Developer',
};

const TEAM = {
  [POS.CEO]: 'Leadership',
  [POS.OPS]: 'Leadership',
  [POS.GROWTH]: 'Growth',
  [POS.HUNTER]: 'Growth',
  [POS.CLOSER]: 'Growth',
  [POS.CONTENT]: 'Growth',
  [POS.COMMUNITY]: 'Growth',
  [POS.PUBLISH]: 'Growth',
  [POS.CS]: 'Customer Success',
  [POS.IMPL]: 'Customer Success',
  [POS.SUPPORT]: 'Customer Success',
  [POS.TECH]: 'Tech',
  [POS.DEV]: 'Tech',
};

// Who holds each position. Positions without a person (Ops Manager, Implementation, Support) are
// set up but have no history until someone is hired into them.
const PEOPLE = [
  { key: 'bereket', existingEmail: 'bereketmesefen@gmail.com', fullName: 'Bereket Mesefen', position: POS.CEO, manager: null, role: 'SUPER_ADMIN' },
  { key: 'danay', email: 'danay.berhane@restorch-demo.test', fullName: 'Danay Berhane', position: POS.GROWTH, manager: 'bereket' },
  { key: 'hunter', email: 'hunter.demo@restorch-demo.test', fullName: 'Hunter Demo', position: POS.HUNTER, manager: 'danay' },
  { key: 'closer', email: 'closer.demo@restorch-demo.test', fullName: 'Closer Demo', position: POS.CLOSER, manager: 'danay' },
  { key: 'halawa', email: 'halawa.demo@restorch-demo.test', fullName: 'Halawa Demo', position: POS.CONTENT, manager: 'danay' },
  { key: 'eden', email: 'eden.demo@restorch-demo.test', fullName: 'Eden Demo', position: POS.COMMUNITY, manager: 'danay' },
  { key: 'arsema', existingId: 'cmx8hzhth000b18qxjt0txokd', fullName: 'Arsema Habtamu', position: POS.PUBLISH, manager: 'danay' },
  { key: 'natnael', email: 'natnael.samuel@restorch-demo.test', fullName: 'Natnael Samuel', position: POS.CS, manager: 'bereket' },
  { key: 'minilik', email: 'minilik.belachew@restorch-demo.test', fullName: 'Minilik Belachew', position: POS.TECH, manager: 'bereket' },
  { key: 'mekdim', email: 'mekdim.wondimu@restorch-demo.test', fullName: 'Mekdim Wondimu', position: POS.DEV, manager: 'minilik' },
];

// Checklist items. Frequency: D = every working day, W = weekly (day 1 = Mon .. 7 = Sun), M = monthly (day of month).
const D = (title, time) => ({ f: 'D', title, time });
const W = (title, day = 1) => ({ f: 'W', title, day });
const M = (title, day = 1) => ({ f: 'M', title, day });

const COMMON_DAILY = [
  D('Join the 15-minute stand-up'),
  D('Keep the tracker updated'),
  D('Post daily update by 6 pm', '18:00'),
];

const CHECKLISTS = {
  [POS.CEO]: [
    D('Check pipeline and scorecard in the tracker'),
    D('Clear every Blocked task within 24 hours'),
    D('Approve discounts and follow up key deals'),
    D('Partnership outreach, prep or follow-up'),
    W('Chair the Monday review'),
    W('Hold 1 partner meeting with a written meeting plan'),
    W('Read every weekly report'),
    W('Approve partner proposals'),
    W('Review Red customers'),
    M('Monthly review of results vs target'),
    M('Reset funnel targets'),
    M('Decide pricing and payment-offer test'),
    M('Review hiring'),
    M('Share results with the team'),
  ],
  [POS.OPS]: [
    D('Run the stand-up'),
    D('Review checklist submissions and scores by 9:30', '09:30'),
    D("Assign tasks on top of each person's routine"),
    D('Chase overdue and Blocked tasks'),
    D('Check P1 tickets and incidents'),
    D('Check stuck leads with no next date'),
    W('Prepare the Monday review agenda'),
    W('Confirm weekly targets'),
    W('Review weekly reports and give feedback', 5),
    W('Check handoffs (paid → onboarding → customer success)'),
    W('Clean tracker data', 5),
    M('Monthly report to the CEO'),
    M('Recalibrate funnel targets from real rates'),
    M('Review role profiles and checklists'),
    M("Set next month's KPI targets"),
    M('One process improvement'),
  ],
  [POS.GROWTH]: [
    D('Review the pipeline with both reps (every lead has an owner and next date)'),
    D('Run or join demos'),
    D('Check ad results and new leads'),
    D("Approve tomorrow's social content"),
    D('Hand paid restaurants to Customer Success within 24 h'),
    D('Onboard paid restaurants until the specialist joins'),
    D('Post team sales numbers by 6 pm', '18:00'),
    W('Monday pipeline review per rep'),
    W('Listen to 2 calls per rep', 2),
    W('20-minute objection role play', 4),
    W('Lost-deal review and FAQ update', 5),
    W("Approve next week's content calendar", 5),
    W('Weekly report', 5),
    M('Monthly marketing plan and ad budget'),
    M('Review lead sources and conversion rates'),
    M('Review payment-offer test results'),
    M('Update scripts and playbook'),
  ],
  [POS.HUNTER]: [
    D('Add 10 new restaurants to the lead list'),
    D('Make 10 calls or visits'),
    D('Log every contact with its outcome'),
    D('Qualify each lead (size, branches, current system)'),
    D('Book demos only with owner or manager'),
    D('Share demo notes with the Closer 24 h before'),
    W('Monday review with own numbers'),
    W("Plan next week's walk-in areas"),
    W("Invite visited restaurants to the owners' Telegram channel", 5),
    W('Weekly report', 5),
    M('Review own conversion rates with Danay'),
    M('Clean the lead list (duplicates, wrong numbers)'),
    M('Plan new areas'),
  ],
  [POS.CLOSER]: [
    D("Run today's demos with the restaurant's own menu loaded"),
    D('Follow up every open deal and trial'),
    D('Send proposals the same day as the demo'),
    D('Log notes, objections and lost reasons'),
    D('Verify payments and hand over to onboarding'),
    W('Follow up each open deal at least twice'),
    W('Monday review'),
    W('Weekly report', 5),
    W('Bring new questions to the Friday FAQ review', 5),
    M('Review lost deals and objections'),
    M('Review days from demo to payment'),
    M('Get the agreed deals paid (first week of December)'),
  ],
  [POS.CONTENT]: [
    D("Shoot or edit today's planned content"),
    D('Capture a client or onboarding moment when one happens'),
    D("Prepare tomorrow's video for approval"),
    W("Plan next week's 5 ideas", 1),
    W('Scripts and hooks', 2),
    W('Batch shoot day', 3),
    W('Edit, Amharic captions, end card', 4),
    W('Record a founder clip with Bereket', 4),
    M('Plan the customer-journey series for one restaurant (with written permission)'),
    M('Review best and worst videos'),
    M('Refresh hooks and formats'),
  ],
  [POS.COMMUNITY]: [
    D('Check comments and DMs (morning, midday, afternoon)'),
    D('Reply within 1 hour'),
    D('Log every inquiry with name, phone and area'),
    D('Pass every lead to the Hunter the same day'),
    W("Run the weekly poll in the owners' channel"),
    W('Report inquiries and leads passed', 5),
    W('Share common questions with Danay for the FAQ', 5),
    M('Review which posts brought inquiries'),
    M('Report community growth'),
  ],
  [POS.PUBLISH]: [
    D("Publish today's post on schedule"),
    D("Post in the Telegram owners' channel"),
    D("Record yesterday's post results"),
    W('Collect ingredient prices by phone', 4),
    W('Publish the weekly price list', 5),
    W("Schedule next week's posts", 5),
    W('Send the weekly numbers report', 5),
    M('Pillar mix report (planned vs 25 / 25 / 20 / 15 / 15)'),
    M('Ad campaign results with Danay'),
  ],
  [POS.CS]: [
    D('Call new clients (first 30 days) due today'),
    D('Visit clients scheduled today'),
    D('Answer and log every support call until the Support Rep joins'),
    D('Follow up open issues until the owner confirms the fix'),
    D('Pass tech issues to Minilik with steps and priority'),
    W('Mark every client Green, Yellow or Red', 5),
    W('Tell the CEO about any Red client the same day', 5),
    W('Partnership follow-up with Bereket'),
    W('Ask for testimonials and referrals when due'),
    W('Weekly report', 5),
    M('Monthly business review with every client past day 90'),
    M('Renewal conversations at month 5'),
    M('Invoices and payment reminders after month 6'),
    M('Update customer manuals with the tech team'),
  ],
  [POS.IMPL]: [
    D('Start new paid restaurants within 24 h'),
    D('Encode menu, recipes and inventory'),
    D('Set up tablets, router and hardware'),
    D('Train staff by role (cashier, waiter, kitchen, manager)'),
    D('Record starting numbers (stock loss, closing time, payment errors)'),
    D('Owner signs the go-live checklist'),
    D('Hand over to Natnael on go-live day'),
    W('Day 7 check visits with Natnael'),
    W('Report onboardings in progress and any delays', 5),
    W('Suggest manual or training improvements', 5),
    M('Review days-to-live for every restaurant'),
    M('Update the onboarding checklist and training materials'),
  ],
  [POS.SUPPORT]: [
    D('Answer phone and Telegram support'),
    D('Log every call and message'),
    D('Solve how-to questions on the call'),
    D('Send system-down issues to tech within 15 min'),
    D('Update clients on open issues'),
    D('Close only when the client confirms'),
    W('Report tickets opened, solved and reopened', 5),
    W('List repeat questions for the FAQ and manuals', 5),
    M('Support report: top 5 issue types and causes'),
    M('Check that canned replies and manuals are current'),
  ],
  [POS.TECH]: [
    D('9:00 health check (system, errors, services, jobs, database, backups, logs, client reports) and post status', '09:00'),
    D('17:00 health check and post status', '17:00'),
    D("Confirm last night's backup"),
    D('Review error logs and alerts'),
    D('Respond to any P1 within 15 min'),
    W('Weekly tech report at the Monday review'),
    W('Thursday release with notes for the team', 4),
    W('Agree the after-hours rota with Mekdim'),
    W('Review open incidents and bugs', 5),
    M('Backup restore test'),
    M('Review monitoring and alerts (all live by 15 December)'),
    M('Access review (remove leavers)'),
    M('Roadmap review with the CEO'),
  ],
  [POS.DEV]: [
    D('10:00 triage of new bugs from support', '10:00'),
    D('Fix bugs by priority'),
    D('Work on roadmap features'),
    D('Test before merging'),
    D('Check the demo account works'),
    W('Write change notes for the release', 3),
    W('Test the weekly release', 4),
    W('Monday review'),
    M('Update customer manuals for changed features with Natnael'),
    M('Review reopened bugs and their causes'),
  ],
};

// KPIs. Period: DAILY / WEEKLY / MONTHLY. Targets are the document's numbers (ranges use the upper end,
// bracketed proposals are used as written). Lower-is-better and zero-target items are not KPIs here.
const K = (period, name, target, unit, type = 'COUNT', agg) => ({
  period,
  name,
  target,
  unit,
  type,
  agg: agg || (type === 'COUNT' ? 'SUM' : 'LATEST'),
});
const PCT = (period, name, target) => K(period, name, target, '%', 'PERCENTAGE');

const KPIS = {
  [POS.CEO]: [
    PCT('DAILY', 'Blocked tasks cleared within 24 h', 100),
    K('WEEKLY', 'Partner meetings', 1, 'meetings'),
    K('WEEKLY', 'Paid restaurants (team)', 3, 'restaurants'),
    PCT('WEEKLY', 'Team scorecard on track', 80),
    K('MONTHLY', 'New paid restaurants', 8, 'restaurants'),
    K('MONTHLY', 'Leads from partners', 5, 'leads'),
  ],
  [POS.OPS]: [
    PCT('DAILY', 'Checklist submission rate', 100),
    PCT('WEEKLY', 'Team checklist score', 85),
    PCT('WEEKLY', 'Weekly reports on time', 100),
    K('MONTHLY', 'Paid restaurants on plan', 8, 'restaurants'),
    PCT('MONTHLY', 'People on track', 80),
  ],
  [POS.GROWTH]: [
    K('DAILY', 'Team demos', 2, 'demos'),
    K('DAILY', 'Qualified leads from marketing', 3, 'leads'),
    K('WEEKLY', 'Paid restaurants (team)', 3, 'restaurants'),
    K('WEEKLY', 'Team demos', 10, 'demos'),
    PCT('WEEKLY', 'Content posted on plan', 100),
    K('MONTHLY', 'Paid restaurants', 8, 'restaurants'),
    PCT('MONTHLY', 'Demo to paid', 25),
  ],
  [POS.HUNTER]: [
    K('DAILY', 'Calls and visits', 10, 'calls'),
    K('DAILY', 'Real conversations', 3, 'conversations'),
    K('DAILY', 'Demos booked', 2, 'demos'),
    K('WEEKLY', 'Calls and visits', 50, 'calls'),
    K('WEEKLY', 'Real conversations', 16, 'conversations'),
    K('WEEKLY', 'Demos booked', 6, 'demos'),
    PCT('WEEKLY', 'Demo show-up rate', 75),
    K('MONTHLY', 'Demos booked', 24, 'demos'),
    K('MONTHLY', 'New prospects added', 200, 'prospects'),
    K('MONTHLY', 'Leads from walk-ins', 60, 'leads'),
  ],
  [POS.CLOSER]: [
    K('DAILY', 'Demos done', 1, 'demos'),
    K('DAILY', 'Follow-ups made', 5, 'follow-ups'),
    K('WEEKLY', 'Demos done', 5, 'demos'),
    K('WEEKLY', 'Restaurants paid', 2, 'restaurants'),
    PCT('WEEKLY', 'Next step set after every demo', 100),
    PCT('MONTHLY', 'Demo to paid', 25),
    K('MONTHLY', 'Restaurants paid', 6, 'restaurants'),
  ],
  [POS.CONTENT]: [
    PCT('DAILY', 'Planned content items finished on time', 100),
    K('WEEKLY', 'Videos finished', 3, 'videos'),
    PCT('WEEKLY', 'Viral checklist passed (4 of 6)', 100),
    K('MONTHLY', 'Videos', 12, 'videos'),
    PCT('MONTHLY', 'Average watched to the end', 50),
  ],
  [POS.COMMUNITY]: [
    PCT('DAILY', 'Inquiries passed same day', 100),
    K('WEEKLY', 'Leads passed to sales', 10, 'leads'),
    PCT('WEEKLY', 'Comments answered', 100),
    K('MONTHLY', 'Leads passed to sales', 40, 'leads'),
    K('MONTHLY', 'Inquiries that became demos', 10, 'demos'),
  ],
  [POS.PUBLISH]: [
    K('DAILY', 'Posts published on schedule', 1, 'posts'),
    K('WEEKLY', 'Posts', 5, 'posts'),
    K('WEEKLY', 'Price list published', 1, 'lists'),
    K('WEEKLY', 'New Telegram members', 25, 'members'),
    K('MONTHLY', 'Posts', 20, 'posts'),
    K('MONTHLY', 'Telegram members', 300, 'members', 'COUNT', 'LATEST'),
  ],
  [POS.CS]: [
    PCT('DAILY', 'Issues solved within 24 h', 90),
    PCT('WEEKLY', 'Clients marked Green', 80),
    K('WEEKLY', 'Partner meeting supported', 1, 'meetings'),
    PCT('WEEKLY', 'Scheduled touches done', 100),
    K('MONTHLY', 'Referral leads', 4, 'leads'),
    K('MONTHLY', 'Video testimonials', 2, 'videos'),
    PCT('MONTHLY', 'Payments collected on time', 100),
  ],
  [POS.IMPL]: [
    PCT('DAILY', 'Onboardings started within 24 h of payment', 100),
    K('WEEKLY', 'Restaurants gone live', 3, 'restaurants'),
    K('MONTHLY', 'Restaurants onboarded', 8, 'restaurants'),
    K('MONTHLY', 'Owner rating at go-live', 4, 'of 5', 'COUNT', 'AVERAGE'),
  ],
  [POS.SUPPORT]: [
    PCT('DAILY', 'P1 escalated within 15 min', 100),
    PCT('WEEKLY', 'Issues solved within 24 h', 90),
    K('MONTHLY', 'Customer rating after fix', 4, 'of 5', 'COUNT', 'AVERAGE'),
  ],
  [POS.TECH]: [
    K('DAILY', 'Health checks done', 2, 'checks'),
    K('DAILY', 'Backup confirmed', 1, 'yes/no', 'BOOLEAN'),
    PCT('WEEKLY', 'Uptime', 99.5),
    K('WEEKLY', 'Backups confirmed', 7, 'backups'),
    PCT('WEEKLY', 'P1 fixed within 4 h', 100),
    K('MONTHLY', 'Restore test passed', 1, 'yes/no', 'BOOLEAN'),
    PCT('MONTHLY', 'Incident reports within 24 h', 100),
  ],
  [POS.DEV]: [
    PCT('DAILY', 'P2 bugs fixed within 3 days', 100),
    K('WEEKLY', 'Releases on schedule', 1, 'releases'),
  ],
};

// ---------- helpers ----------

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261204);
const between = (lo, hi) => lo + (hi - lo) * rnd();

const day = (ymd) => new Date(`${ymd}T00:00:00Z`);
const ymd = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const isoWeekday = (d) => ((d.getUTCDay() + 6) % 7) + 1; // 1 = Mon .. 7 = Sun
const mondayOf = (d) => addDays(d, -(isoWeekday(d) - 1));
const at = (d, hh, mm) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm));

function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function main() {
  // 1. Departments, admin reviewer and the project
  const admin = await prisma.employee.findUnique({ where: { email: 'admin@company.local' } });
  for (const name of ['Leadership', 'Growth', 'Customer Success', 'Tech']) {
    await prisma.department.upsert({ where: { name }, update: {}, create: { name } });
  }
  const depts = Object.fromEntries((await prisma.department.findMany()).map((d) => [d.name, d.id]));
  const project = await prisma.project.findUnique({ where: { id: PROJECT_ID } });
  if (!project) throw new Error('Restorch project not found');

  // 2. Clear the placeholder items created earlier for the old "Social Media Head" position
  const removedItems = await prisma.checklistItem.deleteMany({ where: { projectId: PROJECT_ID, position: 'Social Media Head' } });
  const removedKpis = await prisma.kpiDefinition.deleteMany({ where: { projectId: PROJECT_ID, position: 'Social Media Head' } });
  console.log(`Removed old "Social Media Head" placeholders: ${removedItems.count} checklist items, ${removedKpis.count} KPIs`);

  // 3. People
  const byKey = {};
  for (const p of PEOPLE) {
    let emp;
    if (p.existingEmail) emp = await prisma.employee.findUnique({ where: { email: p.existingEmail } });
    else if (p.existingId) emp = await prisma.employee.findUnique({ where: { id: p.existingId } });
    const data = {
      fullName: p.fullName,
      jobTitle: p.position,
      departmentId: depts[TEAM[p.position]],
      role: p.role || 'EMPLOYEE',
    };
    if (emp) {
      emp = await prisma.employee.update({ where: { id: emp.id }, data });
    } else {
      emp = await prisma.employee.create({
        data: {
          ...data,
          email: p.email,
          employeeCode: `RST-${String(Object.keys(byKey).length + 1).padStart(3, '0')}`,
          passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10),
        },
      });
    }
    byKey[p.key] = emp;
    console.log(`Person: ${p.fullName} <${emp.email}> → ${p.position}`);
  }
  // Manager links (second pass, once everyone exists)
  for (const p of PEOPLE) {
    const managerId = p.manager ? byKey[p.manager].id : null;
    await prisma.employee.update({ where: { id: byKey[p.key].id }, data: { managerId } });
  }

  // 4. Project assignments (one active position per person on Restorch)
  const assignmentOf = {};
  for (const p of PEOPLE) {
    const emp = byKey[p.key];
    await prisma.projectAssignment.updateMany({
      where: { employeeId: emp.id, projectId: PROJECT_ID, position: { not: p.position } },
      data: { active: false },
    });
    const a = await prisma.projectAssignment.upsert({
      where: { employeeId_projectId_position: { employeeId: emp.id, projectId: PROJECT_ID, position: p.position } },
      update: { active: true },
      create: { employeeId: emp.id, projectId: PROJECT_ID, position: p.position, startDate: ASSIGNED_FROM, active: true },
    });
    assignmentOf[p.key] = a;
  }

  // 5. Checklist items for each position
  let itemsCreated = 0;
  for (const position of Object.keys(CHECKLISTS)) {
    for (const spec of [...CHECKLISTS[position], ...COMMON_DAILY]) {
      const recurrence = spec.f === 'D' ? 'EVERY_WORKDAY' : spec.f === 'W' ? 'WEEKLY' : 'MONTHLY';
      const weekdays = spec.f === 'D' ? null : String(spec.day ?? 1);
      const exists = await prisma.checklistItem.findFirst({ where: { projectId: PROJECT_ID, position, title: spec.title } });
      if (exists) continue;
      await prisma.checklistItem.create({
        data: {
          projectId: PROJECT_ID,
          position,
          title: spec.title,
          priority: 'MEDIUM',
          recurrence,
          weekdays,
          dueTime: spec.time ?? null,
          requiresEvidence: false,
        },
      });
      itemsCreated++;
    }
  }
  console.log(`Checklist items created: ${itemsCreated}`);

  // 6. KPI definitions for each position
  let kpisCreated = 0;
  for (const position of Object.keys(KPIS)) {
    for (const k of KPIS[position]) {
      const exists = await prisma.kpiDefinition.findFirst({ where: { projectId: PROJECT_ID, position, name: k.name, period: k.period } });
      if (exists) continue;
      await prisma.kpiDefinition.create({
        data: {
          projectId: PROJECT_ID,
          position,
          name: k.name,
          target: k.target,
          unit: k.unit,
          period: k.period,
          measurementType: k.type,
          aggregation: k.agg,
          weight: 1,
          requiresEvidence: false,
          requiresApproval: true,
          createdById: admin ? admin.id : byKey.bereket.id,
          startDate: ASSIGNED_FROM,
        },
      });
      kpisCreated++;
    }
  }
  console.log(`KPI definitions created: ${kpisCreated}`);

  // 7. History (once only)
  const personIds = PEOPLE.map((p) => byKey[p.key].id);
  const existingHistory =
    (await prisma.kpiSubmission.count({ where: { employeeId: { in: personIds } } })) +
    (await prisma.checklistCompletion.count({ where: { employeeId: { in: personIds } } }));
  if (existingHistory > 0) {
    console.log('History already present for these people, skipping history generation.');
    return;
  }

  const reviewerFor = (key) => {
    const p = PEOPLE.find((x) => x.key === key);
    return p.manager ? byKey[p.manager].id : admin ? admin.id : byKey.bereket.id;
  };

  const completions = [];
  const submissions = [];
  const from = day(HISTORY_FROM);
  const to = day(HISTORY_TO);

  for (const p of PEOPLE) {
    const emp = byKey[p.key];
    const assignment = assignmentOf[p.key];
    const items = await prisma.checklistItem.findMany({ where: { projectId: PROJECT_ID, position: p.position } });
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const wd = isoWeekday(d);
      const dom = d.getUTCDate();
      for (const item of items) {
        const hit =
          item.recurrence === 'EVERY_WORKDAY' ? wd <= 5 : item.recurrence === 'WEEKLY' ? Number(item.weekdays) === wd : Number(item.weekdays) === dom;
        if (!hit) continue;
        const missed = rnd() < 0.08;
        completions.push({
          checklistItemId: item.id,
          employeeId: emp.id,
          assignmentId: assignment.id,
          date: d,
          status: missed ? 'MISSED' : 'COMPLETED',
          missedReason: missed ? ['Client visit ran over', 'Waiting for owner approval', 'System was down that morning', 'Covered by a colleague'][Math.floor(rnd() * 4)] : null,
          completedAt: missed ? null : at(d, 16, 30),
        });
      }
    }

    const kpis = await prisma.kpiDefinition.findMany({ where: { projectId: PROJECT_ID, position: p.position } });
    const reviewer = reviewerFor(p.key);
    const entryStatus = (date) => (date >= day(PENDING_FROM) ? (rnd() < 0.5 ? 'SUBMITTED' : 'APPROVED') : 'APPROVED');
    const valueFor = (k, factorLo, factorHi) => {
      if (k.measurementType === 'BOOLEAN') return rnd() < 0.85 ? 1 : 0;
      if (k.measurementType === 'PERCENTAGE') return Math.round(between(60, 100));
      return Math.max(0, Math.round(k.target * between(factorLo, factorHi)));
    };

    for (const k of kpis) {
      const push = (periodStart, periodEnd, value, when, note) => {
        const status = entryStatus(periodStart);
        submissions.push({
          kpiId: k.id,
          employeeId: emp.id,
          periodStart,
          periodEnd,
          value,
          approvedValue: status === 'APPROVED' ? value : null,
          notes: note,
          status,
          reviewedById: status === 'APPROVED' ? reviewer : null,
          reviewedAt: status === 'APPROVED' ? when : null,
          submittedAt: when,
        });
      };

      if (k.period === 'DAILY') {
        for (let d = from; d <= to; d = addDays(d, 1)) {
          if (isoWeekday(d) > 5) continue;
          if (k.measurementType === 'COUNT' && rnd() < 0.35) {
            // Two entries in one day (morning and afternoon) to show how split reporting adds up.
            const total = valueFor(k, 0.55, 1.15);
            const first = Math.round(total * 0.45);
            push(d, d, first, at(d, 9, 30), 'Morning update');
            push(d, d, total - first, at(d, 15, 30), 'Afternoon update');
          } else {
            push(d, d, valueFor(k, 0.55, 1.15), at(d, 16, 30), null);
          }
        }
      } else if (k.period === 'WEEKLY') {
        for (let w = mondayOf(from); w <= to; w = addDays(w, 7)) {
          const end = addDays(w, 6);
          push(w, end, valueFor(k, 0.6, 1.2), at(end, 17, 0), null);
        }
      } else {
        // MONTHLY: September, October, November and the current (partial) December
        for (const [y, m] of [[2026, 8], [2026, 9], [2026, 10], [2026, 11]]) {
          const start = new Date(Date.UTC(y, m, 1));
          const end = new Date(Date.UTC(y, m + 1, 0));
          push(start, end, valueFor(k, 0.6, 1.2), at(end, 17, 0), null);
        }
      }
    }
  }

  let c = 0;
  for (const batch of chunks(completions, 1000)) {
    const r = await prisma.checklistCompletion.createMany({ data: batch, skipDuplicates: true });
    c += r.count;
  }
  let s = 0;
  for (const batch of chunks(submissions, 1000)) {
    await prisma.kpiSubmission.createMany({ data: batch });
    s += batch.length;
  }
  console.log(`History created: ${c} checklist completions, ${s} KPI entries (${HISTORY_FROM} to ${HISTORY_TO})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
