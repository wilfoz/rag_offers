import { Type } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import type { Reidi } from './oportunidades.service.js';

export class RegistrarPastaDto {
  @IsString({ message: 'Informe o caminho da pasta.' })
  @IsNotEmpty({ message: 'Informe o caminho da pasta.' })
  caminho: string;
}

class VigenteDto {
  @Matches(/^\d+$/, { message: 'arquivoId inválido' })
  arquivoId: string;

  @IsOptional()
  @IsIn(['com_reidi', 'sem_reidi'], { message: 'reidi deve ser com_reidi ou sem_reidi' })
  reidi: Reidi | null;
}

class VarianteDto {
  @Matches(/^\d+$/, { message: 'arquivoId inválido' })
  arquivoId: string;

  @IsIn(['com_reidi', 'sem_reidi'], { message: 'A variante deve ser classificada como com_reidi ou sem_reidi' })
  reidi: Reidi;
}

export class IndicarVigenteDto {
  @IsString()
  escopo: string;

  @ValidateNested()
  @Type(() => VigenteDto)
  vigente: VigenteDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => VarianteDto)
  variante?: VarianteDto | null;
}
