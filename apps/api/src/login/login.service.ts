// =============================================================================
// login.service.ts - the logic behind register and login.
// Passwords are never stored: only an argon2id hash is saved in the User table.
// A successful login returns a signed JWT token that the controller puts in a
// cookie; login.guard.ts checks that token on every later request.
// =============================================================================
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { DatabaseService } from '../database/database.service.js';
import { SessionUser } from './login.constants.js';

@Injectable()
export class LoginService {
  constructor(
    private readonly database: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  // ----- Register -----
  /** Creates a user with a hashed password. Throws 409 if the username is taken. */
  async register(username: string, password: string): Promise<SessionUser> {
    const existing = await this.database.user.findUnique({ where: { username } });
    if (existing) {
      throw new ConflictException('That username is already taken');
    }
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    try {
      const user = await this.database.user.create({
        data: { username, passwordHash },
      });
      return { id: user.id, username: user.username };
    } catch (err: unknown) {
      // Two registrations for the same name at the same moment.
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException('That username is already taken');
      }
      throw err;
    }
  }

  // ----- Login -----
  /** Returns a signed session token, or throws 401 with the same message for any failure. */
  async login(
    username: string,
    password: string,
  ): Promise<{ user: SessionUser; token: string }> {
    const user = await this.database.user.findUnique({ where: { username } });
    const ok = user ? await argon2.verify(user.passwordHash, password) : false;
    // Same message for "no such user" and "wrong password", so attackers can't guess usernames.
    if (!user || !ok) {
      throw new UnauthorizedException('Wrong username or password');
    }
    const session: SessionUser = { id: user.id, username: user.username };
    const token = await this.jwt.signAsync({
      sub: user.id,
      username: user.username,
    });
    return { user: session, token };
  }

  // ----- Token check -----
  /** Reads a session token back into the user it belongs to; throws if it is fake or expired. */
  async verifyToken(token: string): Promise<SessionUser> {
    const payload = await this.jwt.verifyAsync<{
      sub: string;
      username: string;
    }>(token);
    return { id: payload.sub, username: payload.username };
  }
}
