// =============================================================================
// login.module.ts - groups everything about accounts into one NestJS module.
// It sets up JWT signing with JWT_SECRET from .env, registers the login
// routes, and turns on LoginGuard for every route in the whole API.
// =============================================================================
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { LoginController } from './login.controller.js';
import { LoginGuard } from './login.guard.js';
import { LoginService } from './login.service.js';

@Module({
  imports: [
    // Session tokens are signed with JWT_SECRET and expire after 7 days.
    // The API refuses to start if the secret is missing or shorter than 32 characters.
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret || secret.length < 32) {
          throw new Error(
            'JWT_SECRET is missing or too short (see apps/api/.env.example)',
          );
        }
        return { secret, signOptions: { expiresIn: '7d' } };
      },
    }),
  ],
  controllers: [LoginController],
  // APP_GUARD makes LoginGuard run before every route in the API.
  providers: [LoginService, { provide: APP_GUARD, useClass: LoginGuard }],
  exports: [LoginService],
})
export class LoginModule {}
