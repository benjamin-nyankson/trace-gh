import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ACCOUNT_DELETION_CONFIRMATION, ACCOUNT_LIMITS } from '@tracegh/constants';
import type { ApiSuccess, AuthSessionDto } from '@tracegh/types';
import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsOptional, IsString, Length, Matches } from 'class-validator';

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

  @ApiProperty({ type: String, nullable: true, example: 'Chrome on Windows' })
  platformLabel!: string | null;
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

/** `PATCH /v1/me`: display name and preferences. Email can't be changed in this version. */
export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Ama Mensah', maxLength: ACCOUNT_LIMITS.displayNameMaxLength })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, ACCOUNT_LIMITS.displayNameMaxLength)
  @Matches(/\S/)
  displayName?: string;

  @ApiPropertyOptional({ example: false }) @IsOptional() @IsBoolean() historyByDefault?: boolean;
  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  saveLookupsByDefault?: boolean;
  @ApiPropertyOptional({ example: true }) @IsOptional() @IsBoolean() notifyReviews?: boolean;
  @ApiPropertyOptional({ example: true }) @IsOptional() @IsBoolean() notifySharing?: boolean;
}

/** `POST /v1/me/password`: change the password of a password account. */
export class ChangePasswordDto {
  @ApiProperty({ format: 'password', example: 'correct horse battery staple' })
  @IsString()
  @Length(1, ACCOUNT_LIMITS.passwordMaxLength)
  currentPassword!: string;

  @ApiProperty({
    format: 'password',
    minLength: ACCOUNT_LIMITS.passwordMinLength,
    maxLength: ACCOUNT_LIMITS.passwordMaxLength,
    example: 'a new long passphrase',
  })
  @IsString()
  @Length(ACCOUNT_LIMITS.passwordMinLength, ACCOUNT_LIMITS.passwordMaxLength)
  newPassword!: string;
}

export class SignedOutCount {
  @ApiProperty({ example: 2, description: 'Other sign-in sessions signed out.' })
  signedOut!: number;
  @ApiProperty({ example: 1, description: 'Shares ended because they ran on other devices.' })
  sharesEnded!: number;
}

export class SignedOutCountResponse {
  @ApiProperty({ type: SignedOutCount }) data!: SignedOutCount;
}
