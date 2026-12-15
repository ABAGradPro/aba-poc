// =============================================================================
// login.controller.ts - the web addresses for accounts.
// POST /api/auth/register  create an account
// POST /api/auth/login     check the password and set the session cookie
// POST /api/auth/logout    remove the session cookie
// GET  /api/auth/me        who is logged in (used when the GUI opens)
// The real work (hashing, checking, tokens) is in login.service.ts.
// =============================================================================
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import { CredentialsDto } from './login.dto.js';
import { LoginService } from './login.service.js';
import { Public, SESSION_COOKIE, SESSION_MAX_AGE_MS } from './login.constants.js';
import type { SessionUser } from './login.constants.js';
import type { LoggedInRequest } from './login.guard.js';

// ----- Session cookie settings -----
// httpOnly: page scripts cannot read it. sameSite lax: not sent on cross-site POSTs.
// Add `secure: true` once the app is served over HTTPS (guide, Step 6).
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
};

@Controller('auth')
export class LoginController {
  constructor(private readonly loginService: LoginService) {}

  // ----- Register -----
  /** Creates a new account. Does not log the user in; the GUI calls login right after. */
  @Public()
  @Post('register')
  async register(@Body() body: CredentialsDto): Promise<SessionUser> {
    return this.loginService.register(body.username, body.password);
  }

  // ----- Login -----
  /** Checks the username and password, then stores the session token in a cookie. Max 5 tries per minute. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: CredentialsDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionUser> {
    const { user, token } = await this.loginService.login(body.username, body.password);
    res.cookie(SESSION_COOKIE, token, {
      ...cookieOptions,
      maxAge: SESSION_MAX_AGE_MS,
    });
    return user;
  }

  // ----- Logout -----
  /** Deletes the session cookie, so the next request is no longer logged in. */
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, cookieOptions);
  }

  // ----- Current user -----
  /** Returns the logged-in user; the login guard has already checked the cookie. */
  @Get('me')
  me(@Req() req: LoggedInRequest): SessionUser {
    return req.user as SessionUser;
  }
}
