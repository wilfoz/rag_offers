import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import type { Reidi } from '../domain/cost-study-selection.js';

export class RegisterRootFolderDto {
  @IsString({ message: 'Informe o caminho da pasta.' })
  @IsNotEmpty({ message: 'Informe o caminho da pasta.' })
  path: string;
}

export class PurgeRootFolderDto {
  @IsString({ message: 'Digite o nome da pasta para confirmar.' })
  name: string;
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

export class AttachProposalDocumentsDto {
  @IsArray({ message: 'Informe a lista de arquivos a anexar.' })
  @ArrayNotEmpty({ message: 'Escolha ao menos um arquivo para anexar.' })
  @ArrayMaxSize(5000, { message: 'Anexe no máximo 5.000 arquivos por vez.' })
  @Matches(/^\d+$/, { each: true, message: 'Arquivo inválido.' })
  fileIds: string[];
}

export class CostTemplateChoiceDto {
  @IsOptional()
  @IsString()
  scope?: string;

  @IsString({ message: 'Escolha a planilha-modelo.' })
  @IsNotEmpty({ message: 'Escolha a planilha-modelo.' })
  fileName: string;
}
