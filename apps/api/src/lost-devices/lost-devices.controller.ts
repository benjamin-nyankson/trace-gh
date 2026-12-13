import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ApiSuccess, LostDeviceExportDto, LostDeviceIncidentDto } from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import {
  CreateLostDeviceDto,
  ExportLostDeviceDto,
  LostDeviceExportResponse,
  LostDeviceListResponse,
  LostDeviceResponse,
  UpdateLostDeviceDto,
} from './dto/lost-devices.dto.js';
import { LostDevicesService } from './lost-devices.service.js';

/**
 * Lost-device incidents for your own enrolled devices. Recovery never takes a phone number
 * and never reaches a device that is not yours; admins have no extra access.
 */
@ApiTags('lost-devices')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('lost-devices')
export class LostDevicesController {
  constructor(private readonly incidents: LostDevicesService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Open an incident for one of your enrolled devices' })
  @ApiCreatedResponse({ type: LostDeviceResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: ErrorResponse, description: 'Not one of your devices' })
  @ApiConflictResponse({
    type: ErrorResponse,
    description: 'Device already has an open incident, or was never enrolled',
  })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async create(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Body() body: CreateLostDeviceDto,
  ): Promise<ApiSuccess<LostDeviceIncidentDto>> {
    return { data: await this.incidents.create(auth.userId, body, meta) };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your incidents, open first' })
  @ApiOkResponse({ type: LostDeviceListResponse })
  async list(@CurrentAuth() auth: AuthContext): Promise<ApiSuccess<LostDeviceIncidentDto[]>> {
    return { data: await this.incidents.list(auth.userId) };
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One of your incidents, with its timeline' })
  @ApiOkResponse({ type: LostDeviceResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<LostDeviceIncidentDto>> {
    return { data: await this.incidents.get(auth.userId, id) };
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Edit notes, resolve or reopen one of your incidents' })
  @ApiOkResponse({ type: LostDeviceResponse })
  @ApiBadRequestResponse({ type: ErrorResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Another incident is already open' })
  async update(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateLostDeviceDto,
  ): Promise<ApiSuccess<LostDeviceIncidentDto>> {
    return { data: await this.incidents.update(auth.userId, id, body, meta) };
  }

  @Post(':id/export')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Export one of your incidents',
    description:
      'Device name, timeline and notes. The last recorded location is added only when includeLocation is true and the point is still retained.',
  })
  @ApiOkResponse({ type: LostDeviceExportResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async export(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ExportLostDeviceDto,
  ): Promise<ApiSuccess<LostDeviceExportDto>> {
    return {
      data: await this.incidents.export(auth.userId, id, body.includeLocation === true, meta),
    };
  }
}
