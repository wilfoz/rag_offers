import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../../config/app-config.js';
import { InvalidInputError } from '../../../shared/errors/application-errors.js';
import { isInside, samePath } from '../../../shared/domain/file-paths.js';
import { ROOT_FOLDER_REPOSITORY, type RootFolderRepository } from '../../inventory/application/ports.js';
import { compareImport, dateInFileName } from '../domain/offer-control-record.js';
import {
  OFFER_CONTROL_FILES, OFFER_CONTROL_READER, OFFER_CONTROL_REPOSITORY, type OfferControlFiles, type OfferControlRepository,
  type OfferControlWorkbookReader,
} from './ports.js';

/**
 * Importa o arquivo indicado (ou o mais recente da pasta de templates), só para leitura. Registros com a mesma
 * chave são atualizados; os que não aparecem mais ficam marcados como ausentes.
 */
@Injectable()
export class ImportOfferControl {
  constructor(
    @Inject(OFFER_CONTROL_REPOSITORY) private readonly repository: OfferControlRepository,
    @Inject(OFFER_CONTROL_READER) private readonly reader: OfferControlWorkbookReader,
    @Inject(OFFER_CONTROL_FILES) private readonly files: OfferControlFiles,
    @Inject(ROOT_FOLDER_REPOSITORY) private readonly rootFolders: RootFolderRepository,
    @Inject(APP_CONFIG) private readonly config: Pick<AppConfig, 'templatesDir'>,
  ) {}

  /** Versões do Controle de Ofertas na pasta de templates, da mais recente para a mais antiga. */
  availableFiles(): { name: string; path: string; nameDate: string | null }[] {
    const dir = this.config.templatesDir;
    return this.files.list(dir).map((name) => ({ name, path: path.join(dir, name), nameDate: dateInFileName(name) }))
      .sort((a, b) => (b.nameDate ?? '').localeCompare(a.nameDate ?? '') || b.name.localeCompare(a.name));
  }

  async execute(requestedPath?: string) {
    const target = requestedPath?.trim() || this.availableFiles()[0]?.path;
    if (!target) throw new InvalidInputError(`Nenhum Controle de Ofertas encontrado em ${this.config.templatesDir}; informe o caminho do arquivo.`);
    if (!path.isAbsolute(target)) throw new InvalidInputError('Informe o caminho absoluto do arquivo.');
    await this.assertAllowedFolder(target);
    const file = this.files.read(target);
    if (!file) throw new InvalidInputError(`O arquivo ${target} não existe.`);
    const name = path.basename(target);
    let parsed;
    try { parsed = this.reader.read(file.content, name); } catch (e) { throw new InvalidInputError((e as Error).message); }
    const after = this.files.stat(target);
    if (!after || after.modifiedAt.getTime() !== file.modifiedAt.getTime() || after.size !== file.size) {
      throw new InvalidInputError('O arquivo mudou durante a leitura; importe de novo.');
    }
    const counts = compareImport(await this.repository.existing(), parsed.records);
    const { importId, missing } = await this.repository.save({
      fileName: name, filePath: target, fileSize: file.size, fileModifiedAt: file.modifiedAt, fileHash: file.sha256, nameDate: dateInFileName(name),
      records: parsed.records.length, ...counts, columns: parsed.columns, repeatedHeaders: parsed.repeatedHeaders,
    }, parsed.records);
    return {
      import: { id: importId, fileName: name, records: parsed.records.length, ...counts, missing },
      columns: parsed.columns, headerRow: parsed.headerRow, repeatedHeaders: parsed.repeatedHeaders,
    };
  }

  /** Só lê arquivos da pasta de templates ou de uma pasta raiz registrada (montadas como somente leitura). */
  private async assertAllowedFolder(target: string): Promise<void> {
    const abs = path.resolve(target);
    const allowed = [this.config.templatesDir, ...(await this.rootFolders.paths())].some((p) => isInside(p, abs) && !samePath(p, abs));
    if (!allowed) throw new InvalidInputError(`O arquivo precisa estar na pasta de templates (${this.config.templatesDir}) ou numa pasta raiz registrada.`);
  }
}
