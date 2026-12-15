// =============================================================================
// login.guard.ts - the "you must be logged in" check.
// It runs before every route in the API. Routes marked @Public() (register,
// login, logout, health) are let through; every other route needs a valid
// session cookie, otherwise the request is refused with 401 "Please log in".
// =============================================================================
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { LoginService } from './login.service.js';
import { IS_PUBLIC_KEY, SESSION_COOKIE, SessionUser } from './login.constants.js';

/** A request after the guard has run: `user` is the logged-in user. */
export type LoggedInRequest = Request & { user?: SessionUser };

/** Applied to every route; routes marked @Public() skip it. */
@Injectable()
export class LoginGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly loginService: LoginService,
  ) {}

  /** Returns true to let the request through, or throws 401. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 1. Is this route marked @Public()?
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    // 2. Read the session cookie.
    const req = context.switchToHttp().getRequest<LoggedInRequest>();
    const token = (req.cookies as Record<string, string> | undefined)?.[
      SESSION_COOKIE
    ];
    if (!token) throw new UnauthorizedException('Please log in');

    // 3. Check the token and remember who the user is for the route.
    try {
      req.user = await this.loginService.verifyToken(token);
      return true;
    } catch {
      throw new UnauthorizedException('Please log in');
    }
  }
}
