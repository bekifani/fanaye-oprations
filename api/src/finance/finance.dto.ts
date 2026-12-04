import { IsDateString, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Amounts are entered in whole currency units and stored as cents. */
export class PayrollDto {
  @IsString()
  employeeId: string;

  @Matches(MONTH, { message: 'Month must be YYYY-MM' })
  month: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  baseAmount: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  allowances?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  deductions?: number;

  @IsOptional()
  @IsDateString()
  paidOn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class PaymentDto {
  @IsIn(['SUBSCRIPTION', 'SALE', 'OTHER_INCOME'])
  kind: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  description: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @IsDateString()
  paidOn: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  method?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}

export class CostDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  description: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1_000_000_000)
  amount: number;

  @IsDateString()
  incurredOn: string;

  @IsOptional()
  @IsString()
  projectId?: string;
}
