import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../common/decorators';
import { CostDto, PaymentDto, PayrollDto } from './finance.dto';
import { FinanceService } from './finance.service';

@Controller('finance')
export class FinanceController {
  constructor(private svc: FinanceService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string) {
    return this.svc.summary(user, from, to);
  }

  @Get('payroll')
  listPayroll(@CurrentUser() user: AuthUser, @Query('month') month?: string) {
    return this.svc.listPayroll(user, month);
  }

  @Post('payroll')
  createPayroll(@CurrentUser() user: AuthUser, @Body() dto: PayrollDto) {
    return this.svc.createPayroll(user, dto);
  }

  @Put('payroll/:id')
  updatePayroll(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: PayrollDto) {
    return this.svc.updatePayroll(user, id, dto);
  }

  @Delete('payroll/:id')
  deletePayroll(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.deletePayroll(user, id);
  }

  @Get('payments')
  listPayments(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('kind') kind?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.svc.listPayments(user, { from, to, kind, projectId });
  }

  @Post('payments')
  createPayment(@CurrentUser() user: AuthUser, @Body() dto: PaymentDto) {
    return this.svc.createPayment(user, dto);
  }

  @Delete('payments/:id')
  deletePayment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.deletePayment(user, id);
  }

  @Get('costs')
  listCosts(@CurrentUser() user: AuthUser, @Query('from') from?: string, @Query('to') to?: string, @Query('projectId') projectId?: string) {
    return this.svc.listCosts(user, { from, to, projectId });
  }

  @Post('costs')
  createCost(@CurrentUser() user: AuthUser, @Body() dto: CostDto) {
    return this.svc.createCost(user, dto);
  }

  @Delete('costs/:id')
  deleteCost(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.deleteCost(user, id);
  }
}
