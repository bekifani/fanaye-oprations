import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { dateOnly, todayKey } from '../common/time';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CostDto, PaymentDto, PayrollDto } from './finance.dto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const toCents = (amount: number) => Math.round(amount * 100);
const units = (cents: number) => Math.round(cents) / 100;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Month key ("YYYY-MM") shifted by n months. */
function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  return ymd(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
}

@Injectable()
export class FinanceService {
  constructor(
    private prisma: PrismaService,
    private settings: SettingsService,
    private perms: PermissionsService,
  ) {}

  private async today(): Promise<string> {
    const s = await this.settings.get();
    return todayKey(s.timezoneOffsetMinutes);
  }

  private checkRange(from: string, to: string) {
    if (!DATE.test(from) || !DATE.test(to)) throw new BadRequestException('Dates must be YYYY-MM-DD');
    if (from > to) throw new BadRequestException('"From" must be before "To"');
  }

  /**
   * Revenue, payroll, other costs and profit for a date range, plus a per-month trend.
   * Amounts are in whole units. All amounts are summed as recorded; one currency (ETB) is assumed.
   */
  async summary(user: AuthUser | null, from?: string, to?: string) {
    if (user) await this.perms.assert(user, 'finance.view');
    const today = await this.today();
    const end = to ?? today;
    const start = from ?? `${end.slice(0, 7)}-01`;
    this.checkRange(start, end);

    const fromMonth = start.slice(0, 7);
    const toMonth = end.slice(0, 7);
    const [payments, payroll, costs] = await Promise.all([
      this.prisma.paymentRecord.findMany({
        where: { paidOn: { gte: dateOnly(start), lte: dateOnly(end) } },
        select: { kind: true, amountCents: true, paidOn: true },
      }),
      this.prisma.payrollEntry.findMany({
        where: { month: { gte: dateOnly(`${fromMonth}-01`), lte: dateOnly(`${toMonth}-01`) } },
        select: { netCents: true, month: true },
      }),
      this.prisma.costEntry.findMany({
        where: { incurredOn: { gte: dateOnly(start), lte: dateOnly(end) } },
        select: { amountCents: true, incurredOn: true },
      }),
    ]);

    const sum = (rows: { amountCents?: number; netCents?: number }[]) =>
      rows.reduce((total, r) => total + (r.amountCents ?? r.netCents ?? 0), 0);
    const byKind = (kind: string) => sum(payments.filter((p) => p.kind === kind));

    const revenueCents = sum(payments);
    const payrollCents = sum(payroll);
    const costCents = sum(costs);
    const profitCents = revenueCents - payrollCents - costCents;

    // Trend: one row per month in the range, capped to the last 12 months.
    const months: string[] = [];
    for (let m = fromMonth; m <= toMonth && months.length < 12; m = shiftMonth(m, 1)) months.push(m);
    const trimmed = months.slice(-12);
    const trend = trimmed.map((month) => {
      const rev = sum(payments.filter((p) => ymd(p.paidOn).startsWith(month)));
      const pay = sum(payroll.filter((p) => ymd(p.month).startsWith(month)));
      const cost = sum(costs.filter((c) => ymd(c.incurredOn).startsWith(month)));
      return { month, revenue: units(rev), payroll: units(pay), costs: units(cost), profit: units(rev - pay - cost) };
    });

    return {
      from: start,
      to: end,
      currency: 'ETB',
      revenue: {
        total: units(revenueCents),
        subscription: units(byKind('SUBSCRIPTION')),
        sale: units(byKind('SALE')),
        otherIncome: units(byKind('OTHER_INCOME')),
      },
      payroll: units(payrollCents),
      costs: units(costCents),
      profit: units(profitCents),
      margin: revenueCents > 0 ? Math.round((profitCents / revenueCents) * 1000) / 10 : null,
      trend,
    };
  }

