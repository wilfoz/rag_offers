import fs from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { extractCostWorkbook, loadExtractionMap, type ExtractionMap, type WorkbookExtraction } from '@rag-ofertas/spreadsheets';
import type { FileStat, FileStatReader, WorkbookExtractor } from '../application/ports.js';

/** Extração pela biblioteca de planilhas, com o mapa versionado do pacote. */
@Injectable()
export class SpreadsheetWorkbookExtractor implements WorkbookExtractor {
  private map: ExtractionMap | null = null;

  private loadMap(): ExtractionMap {
    this.map ??= loadExtractionMap();
    return this.map;
  }

  mapVersion(): string {
    return this.loadMap().version;
  }

  extract(absolutePath: string, folder: { client: string | null; code: string | null; category: string }): WorkbookExtraction {
    return extractCostWorkbook(absolutePath, { map: this.loadMap(), folder });
  }
}

@Injectable()
export class FsFileStatReader implements FileStatReader {
  async stat(absolutePath: string): Promise<FileStat> {
    const st = await fs.stat(absolutePath);
    return { size: st.size, modifiedAt: st.mtime };
  }
}
