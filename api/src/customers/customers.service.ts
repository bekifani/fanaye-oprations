import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { addMonths, dateOnly, dayKey, daysBetween, parseOptionalDate, todayKey } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';

const CUSTOMER_FIELDS = ['name', 'businessName', 'contactPerson', 'phone', 'email', 'location', 'source', 'status', 'notes'];
const MONTHS_PER_CYCLE: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, ANNUAL: 12 };
/** Monthly-equivalent value used for recurring revenue. */
export const MONTHLY_FACTOR: Record<string, number> = { MONTHLY: 1, QUARTERLY: 1 / 3, ANNUAL: 1 / 12 };

@Injectable()
export class CustomersService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private activity: ActivityService,
    private settings: SettingsService,
  ) {}

  async list(user: AuthUser, q: { projectId?: string; status?: string; search?: string }) {
    const where: any = {};
    if (q.projectId) {
      await this.access.assertView(user, q.projectId);
      where.projectId = q.projectId;
    } else {
      Object.assign(where, await this.access.projectFilter(user));
    }
    if (q.status) where.status = q.status;
    if (q.search) {
      where.OR = [
        { name: { contains: q.search, mode: 'insensitive' } },
        { businessName: { contains: q.search, mode: 'insensitive' } },
        { contactPerson: { contains: q.search, mode: 'insensitive' } },
        { email: { contains: q.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.customer.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        project: { select: { id: true, name: true, color: true } },
        salesRep: { select: { id: true, fullName: true } },
        supportRep: { select: { id: true, fullName: true } },
        implementer: { select: { id: true, fullName: true } },
        subscriptions: { select: { id: true, status: true, renewalDate: true, paymentStatus: true, amountCents: true, billingFrequency: true } },
      },
    });
  }

  private customerData(dto: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const k of CUSTOMER_FIELDS) if (dto[k] !== undefined) out[k] = dto[k] === '' ? null : dto[k];
    for (const k of ['salesRepId', 'supportRepId', 'implementerId']) {
      if (dto[k] !== undefined) out[k] = dto[k] || null;
    }
    if (dto.registeredAt !== undefined) out.registeredAt = parseOptionalDate(dto.registeredAt) ?? new Date();
    return out;
  }

  async create(user: AuthUser, dto: Record<string, any>) {
    await this.access.assertView(user, dto.projectId);
    const customer = await this.prisma.customer.create({
      data: { ...this.customerData(dto), projectId: dto.projectId, name: dto.name } as any,
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: dto.projectId,
      type: 'CUSTOMER_CREATED',
      summary: `Added customer ${customer.name}`,
      entityType: 'Customer',
      entityId: customer.id,
      after: { name: customer.name, status: customer.status },
    });
    return customer;
  }

  async get(user: AuthUser, id: string) {
    const c = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, name: true, color: true } },
        salesRep: { select: { id: true, fullName: true } },
        supportRep: { select: { id: true, fullName: true } },
        implementer: { select: { id: true, fullName: true } },
        interactions: { orderBy: { occurredAt: 'desc' }, include: { author: { select: { id: true, fullName: true } } } },
        subscriptions: { orderBy: { startDate: 'desc' }, include: { accountManager: { select: { id: true, fullName: true } } } },
      },
    });
    if (!c) throw new NotFoundException('Customer not found');
    await this.access.assertView(user, c.projectId);
    return c;
  }

  async update(user: AuthUser, id: string, dto: Record<string, any>) {
    const before = await this.prisma.customer.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Customer not found');
    await this.access.assertView(user, before.projectId);
    const after = await this.prisma.customer.update({ where: { id }, data: this.customerData(dto) });
    await this.activity.log({
      actorId: user.sub,
      projectId: before.projectId,
      type: 'CUSTOMER_UPDATED',
      summary: `Updated customer ${after.name}`,
      entityType: 'Customer',
      entityId: id,
      before: { status: before.status, salesRepId: before.salesRepId, supportRepId: before.supportRepId, implementerId: before.implementerId },
      after: { status: after.status, salesRepId: after.salesRepId, supportRepId: after.supportRepId, implementerId: after.implementerId },
    });
    return after;
  }

  /** Interaction history entry. Set followUpAt to schedule a call, visit, or training. */
  async addInteraction(
    user: AuthUser,
    customerId: string,
    dto: { type: string; summary: string; occurredAt?: string; followUpAt?: string },
  ) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');
    await this.access.assertView(user, customer.projectId);
    const row = await this.prisma.customerInteraction.create({
      data: {
        customerId,
        authorId: user.sub,
        type: dto.type.trim().toUpperCase(),
        summary: dto.summary.trim(),
        occurredAt: parseOptionalDate(dto.occurredAt) ?? new Date(),
        followUpAt: parseOptionalDate(dto.followUpAt),
      },
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: customer.projectId,
      type: 'CUSTOMER_INTERACTION',
      summary: `${row.type} with ${customer.name}: ${row.summary.slice(0, 120)}`,
      entityType: 'Customer',
      entityId: customerId,
    });
    if (row.followUpAt) {
      const owner = customer.salesRepId ?? customer.supportRepId ?? user.sub;
      await this.activity.notify([owner], {
        title: 'Customer follow-up scheduled',
        body: `${customer.name} — ${row.type.toLowerCase()} on ${dayKey(row.followUpAt)}`,
        link: `/customers/${customerId}`,
        type: 'CUSTOMER_FOLLOW_UP',
      });
    }
    return row;
  }

  /** Upcoming scheduled follow-ups (calls, visits, training) for the follow-up calendar. */
  async followUps(user: AuthUser, projectId?: string) {
    const scope = projectId ? (await this.access.assertView(user, projectId), { projectId }) : await this.access.projectFilter(user);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return this.prisma.customerInteraction.findMany({
      where: { followUpAt: { gte: since }, customer: scope },
      orderBy: { followUpAt: 'asc' },
      take: 300,
      include: { customer: { select: { id: true, name: true, projectId: true } }, author: { select: { id: true, fullName: true } } },
    });
  }

  // ---------- Subscriptions ----------

  async listSubscriptions(user: AuthUser, q: { projectId?: string; status?: string; paymentStatus?: string; customerId?: string }) {
    const where: any = {};
    if (q.projectId) {
      await this.access.assertView(user, q.projectId);
      where.projectId = q.projectId;
    } else {
      Object.assign(where, await this.access.projectFilter(user));
    }
    if (q.status) where.status = q.status;
    if (q.paymentStatus) where.paymentStatus = q.paymentStatus;
    if (q.customerId) where.customerId = q.customerId;
    return this.prisma.subscription.findMany({
      where,
      orderBy: { renewalDate: 'asc' },
      include: {
        customer: { select: { id: true, name: true, businessName: true } },
        project: { select: { id: true, name: true } },
        accountManager: { select: { id: true, fullName: true } },
      },
    });
  }

  async createSubscription(user: AuthUser, dto: Record<string, any>) {
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw new NotFoundException('Customer not found');
    if (dto.projectId && dto.projectId !== customer.projectId) {
      throw new BadRequestException('The customer belongs to a different project');
    }
    await this.access.assertView(user, customer.projectId);
    const start = dateOnly(String(dto.startDate).slice(0, 10));
    const startKey = dayKey(start);
    const freq: string = dto.billingFrequency || 'MONTHLY';
    const renewal =
      dto.renewalDate
        ? dayKey(new Date(String(dto.renewalDate).slice(0, 10)))
        : MONTHS_PER_CYCLE[freq]
          ? addMonths(startKey, MONTHS_PER_CYCLE[freq])
          : dto.endDate
            ? String(dto.endDate).slice(0, 10)
            : null;
    const sub = await this.prisma.subscription.create({
      data: {
        customerId: customer.id,
        projectId: customer.projectId,
        plan: dto.plan.trim(),
        billingFrequency: freq as any,
        amountCents: Math.round(Number(dto.amountCents)),
        currency: dto.currency || 'USD',
        startDate: start,
        endDate: dto.endDate ? dateOnly(String(dto.endDate).slice(0, 10)) : null,
        renewalDate: renewal ? dateOnly(renewal) : null,
        status: (dto.status || 'ACTIVE') as any,
        paymentStatus: (dto.paymentStatus || 'UNPAID') as any,
        accountManagerId: dto.accountManagerId || customer.salesRepId || null,
      },
    });
    await this.activity.log({
      actorId: user.sub,
      projectId: customer.projectId,
      type: 'SUBSCRIPTION_CREATED',
      summary: `Added ${sub.plan} subscription for ${customer.name}`,
      entityType: 'Subscription',
      entityId: sub.id,
      after: { plan: sub.plan, amountCents: sub.amountCents, billingFrequency: sub.billingFrequency },
    });
    if (sub.accountManagerId) {
      await this.activity.notify([sub.accountManagerId], {
        title: 'Subscription assigned to you',
        body: `${customer.name} — ${sub.plan}`,
        link: `/customers/${customer.id}`,
        type: 'SUBSCRIPTION',
      });
    }
    return sub;
  }

  async updateSubscription(user: AuthUser, id: string, dto: Record<string, any>) {
    const before = await this.prisma.subscription.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Subscription not found');
    await this.access.assertView(user, before.projectId);
    const data: Record<string, any> = {};
    for (const k of ['plan', 'billingFrequency', 'status', 'paymentStatus', 'currency']) {
      if (dto[k] !== undefined) data[k] = dto[k];
    }
    if (dto.amountCents !== undefined) data.amountCents = Math.round(Number(dto.amountCents));
    if (dto.renewalDate !== undefined) data.renewalDate = dto.renewalDate ? dateOnly(String(dto.renewalDate).slice(0, 10)) : null;
    if (dto.endDate !== undefined) data.endDate = dto.endDate ? dateOnly(String(dto.endDate).slice(0, 10)) : null;
    if (dto.accountManagerId !== undefined) data.accountManagerId = dto.accountManagerId || null;
    const after = await this.prisma.subscription.update({ where: { id }, data });
    await this.activity.log({
      actorId: user.sub,
      projectId: before.projectId,
      type: 'SUBSCRIPTION_UPDATED',
      summary: `Updated subscription ${after.plan}`,
      entityType: 'Subscription',
      entityId: id,
      before: { status: before.status, paymentStatus: before.paymentStatus, renewalDate: before.renewalDate, amountCents: before.amountCents },
      after: { status: after.status, paymentStatus: after.paymentStatus, renewalDate: after.renewalDate, amountCents: after.amountCents },
    });
    return after;
  }

  /**
   * Renewal reminders. Each subscription is placed in a bucket based on days until renewal and
   * the configured reminder thresholds (default 30, 14, 7, 3, 0). Past-due renewals are overdue.
   */
  async reminders(user: AuthUser, projectId?: string) {
    const scope = projectId ? (await this.access.assertView(user, projectId), { projectId }) : await this.access.projectFilter(user);
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const thresholds = [...s.renewalReminderDays].sort((a, b) => a - b);
    const maxDays = thresholds[thresholds.length - 1] ?? 30;

    const subs = await this.prisma.subscription.findMany({
      where: { ...scope, status: { in: ['ACTIVE', 'PENDING', 'EXPIRED'] } },
      include: {
        customer: { select: { id: true, name: true, businessName: true, salesRepId: true } },
        project: { select: { id: true, name: true } },
        accountManager: { select: { id: true, fullName: true } },
      },
    });

    const items: any[] = [];
    for (const sub of subs) {
      const renewal = sub.renewalDate ?? sub.endDate;
      if (!renewal) continue;
      const daysLeft = daysBetween(today, dayKey(renewal));
      let bucket: string | null = null;
      if (daysLeft < 0) bucket = 'OVERDUE';
      else if (daysLeft === 0) bucket = 'DUE_TODAY';
      else if (daysLeft <= maxDays) {
        const t = thresholds.find((x) => x >= daysLeft);
        bucket = t !== undefined ? `IN_${t}_DAYS` : null;
      }
      if (!bucket) continue;
      items.push({ ...sub, daysLeft, bucket, unpaid: sub.paymentStatus !== 'PAID' });
    }
    items.sort((a, b) => a.daysLeft - b.daysLeft);

    return {
      today,
      thresholds,
      summary: {
        upcoming: items.filter((i) => i.bucket.startsWith('IN_')).length,
        dueToday: items.filter((i) => i.bucket === 'DUE_TODAY').length,
        overdue: items.filter((i) => i.bucket === 'OVERDUE').length,
        unpaid: items.filter((i) => i.unpaid).length,
        activeSubscriptions: subs.filter((s) => s.status === 'ACTIVE').length,
        monthlyRecurringRevenueCents: Math.round(
          subs
            .filter((s) => s.status === 'ACTIVE')
            .reduce((sum, s) => sum + s.amountCents * (MONTHLY_FACTOR[s.billingFrequency] ?? 0), 0),
        ),
      },
      items,
    };
  }

  /** Creates in-app reminders for subscriptions in a reminder bucket. Skips ones already reminded today. */
  async notifyRenewals(user: AuthUser, projectId: string) {
    await this.access.assertManage(user, projectId);
    const data = await this.reminders(user, projectId);
    const startOfToday = new Date(data.today + 'T00:00:00Z');
    let created = 0;
    for (const item of data.items) {
      const recipient = item.accountManagerId ?? item.customer.salesRepId;
      if (!recipient) continue;
      const link = `/customers/${item.customer.id}`;
      const already = await this.prisma.notification.findFirst({
        where: { recipientId: recipient, type: 'SUBSCRIPTION_REMINDER', link, createdAt: { gte: startOfToday } },
      });
      if (already) continue;
      const label = item.bucket === 'OVERDUE' ? 'overdue' : item.bucket === 'DUE_TODAY' ? 'due today' : `due in ${item.daysLeft} day(s)`;
      await this.activity.notify([recipient], {
        title: 'Subscription renewal',
        body: `${item.customer.name} — ${item.plan} ${label}${item.unpaid ? ' (payment not received)' : ''}`,
        link,
        type: 'SUBSCRIPTION_REMINDER',
      });
      created++;
    }
    return { notificationsCreated: created };
  }
}
