import { RequirePermission } from '../common/decorators';
import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { CustomersService } from './customers.service';

class CustomerDto {
  @IsString() projectId: string;
  @IsString() @MinLength(2) name: string;
  @IsOptional() @IsString() businessName?: string;
  @IsOptional() @IsString() contactPerson?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsIn(['LEAD', 'PROSPECT', 'ONBOARDING', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'CHURNED']) status?: string;
  @IsOptional() @IsString() salesRepId?: string;
  @IsOptional() @IsString() supportRepId?: string;
  @IsOptional() @IsString() implementerId?: string;
  @IsOptional() @IsString() registeredAt?: string;
  @IsOptional() @IsString() notes?: string;
}

class UpdateCustomerDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() businessName?: string;
  @IsOptional() @IsString() contactPerson?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsIn(['LEAD', 'PROSPECT', 'ONBOARDING', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'CHURNED']) status?: string;
  @IsOptional() @IsString() salesRepId?: string;
  @IsOptional() @IsString() supportRepId?: string;
  @IsOptional() @IsString() implementerId?: string;
  @IsOptional() @IsString() notes?: string;
}

class InteractionDto {
  @IsString() type: string;
  @IsString() @MinLength(2) summary: string;
  @IsOptional() @IsString() occurredAt?: string;
  @IsOptional() @IsString() followUpAt?: string;
}

class SubscriptionDto {
  @IsString() customerId: string;
  @IsOptional() @IsString() projectId?: string;
  @IsString() @MinLength(2) plan: string;
  @IsIn(['MONTHLY', 'QUARTERLY', 'ANNUAL', 'CUSTOM', 'ONE_TIME']) billingFrequency: string;
  @IsInt() @Min(0) amountCents: number;
  @IsOptional() @IsString() currency?: string;
  @IsString() startDate: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsString() renewalDate?: string;
  @IsOptional() @IsIn(['PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED']) status?: string;
  @IsOptional() @IsIn(['PAID', 'UNPAID', 'PARTIAL', 'OVERDUE']) paymentStatus?: string;
  @IsOptional() @IsString() accountManagerId?: string;
}

class UpdateSubscriptionDto {
  @IsOptional() @IsString() plan?: string;
  @IsOptional() @IsIn(['MONTHLY', 'QUARTERLY', 'ANNUAL', 'CUSTOM', 'ONE_TIME']) billingFrequency?: string;
  @IsOptional() @IsInt() @Min(0) amountCents?: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsString() renewalDate?: string;
  @IsOptional() @IsIn(['PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED']) status?: string;
  @IsOptional() @IsIn(['PAID', 'UNPAID', 'PARTIAL', 'OVERDUE']) paymentStatus?: string;
  @IsOptional() @IsString() accountManagerId?: string;
}

@RequirePermission('page.customers')
@Controller()
export class CustomersController {
  constructor(private svc: CustomersService) {}

  @Get('customers')
  list(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.svc.list(user, { projectId, status, search });
  }

  @Post('customers')
  create(@CurrentUser() user: AuthUser, @Body() dto: CustomerDto) {
    return this.svc.create(user, dto);
  }

  @Get('customers/follow-ups')
  followUps(@CurrentUser() user: AuthUser, @Query('projectId') projectId?: string) {
    return this.svc.followUps(user, projectId);
  }

  @Get('customers/:id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.svc.get(user, id);
  }

  @Patch('customers/:id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.svc.update(user, id, dto);
  }

  @Post('customers/:id/interactions')
  interaction(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: InteractionDto) {
    return this.svc.addInteraction(user, id, dto);
  }

  @Get('subscriptions')
  subscriptions(
    @CurrentUser() user: AuthUser,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('customerId') customerId?: string,
  ) {
    return this.svc.listSubscriptions(user, { projectId, status, paymentStatus, customerId });
  }

  @Post('subscriptions')
  createSubscription(@CurrentUser() user: AuthUser, @Body() dto: SubscriptionDto) {
    return this.svc.createSubscription(user, dto);
  }

  @Patch('subscriptions/:id')
  updateSubscription(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateSubscriptionDto) {
    return this.svc.updateSubscription(user, id, dto);
  }

  @Get('subscriptions/reminders')
  reminders(@CurrentUser() user: AuthUser, @Query('projectId') projectId?: string) {
    return this.svc.reminders(user, projectId);
  }

  @Post('subscriptions/reminders/notify')
  notify(@CurrentUser() user: AuthUser, @Query('projectId') projectId: string) {
    return this.svc.notifyRenewals(user, projectId);
  }
}
