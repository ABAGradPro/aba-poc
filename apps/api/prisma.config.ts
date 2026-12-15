// =============================================================================
// prisma.config.ts - tells the Prisma command-line tool where things are.
// The database tables are defined in database/schema.prisma, the SQL
// migrations are in database/migrations, and the database address comes from
// DATABASE_URL in apps/api/.env. Used by `prisma generate` and `prisma migrate`.
// =============================================================================
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "database/schema.prisma",
  migrations: {
    path: "database/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
