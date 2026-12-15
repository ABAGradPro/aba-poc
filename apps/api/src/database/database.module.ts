// =============================================================================
// database.module.ts - makes DatabaseService available everywhere.
// @Global() means any service in the API can ask for DatabaseService without
// importing this module again, and they all share the same connection.
// =============================================================================
import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service.js';

@Global()
@Module({
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}
