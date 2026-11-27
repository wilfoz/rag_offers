import { Module } from '@nestjs/common';
import { Fila } from './fila.js';
import { Trabalhador } from './trabalhador.js';

@Module({ providers: [Fila, Trabalhador], exports: [Fila, Trabalhador] })
export class FilaModule {}