  /** Compact figures for the overview dashboard: this month and the last six months. */
  async profitability() {
    const today = await this.today();
    const month = today.slice(0, 7);
    // Callers (the dashboard) check dashboard.financials before calling this.
    const [current, trend] = await Promise.all([
      this.summary(null, `${month}-01`, today),
      this.summary(null, `${shiftMonth(month, -5)}-01`, today),
    ]);
    return { today, month: current, trend: trend.trend };
  }

  // ---------- Payroll ----------

  async listPayroll(user: AuthUser, month?: string) {
    await this.perms.assert(user, 'finance.view');
    const m = month ?? (await this.today()).slice(0, 7);
    if (!MONTH.test(m)) throw new BadRequestException('Month must be YYYY-MM');
    const found = await this.prisma.payrollEntry.findMany({ where: { month: dateOnly(`${m}-01`) } });
    const people = await this.prisma.employee.findMany({
      where: { id: { in: found.map((r) => r.employeeId) } },
      select: { id: true, fullName: true, jobTitle: true },
    });
    const byId = new Map(people.map((p) => [p.id, p]));
    const rows = found
      .map((r) => ({ ...r, employee: byId.get(r.employeeId) ?? null }))
      .sort((a, b) => (a.employee?.fullName ?? '').localeCompare(b.employee?.fullName ?? ''));
    const totals = rows.reduce(
      (t, r) => ({ base: t.base + r.baseCents, allowances: t.allowances + r.allowancesCents, deductions: t.deductions + r.deductionsCents, net: t.net + r.netCents }),
      { base: 0, allowances: 0, deductions: 0, net: 0 },
    );
    return {
      month: m,
      entries: rows.map((r) => ({
        id: r.id,
        employee: r.employee,
        base: units(r.baseCents),
        allowances: units(r.allowancesCents),
        deductions: units(r.deductionsCents),
        net: units(r.netCents),
        paidOn: r.paidOn ? ymd(r.paidOn) : null,
        note: r.note,
      })),
      totals: { base: units(totals.base), allowances: units(totals.allowances), deductions: units(totals.deductions), net: units(totals.net) },
    };
  }

  private payrollAmounts(dto: PayrollDto) {
    const base = toCents(dto.baseAmount);
    const allowances = toCents(dto.allowances ?? 0);
    const deductions = toCents(dto.deductions ?? 0);
    const net = base + allowances - deductions;
    if (net < 0) throw new BadRequestException('Deductions cannot be larger than base plus allowances');
    return { baseCents: base, allowancesCents: allowances, deductionsCents: deductions, netCents: net };
  }

  async createPayroll(user: AuthUser, dto: PayrollDto) {
    await this.perms.assert(user, 'finance.payroll');
    const employee = await this.prisma.employee.findUnique({ where: { id: dto.employeeId }, select: { id: true } });
    if (!employee) throw new NotFoundException('Employee not found');
    const month = dateOnly(`${dto.month}-01`);
    const exists = await this.prisma.payrollEntry.findUnique({
      where: { employeeId_month: { employeeId: dto.employeeId, month } },
      select: { id: true },
    });
    if (exists) throw new ConflictException('Payroll for this employee and month is already recorded. Edit that entry instead.');
    await this.prisma.payrollEntry.create({
      data: {
        employeeId: dto.employeeId,
        month,
        ...this.payrollAmounts(dto),
        paidOn: dto.paidOn ? dateOnly(dto.paidOn) : null,
        note: dto.note?.trim() || null,
        recordedById: user.sub,
      },
    });
    return { ok: true };
  }

  async updatePayroll(user: AuthUser, id: string, dto: PayrollDto) {
    await this.perms.assert(user, 'finance.payroll');
    const existing = await this.prisma.payrollEntry.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Payroll entry not found');
    await this.prisma.payrollEntry.update({
      where: { id },
      data: {
        ...this.payrollAmounts(dto),
        paidOn: dto.paidOn ? dateOnly(dto.paidOn) : null,
        note: dto.note?.trim() || null,
      },
    });
    return { ok: true };
  }

  async deletePayroll(user: AuthUser, id: string) {
    await this.perms.assert(user, 'finance.payroll');
    await this.prisma.payrollEntry.deleteMany({ where: { id } });
    return { ok: true };
  }

