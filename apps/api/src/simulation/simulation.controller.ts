import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type {
  ApiSuccess,
  SimulationListMeta,
  SimulationScenarioDto,
  SimulationScenarioSummaryDto,
} from '@tracegh/types';
import type { AuthContext, RequestMeta } from '../auth/auth-context.js';
import { CurrentAuth, ReqMeta } from '../auth/decorators/current-auth.decorator.js';
import { ErrorResponse } from '../health/health.dto.js';
import {
  CreateScenarioDto,
  SimulationListResponse,
  SimulationScenarioResponse,
} from './dto/simulation.dto.js';
import { SimulationService } from './simulation.service.js';

/**
 * Synthetic telecom lab. Fictional towers and devices on a unitless grid, generated from a
 * seed and played back in the browser. Accepts no phone numbers or real coordinates, makes
 * no network or telecom calls, and is kept apart from devices, shares and reports. Each
 * user sees only their own scenarios; admins have no extra access.
 */
@ApiTags('simulation')
@ApiCookieAuth('access-cookie')
@ApiUnauthorizedResponse({ type: ErrorResponse })
@Controller('simulation/scenarios')
export class SimulationController {
  constructor(private readonly simulation: SimulationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Your synthetic scenarios, newest first' })
  @ApiOkResponse({ type: SimulationListResponse })
  async list(
    @CurrentAuth() auth: AuthContext,
  ): Promise<ApiSuccess<SimulationScenarioSummaryDto[], SimulationListMeta>> {
    return this.simulation.list(auth.userId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiSecurity('csrf')
  @ApiOperation({
    summary: 'Create a synthetic scenario from a template and seed',
    description: 'The same template, seed and sizes always generate exactly the same layout.',
  })
  @ApiCreatedResponse({ type: SimulationScenarioResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'Invalid input or a name containing a phone number',
  })
  @ApiConflictResponse({ type: ErrorResponse, description: 'Scenario limit reached (10)' })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async create(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Body() body: CreateScenarioDto,
  ): Promise<ApiSuccess<SimulationScenarioDto>> {
    return { data: await this.simulation.create(auth.userId, body, meta) };
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'One of your scenarios, with its fictional towers and device paths' })
  @ApiOkResponse({ type: SimulationScenarioResponse })
  @ApiNotFoundResponse({ type: ErrorResponse })
  async get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ApiSuccess<SimulationScenarioDto>> {
    return { data: await this.simulation.get(auth.userId, id) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiSecurity('csrf')
  @ApiOperation({ summary: 'Delete one of your scenarios' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ErrorResponse })
  @ApiForbiddenResponse({ type: ErrorResponse, description: 'CSRF token missing or invalid' })
  async remove(
    @CurrentAuth() auth: AuthContext,
    @ReqMeta() meta: RequestMeta,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.simulation.remove(auth.userId, id, meta);
  }
}
