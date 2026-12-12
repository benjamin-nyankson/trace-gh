import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ACCOUNT_DELETION_CONFIRMATION, ACCOUNT_LIMITS } from '@tracegh/constants';
import type { ApiSuccess, AuthSessionDto } from '@tracegh/types';
import { Equals, IsOptional, IsString, Length } from 'class-validator';

/** Password confirmation for sensitive actions; omitted for OAuth-only accounts. */
export class ReauthenticateDto {
  @ApiPropertyOptional({
    description:
      'Current password (password accounts). OAuth-only accounts must have signed in recently instead.',
    format: 'password',
    example: 'correct horse battery staple',
  })
  @IsOptional()
  @IsString()
  @Length(1, ACCOUNT_LIMITS.passwordMaxLength)
  password?: string;
}

export class DeleteAccountDto extends ReauthenticateDto {
  @ApiProperty({
    description: 'Must equal the confirmation phrase exactly.',
    example: ACCOUNT_DELETION_CONFIRMATION,
  })
  @Equals(ACCOUNT_DELETION_CONFIRMATION)
  confirmation!: string;
}

export class AuthSession implements AuthSessionDto {
  @ApiProperty({ format: 'uuid', example: '6a1f0c2e-5b7d-4e8f-9a0b-1c2d3e4f5a6b' })
  id!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-12T09:00:00.000Z' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-19T09:00:00.000Z' })
  expiresAt!: string;

  @ApiProperty({ example: true })
  current!: boolean;
}

export class AuthSessionListResponse implements ApiSuccess<AuthSessionDto[]> {
  @ApiProperty({ type: [AuthSession] })
  data!: AuthSession[];
}

export class AccountExportResponse {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'All data held about the caller: profile, linked providers, sessions, devices, sharing sessions, lookups (masked), own reports, lost-device reports, notifications and simulation scenarios. Never includes password hashes, token hashes or other users’ identities.',
    example: {
      exportedAt: '2026-12-12T09:00:00.000Z',
      profile: { email: 'ama.mensah@example.test' },
    },
  })
  data!: Record<string, unknown>;
}
