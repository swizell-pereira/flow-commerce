import {
  Body,
  Controller,
  Delete,
  Get,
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
import type { AuthenticatedUser } from '@flowcommerce/shared-auth';
import { CurrentUser, Roles, UserRole } from '@flowcommerce/shared-auth';
import type { ResponsePayload } from '../../common/interfaces/api-response.interface';
import { CreateMembershipPlanDto } from '../dto/create-membership-plan.dto';
import { MembershipPlanQueryDto } from '../dto/membership-plan-query.dto';
import { MembershipPlanResponseDto } from '../dto/membership-plan-response.dto';
import { UpdateMembershipPlanDto } from '../dto/update-membership-plan.dto';
import { MembershipPlansService } from '../services/membership-plans.service';

@ApiTags('Membership Plans')
@ApiBearerAuth()
@Controller('membership-plans')
export class MembershipPlansController {
  constructor(
    private readonly membershipPlansService: MembershipPlansService,
  ) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary: 'List membership plans with search, filters, and pagination',
  })
  @ApiResponse({ status: 200, description: 'Paginated membership plans' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: MembershipPlanQueryDto,
  ): Promise<ResponsePayload<MembershipPlanResponseDto[]>> {
    return this.membershipPlansService.findMany(user, query);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({ summary: 'Get a membership plan by id' })
  @ApiResponse({ status: 200, type: MembershipPlanResponseDto })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.findOne(user, id);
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
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.create(user, dto);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a membership plan' })
  @ApiResponse({ status: 200, type: MembershipPlanResponseDto })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMembershipPlanDto,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Soft-delete a membership plan' })
  @ApiResponse({ status: 200, type: MembershipPlanResponseDto })
  @ApiResponse({ status: 400, description: 'Plan has active subscriptions' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MembershipPlanResponseDto> {
    return this.membershipPlansService.softDelete(user, id);
  }
}
