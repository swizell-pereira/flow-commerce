import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type { ResponsePayload } from '../../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { CancelSubscriptionDto } from '../dto/cancel-subscription.dto';
import { ChangePlanDto } from '../dto/change-plan.dto';
import { CreateSubscriptionDto } from '../dto/create-subscription.dto';
import { FreezeSubscriptionDto } from '../dto/freeze-subscription.dto';
import { SubscriptionQueryDto } from '../dto/subscription-query.dto';
import { SubscriptionResponseDto } from '../dto/subscription-response.dto';
import { UpdateSubscriptionDto } from '../dto/update-subscription.dto';
import { SubscriptionsService } from '../services/subscriptions.service';

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary: 'List subscriptions with filters, search, and pagination',
  })
  @ApiResponse({ status: 200, description: 'Paginated subscriptions' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SubscriptionQueryDto,
    @Headers('authorization') authorization?: string,
  ): Promise<ResponsePayload<SubscriptionResponseDto[]>> {
    return this.subscriptionsService.findMany(user, query, authorization);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get a subscription by id' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.findOne(user, id, authorization);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Purchase / create a subscription' })
  @ApiResponse({ status: 201, type: SubscriptionResponseDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSubscriptionDto,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.create(user, dto, authorization);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Update safe subscription fields (autoRenew, nextBillingDate)',
  })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionDto,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.update(user, id, dto, authorization);
  }

  @Post(':id/freeze')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Freeze an ACTIVE subscription' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  freeze(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FreezeSubscriptionDto,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.freeze(user, id, dto, authorization);
  }

  @Post(':id/unfreeze')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unfreeze a FROZEN subscription' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  unfreeze(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.unfreeze(user, id, authorization);
  }

  @Post(':id/cancel')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an ACTIVE or FROZEN subscription' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelSubscriptionDto,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.cancel(user, id, dto, authorization);
  }

  @Post(':id/renew')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renew an ACTIVE or EXPIRED subscription' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  renew(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.renew(user, id, authorization);
  }

  @Post(':id/upgrade')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Upgrade to a higher-priced ACTIVE plan' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  upgrade(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangePlanDto,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.upgrade(user, id, dto, authorization);
  }

  @Post(':id/downgrade')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Downgrade to a lower-priced ACTIVE plan' })
  @ApiResponse({ status: 200, type: SubscriptionResponseDto })
  downgrade(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangePlanDto,
    @Headers('authorization') authorization?: string,
  ): Promise<SubscriptionResponseDto> {
    return this.subscriptionsService.downgrade(user, id, dto, authorization);
  }
}
