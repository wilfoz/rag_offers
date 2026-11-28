import { Type } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import type { Reidi } from '../domain/cost-study-selection.js';

export class RegisterRootFolderDto {
  @IsString({ message: 'Informe o caminho da pasta.' })
  @IsNotEmpty({ message: 'Informe o caminho da pasta.' })
  path: string;
}

class CurrentSelectionDto {
  @Matches(/^\d+$/, { message: 'fileId inválido' })
  fileId: string;

  @IsOptional()
  @IsIn(['with_reidi', 'without_reidi'], { message: 'reidi deve ser with_reidi ou without_reidi' })
  reidi: Reidi | null;
}

class VariantSelectionDto {
  @Matches(/^\d+$/, { message: 'fileId inválido' })
  fileId: string;

  @IsIn(['with_reidi', 'without_reidi'], { message: 'A variante deve ser classificada como with_reidi ou without_reidi' })
  reidi: Reidi;
}

export class CostStudySelectionDto {
  @IsString()
  scope: string;

  @ValidateNested()
  @Type(() => CurrentSelectionDto)
  current: CurrentSelectionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => VariantSelectionDto)
  variant?: VariantSelectionDto | null;
}
