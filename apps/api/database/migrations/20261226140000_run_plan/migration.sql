-- FR17: a build run first proposes a plan, which the user approves before building.
ALTER TABLE "Run" ADD COLUMN "plan" TEXT;
