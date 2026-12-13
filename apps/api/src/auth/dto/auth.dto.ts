import { ApiProperty } from '@nestjs/swagger';
import { ACCOUNT_LIMITS, ROLES, type Role } from '@tracegh/constants';
import type { ApiSuccess, CsrfTokenDto, UserPreferencesDto, UserProfileDto } from '@tracegh/types';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @ApiProperty({ example: 'ama.mensah@example.test', maxLength: ACCOUNT_LIMITS.emailMaxLength })
  @Transform(trim)
  @IsEmail()
  @MaxLength(ACCOUNT_LIMITS.emailMaxLength)
  email!: string;

  @ApiProperty({
    example: 'correct horse battery staple',
    minLength: ACCOUNT_LIMITS.passwordMinLength,
    maxLength: ACCOUNT_LIMITS.passwordMaxLength,
    format: 'password',
  })
  @IsString()
  @Length(ACCOUNT_LIMITS.passwordMinLength, ACCOUNT_LIMITS.passwordMaxLength)
  password!: string;

  @ApiProperty({ example: 'Ama Mensah', maxLength: ACCOUNT_LIMITS.displayNameMaxLength })
  @Transform(trim)
  @IsString()
  @Length(1, ACCOUNT_LIMITS.displayNameMaxLength)
  displayName!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'ama.mensah@example.test' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(ACCOUNT_LIMITS.emailMaxLength)
  email!: string;

  @ApiProperty({ example: 'correct horse battery staple', format: 'password' })
  @IsString()
  @Length(1, ACCOUNT_LIMITS.passwordMaxLength)
  password!: string;
}

export class UserPreferences implements UserPreferencesDto {
  @ApiProperty({ example: false, description: 'New shares start as "Live + history".' })
  historyByDefault!: boolean;

  @ApiProperty({ example: false, description: 'Lookups start with "Save to history" ticked.' })
  saveLookupsByDefault!: boolean;

  @ApiProperty({ example: true, description: 'Notify when a report or dispute is reviewed.' })
  notifyReviews!: boolean;

  @ApiProperty({ example: true, description: 'Notify about invitations, declines and ends.' })
  notifySharing!: boolean;
}

export class UserProfile implements UserProfileDto {
  @ApiProperty({ format: 'uuid', example: '0b7e6f9a-3c1d-4e2b-9f8a-6d5c4b3a2910' })
  id!: string;

  @ApiProperty({ example: 'ama.mensah@example.test' })
  email!: string;

  @ApiProperty({ example: 'Ama Mensah' })
  displayName!: string;

  @ApiProperty({ enum: ROLES, example: 'USER' })
  role!: Role;

  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: null })
  verifiedAt!: string | null;

  @ApiProperty({ format: 'date-time', example: '2026-12-12T09:00:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: true })
  hasPassword!: boolean;

  @ApiProperty({ type: [String], example: [] })
  linkedProviders!: string[];

  @ApiProperty({ type: UserPreferences })
  preferences!: UserPreferences;
}

export class UserProfileResponse implements ApiSuccess<UserProfileDto> {
  @ApiProperty({ type: UserProfile })
  data!: UserProfile;
}

export class CsrfToken implements CsrfTokenDto {
  @ApiProperty({ example: 'q1w2e3r4t5y6u7i8o9p0asdfghjklzxc.Zm9vYmFyYmF6' })
  csrfToken!: string;
}

export class CsrfTokenResponse implements ApiSuccess<CsrfTokenDto> {
  @ApiProperty({ type: CsrfToken })
  data!: CsrfToken;
}

export class RefreshResult {
  @ApiProperty({ format: 'date-time', example: '2026-12-12T09:15:00.000Z' })
  accessTokenExpiresAt!: string;
}

export class RefreshResponse implements ApiSuccess<RefreshResult> {
  @ApiProperty({ type: RefreshResult })
  data!: RefreshResult;
}
