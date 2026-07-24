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
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { ResponsePayload } from '../../common/interfaces/api-response.interface';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CreateUserDto } from './dto/create-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'List users in the current tenant' })
  @ApiResponse({ status: 200, description: 'Paginated users' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: UserQueryDto,
    @Headers('authorization') authorization?: string,
  ): Promise<ResponsePayload<UserResponseDto[]>> {
    return this.usersService.findMany(user, query, authorization);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.STAFF)
  @ApiOperation({
    summary: 'Get a user by id (STAFF may only fetch self)',
  })
  @ApiResponse({ status: 200, type: UserResponseDto })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<UserResponseDto> {
    return this.usersService.findOne(user, id, authorization);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Invite / create a staff user' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateUserDto,
    @Headers('authorization') authorization?: string,
  ): Promise<UserResponseDto> {
    return this.usersService.create(user, dto, authorization);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a user (including activate/deactivate)' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @Headers('authorization') authorization?: string,
  ): Promise<UserResponseDto> {
    return this.usersService.update(user, id, dto, authorization);
  }

  @Delete(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Soft-delete a user' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authorization?: string,
  ): Promise<UserResponseDto> {
    return this.usersService.softDelete(user, id, authorization);
  }

  @Post(':id/reset-password')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset a user password (admin only)' })
  @ApiResponse({ status: 200, description: 'Password reset' })
  resetPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetPasswordDto,
    @Headers('authorization') authorization?: string,
  ): Promise<{ message: string }> {
    return this.usersService.resetPassword(user, id, dto, authorization);
  }
}
