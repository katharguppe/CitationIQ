// app/prompts/dto/search-prompts.dto.ts
import { IsString, MinLength } from 'class-validator';

export class SearchPromptsDto {
  @IsString()
  @MinLength(2)
  q!: string;
}
