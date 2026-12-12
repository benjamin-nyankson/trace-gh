import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CsrfService } from './csrf.service.js';
import { GOOGLE_OAUTH_CLIENT, GoogleOAuthHttpClient } from './google/google-oauth.client.js';
import { GoogleOAuthService } from './google/google-oauth.service.js';
import { AuthGuard } from './guards/auth.guard.js';
import { CsrfGuard } from './guards/csrf.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { PasswordService } from './password.service.js';
import { RefreshSessionService } from './refresh-session.service.js';
import { TokenService } from './token.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    TokenService,
    RefreshSessionService,
    CsrfService,
    GoogleOAuthService,
    { provide: GOOGLE_OAUTH_CLIENT, useClass: GoogleOAuthHttpClient },
    AuthGuard,
    CsrfGuard,
    RolesGuard,
  ],
  exports: [
    AuthService,
    PasswordService,
    TokenService,
    RefreshSessionService,
    CsrfService,
    AuthGuard,
    CsrfGuard,
    RolesGuard,
  ],
})
export class AuthModule {}
