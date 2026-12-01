// Pacote DOCX em memória: lê e grava as partes de texto (documento, cabeçalhos e rodapés) sem tocar nas demais.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export class DocxPackage {
  private constructor(private readonly files: Record<string, Uint8Array>) {}

  static open(bytes: Uint8Array): DocxPackage {
    const files = unzipSync(bytes);
    if (!files['word/document.xml']) throw new Error('Arquivo sem word/document.xml: não é um DOCX');
    return new DocxPackage(files);
  }

  /** Partes de texto: corpo, cabeçalhos e rodapés. */
  textParts(): string[] {
    return Object.keys(this.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n)).sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b)));
  }

  read(name: string): string { return strFromU8(this.files[name]); }
  write(name: string, xml: string): void { this.files[name] = strToU8(xml); }

  /** Aplica uma transformação a cada parte de texto. */
  transform(fn: (xml: string, part: string) => string): void {
    for (const p of this.textParts()) this.write(p, fn(this.read(p), p));
  }

  toBytes(): Uint8Array {
    const z: Zippable = {};
    for (const [n, b] of Object.entries(this.files)) z[n] = [b, { level: /\.(png|jpe?g|gif|emf|wmf)$/i.test(n) ? 0 : 6 }];
    return zipSync(z);
  }
}
