import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PAGINATION } from '@tracegh/constants';
import type { ApiSuccess, NotificationDto, NotificationPageMeta } from '@tracegh/types';
import type { AuthContext } from '../auth/auth-context.js';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import {
  MarkAllReadResponse,
  NotificationListResponse,
  NotificationQueryDto,
  NotificationResponse,
} from './dto/notifications.dto.js';
import { NotificationsService } from './notifications.service.js';

/** Your own in-app notifications (last 30 days). Never contain a location or a phone number. */
@ApiTags('notifications')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your notifications, newest first, with the unread count' })
  @ApiOkResponse({ type: NotificationListResponse })
  async list(
    @CurrentAuth() auth: AuthContext,
    @Query() query: NotificationQueryDto,
  ): Promise<ApiSuccess<NotificationDto[], NotificationPageMeta>> {
    const { items, meta } = await this.notifications.list(auth.userId, {
      unreadOnly: query.unreadOnly ?? false,
      limit: query.limit ?? PAGINATION.defaultLimit,
      cursor: query.cursor,
    });
    return { data: items, meta };
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Mark all your notifications as read' })
  @ApiOkResponse({ type: MarkAllReadResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async readAll(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<{ updated: number }>> {
    return { data: { updated: await this.notifications.markAllRead(auth.userId) } };
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Mark one of your notifications as read' })
  @ApiOkResponse({ type: NotificationResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async read(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<NotificationDto>> {
    return { data: await this.notifications.markRead(auth.userId, id) };
  }
}
