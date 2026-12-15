// =============================================================================
// login.dto.ts - the rules for the register and login form.
// NestJS checks every request body against these rules before the controller
// runs; anything that does not match is refused with 400 and a clear message.
// =============================================================================
import { IsString, Length, Matches } from 'class-validator';

/** Username and password, as sent by the register and login forms. */
export class CredentialsDto {
  // 3-32 characters: lowercase letters, digits, "_" and "-".
  @IsString()
  @Length(3, 32)
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      'username may only contain lowercase letters, digits, "_" and "-"',
  })
  username: string;

  // 8-128 characters, anything allowed.
  @IsString()
  @Length(8, 128)
  password: string;
}
