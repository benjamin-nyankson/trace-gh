import { Controller, Delete, Get, Header, HttpCode, HttpStatus, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PAGINATION } from '@tracegh/constants';
import type { ApiSuccess, CursorPageMeta, LookupHistoryItemDto } from '@tracegh/types';
import type { AuthContext } from '../auth/auth-context.js';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import { LookupHistoryListResponse, LookupHistoryQueryDto } from './dto/numbers.dto.js';
import { LookupHistoryService } from './lookup-history.service.js';

/** The caller's own opt-in lookup history. Always scoped to the authenticated account. */
@ApiTags('lookups')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('lookups')
export class LookupsController {
  constructor(private readonly history: LookupHistoryService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your lookup history (masked numbers, last 7 days)' })
  @ApiOkResponse({ type: LookupHistoryListResponse })
  @ApiBadRequestResponse({ type: ErrorResponse, description: 'Invalid cursor or limit' })
  async list(
    @CurrentAuth() auth: AuthContext,
    @Query() query: LookupHistoryQueryDto,
  ): Promise<ApiSuccess<LookupHistoryItemDto[], CursorPageMeta>> {
    const { items, meta } = await this.history.list(
      auth.userId,
      query.limit ?? PAGINATION.defaultLimit,
      query.cursor,
    );
    return { data: items, meta };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Clear your lookup history' })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async clear(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.history.clear(auth.userId);
  }
}
