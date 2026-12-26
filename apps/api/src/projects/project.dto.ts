// =============================================================================
// project.dto.ts - the rules for the "new project" and "build" forms.
// NestJS checks request bodies against these before the controller runs.
// =============================================================================
import { IsString, Length } from 'class-validator';

/** Creating or renaming a project: a name of 1-80 characters. */
export class CreateProjectDto {
  @IsString()
  @Length(1, 80)
  name: string;
}

/** Starting a generation: the user's prompt, 1-4000 characters. */
export class StartRunDto {
  @IsString()
  @Length(1, 4000)
  prompt: string;
}

/** POST /api/runs/:id/revise: what the user wants changed in the plan (FR17). */
export class RevisePlanDto {
  @IsString()
  @Length(1, 2000)
  changes: string;
}
