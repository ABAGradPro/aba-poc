// =============================================================================
// main.ts - the starting point of the ABA API.
// Running `pnpm start:dev` runs this file: it builds the NestJS app from
// AppModule, applies the shared settings and starts listening on port 3000.
// =============================================================================
import 'dotenv/config'; // loads apps/api/.env into process.env before anything else
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app-setup.js';

/** Creates the app and starts the web server. */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // Only reachable from this laptop; the React dev server proxies /api here.
  await app.listen(process.env.PORT ?? 3000, '127.0.0.1');
}
await bootstrap();
