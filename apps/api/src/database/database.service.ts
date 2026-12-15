// =============================================================================
// database.service.ts - the one connection to the PostgreSQL database.
// It is the Prisma client: every service asks for DatabaseService and uses
// it like `this.database.project.findMany(...)`. Prisma turns those calls
// into SQL. The tables are defined in apps/api/database/schema.prisma.
// =============================================================================
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class DatabaseService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  /** Reads DATABASE_URL from .env and refuses to start without it. */
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not set (see apps/api/.env.example)');
    }
    super({ adapter: new PrismaPg({ connectionString }) });
  }

  /** Opens the connection when the API starts. */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /** Closes the connection when the API stops. */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