  // ---------- Payments (subscriptions, sales, other income) ----------

  async listPayments(user: AuthUser, q: { from?: string; to?: string; kind?: string; projectId?: string }) {
    await this.perms.assert(user, 'finance.view');
    const where: any = {};
    if (q.from || q.to) where.paidOn = { ...(q.from ? { gte: dateOnly(q.from) } : {}), ...(q.to ? { lte: dateOnly(q.to) } : {}) };
    if (q.kind) where.kind = q.kind;
    if (q.projectId) where.projectId = q.projectId;
    const rows = await this.prisma.paymentRecord.findMany({
      where,
      orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }],
      take: 300,
    });
    const projects = await this.projectsById(rows.map((r) => r.projectId));
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      description: r.description,
      amount: units(r.amountCents),
      paidOn: ymd(r.paidOn),
      project: r.projectId ? projects.get(r.projectId) ?? null : null,
      customerName: r.customerName,
      method: r.method,
      reference: r.reference,
    }));
  }

  async createPayment(user: AuthUser, dto: PaymentDto) {
    await this.perms.assert(user, 'finance.payments');
    if (dto.projectId) {
      const project = await this.prisma.project.findUnique({ where: { id: dto.projectId }, select: { id: true } });
      if (!project) throw new NotFoundException('Project not found');
    }
    await this.prisma.paymentRecord.create({
      data: {
        kind: dto.kind as any,
        description: dto.description.trim(),
        amountCents: toCents(dto.amount),
        paidOn: dateOnly(dto.paidOn),
        projectId: dto.projectId || null,
        customerName: dto.customerName?.trim() || null,
        method: dto.method?.trim() || null,
        reference: dto.reference?.trim() || null,
        recordedById: user.sub,
      },
    });
    return { ok: true };
  }

  async deletePayment(user: AuthUser, id: string) {
    await this.perms.assert(user, 'finance.payments');
    await this.prisma.paymentRecord.deleteMany({ where: { id } });
    return { ok: true };
  }

  // ---------- Other costs ----------

  async listCosts(user: AuthUser, q: { from?: string; to?: string; projectId?: string }) {
    await this.perms.assert(user, 'finance.view');
    const where: any = {};
    if (q.from || q.to) where.incurredOn = { ...(q.from ? { gte: dateOnly(q.from) } : {}), ...(q.to ? { lte: dateOnly(q.to) } : {}) };
    if (q.projectId) where.projectId = q.projectId;
    const rows = await this.prisma.costEntry.findMany({
      where,
      orderBy: [{ incurredOn: 'desc' }, { createdAt: 'desc' }],
      take: 300,
    });
    const projects = await this.projectsById(rows.map((r) => r.projectId));
    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      description: r.description,
      amount: units(r.amountCents),
      incurredOn: ymd(r.incurredOn),
      project: r.projectId ? projects.get(r.projectId) ?? null : null,
    }));
  }

  private async projectsById(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    const list = unique.length
      ? await this.prisma.project.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } })
      : [];
    return new Map(list.map((p) => [p.id, p]));
  }

  async createCost(user: AuthUser, dto: CostDto) {
    await this.perms.assert(user, 'finance.costs');
    if (dto.projectId) {
      const project = await this.prisma.project.findUnique({ where: { id: dto.projectId }, select: { id: true } });
      if (!project) throw new NotFoundException('Project not found');
    }
    await this.prisma.costEntry.create({
      data: {
        category: dto.category.trim(),
        description: dto.description.trim(),
        amountCents: toCents(dto.amount),
        incurredOn: dateOnly(dto.incurredOn),
        projectId: dto.projectId || null,
        recordedById: user.sub,
      },
    });
    return { ok: true };
  }

  async deleteCost(user: AuthUser, id: string) {
    await this.perms.assert(user, 'finance.costs');
    await this.prisma.costEntry.deleteMany({ where: { id } });
    return { ok: true };
  }
}
