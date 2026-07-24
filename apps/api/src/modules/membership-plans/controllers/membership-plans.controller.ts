import {
  Body,
  Controller,
  Delete,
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
import { CreateMembershipPlanDto } from '../dto/create-membership-plan.dto';
import { MembershipPlanQueryDto } from '../dto/membership-plan-query.dto';
import { MembershipPlanResponseDto } from '../dto/membership-plan-response.dto';
import { UpdateMembershipPlanDto } from '../dto/update-membership-plan.dto';
import { MembershipPlansService } from '../services/membership-plans.service';

@ApiTags('Membership Plans')
@ApiBearerAuth()
@Controller('membership-plans')
export class MembershipPlansController {
  constructor(private readonly membershipPlansService: MembershipPlansService) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary: 'List membership plans with search, filters, and pagination',
  })
  @ApiResponse({ status: 200, description: 'Paginated membership plans' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: MembershipPlanQueryDto,
    @Headers('authorization') authorization?: string,
  ): Promise<ResponsePayload<MembershipPlanResponseDto[]>> {
    return this.membershipPlansService.findMany(user, query, authorization);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get a membership plan by id' })
  @ApiResponse({ status: 200, type: MembershipPlanResponseDto })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.findOne(user, id, authorization);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a membership plan' })
  @ApiResponse({ status: 201, type: MembershipPlanResponseDto })
  @ApiResponse({ status: 409, description: 'Plan name already exists' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateMembershipPlanDto,
    @Headers('authorization') authorization?: string,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.create(user, dto, authorization);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a membership plan' })
  @ApiResponse({ status: 200, type: MembershipPlanResponseDto })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipPlanDto,
    @Headers('authorization') authorization?: string,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.update(user, id, dto, authorization);
  }

  @Delete(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Soft-delete a membership plan' })
  @ApiResponse({ status: 200, type: MembershipPlanResponseDto })
  @ApiResponse({ status: 400, description: 'Plan has active subscriptions' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.softDelete(user, id, authorization);
  }
}
