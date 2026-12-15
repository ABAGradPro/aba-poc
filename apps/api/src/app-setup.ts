// =============================================================================
// app-setup.ts - settings every copy of the API must have.
// Used by main.ts (the real API) and by the end-to-end tests, so the tests
// run exactly the same app the user runs.
// =============================================================================
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/** Shared by main.ts and the end-to-end tests so both run the same app. */
export function configureApp(app: INestApplication): void {
  // Every route starts with /api, e.g. /api/projects.
  app.setGlobalPrefix('api');
  // Reads cookies, so the login guard can find the session cookie.
  app.use(cookieParser());
  // Checks every request body against its DTO rules; unknown fields are refused.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
}
