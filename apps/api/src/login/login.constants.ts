// =============================================================================
// login.constants.ts - shared names for the login code.
// The cookie name and lifetime, the @Public() marker for routes that need no
// login, and the shape of a logged-in user.
// =============================================================================
import { SetMetadata } from '@nestjs/common';

// ----- Session cookie -----
export const SESSION_COOKIE = 'aba_session';
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// ----- @Public() marker -----
export const IS_PUBLIC_KEY = 'isPublic';
/** Marks a route as reachable without logging in. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// ----- Logged-in user -----
/** What the API knows about the logged-in user (never the password hash). */
export interface SessionUser {
  id: string;
  username: string;
}
