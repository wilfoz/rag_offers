import { describe, expect, it } from 'vitest';
import { analysisScope, DEFAULT_LIMITS } from '../../../src/modules/documents/domain/analysis-scope.js';
import { chunkUnits, sheetUnits } from '../../../src/modules/documents/domain/chunking.js';
import { classifyByRule, kindFromSection, subtypeOf } from '../../../src/modules/documents/domain/document-kind.js';
import { resolveDuplicates } from '../../../src/modules/documents/domain/duplicates.js';
import { effectivePath } from '../../../src/modules/documents/domain/effective-path.js';
import { detectLanguage } from '../../../src/modules/documents/domain/language.js';
import { currentMembers, familyKey, revisionFromName } from '../../../src/modules/documents/domain/revision-family.js';
import { haversineKm, parseKml } from '../../../src/modules/documents/domain/route.js';

describe('classificação', () => {
  it('Termo de Referência em Documentos do Cliente: cliente, subtipo termo de referência', () => {
    expect(classifyByRule({ section: 'Documentos do Cliente', name: 'Anexo II - Termo de Referência.pdf' })).toEqual({ kind: 'client', subtype: 'terms_of_reference' });
  });

  it('título do documento decide o subtipo quando o nome não diz', () => {
    expect(classifyByRule({ section: 'Documentos do Cliente', name: 'Anexo II.pdf', title: 'TERMO DE REFERÊNCIA PARA CONTRATAÇÃO' }).subtype).toBe('terms_of_reference');
  });

  it('seções das pastas-piloto', () => {
    expect(kindFromSection('Documentos do Cliente')).toBe('client');
    expect(kindFromSection('Estudo de Custo')).toBe('cost');
    expect(kindFromSection('Cotações')).toBe('supplier');
    expect(kindFromSection('Documentos da Proposta')).toBe('proposal');
    expect(kindFromSection('Proposta Entregue')).toBe('proposal');
    expect(kindFromSection('Contrato')).toBe('contract');
    expect(kindFromSection('Ficha de Projeto')).toBe('internal');
    expect(kindFromSection('Apresentação')).toBe('internal');
    expect(kindFromSection('Referências')).toBe('internal');
    expect(kindFromSection('Outra coisa')).toBeNull();
  });

  it('proposta técnica e comercial pelo padrão do nome', () => {
    expect(subtypeOf('2026-050-LT-ENGIE-ASABRANCA-PT-R2.docx')).toBe('technical_proposal');
    expect(subtypeOf('2026-050-LT-ENGIE-ASABRANCA-PC-R0.docx')).toBe('commercial_proposal');
  });

  it('códigos de desenho com -ET- não são especificação técnica; a pasta "ET" é', () => {
    expect(subtypeOf('ABLT-GELT-ET-M-ESDE-0139-00.PDF')).toBeNull();
    expect(subtypeOf('ET Construção de LT.pdf')).toBe('technical_specification');
    expect(subtypeOf('Anexo_2-05_Lote_05.pdf', '', ['02 - 06.04.2026', '1 - ET'])).toBe('technical_specification');
    expect(subtypeOf('ABLT-0005-01.pdf', '', ['11 - Situação', '5. PLANTA E PERFIL'])).toBe('drawing');
  });

  it('"Diretrizes" de requisitos não são traçado; a diretriz da LT é', () => {
    expect(subtypeOf('Capítulo I - Diretrizes de Planejamento e Controle.pdf')).toBeNull();
    expect(subtypeOf('Diretriz da LT 500 kV.kmz')).toBe('route');
  });

  it('sem seção conhecida, alguns subtipos bastam para o tipo', () => {
    expect(classifyByRule({ section: null, name: 'Minuta de Contrato.pdf' }).kind).toBe('contract');
    expect(classifyByRule({ section: null, name: 'arquivo.pdf' }).kind).toBeNull();
  });
});

describe('caminho efetivo', () => {
  it('estudo de leilão: a seção é a de dentro do lote', () => {
    expect(effectivePath('4 - Estudo de Custo/Lote 04/4 - Documentos da Proposta/4.1 - 18.09.2026 R0/x.pdf', 'auction_study'))
      .toEqual({ section: 'Documentos da Proposta', lot: 'Lote 04', folders: ['4.1 - 18.09.2026 R0'] });
  });
  it('proposta comum: primeira pasta sem numeração', () => {
    expect(effectivePath('1- Documentos do Cliente/02 - 06.04.2026/x.pdf', 'proposal')).toEqual({ section: 'Documentos do Cliente', lot: null, folders: ['02 - 06.04.2026'] });
  });
});

describe('revisões', () => {
  it('lê a revisão do nome', () => {
    expect(revisionFromName('PT-R2.pdf')).toBe('R2');
    expect(revisionFromName('Memorial Rev.1.docx')).toBe('R1');
    expect(revisionFromName('Relatorio.pdf')).toBeNull();
  });

  it('PT-R0 e PT-R2 são da mesma família, e a R2 é a vigente', () => {
    const a = familyKey('proposal', null, '2026-050-LT-ENGIE-PT-R0.docx');
    const b = familyKey('proposal', null, '2026-050-LT-ENGIE-PT-R2.pdf');
    expect(a).toBe(b);
    const current = currentMembers([
      { id: '1', revision: 'R0', deliveryDate: '2026-04-10', modifiedAt: new Date('2026-04-10') },
      { id: '2', revision: 'R2', deliveryDate: '2026-06-03', modifiedAt: new Date('2026-06-03') },
    ]);
    expect([...current]).toEqual(['2']);
  });

  it('sem revisão, vale a remessa mais recente', () => {
    const current = currentMembers([
      { id: '1', revision: null, deliveryDate: '2026-03-25', modifiedAt: new Date('2026-03-25') },
      { id: '2', revision: null, deliveryDate: '2026-04-06', modifiedAt: new Date('2026-03-01') },
    ]);
    expect([...current]).toEqual(['2']);
  });

  it('famílias de lotes diferentes não se misturam', () => {
    expect(familyKey('proposal', 'Lote 02', 'PT-R0.pdf')).not.toBe(familyKey('proposal', 'Lote 04', 'PT-R0.pdf'));
  });
});

describe('duplicidade', () => {
  it('mesmo PDF em Documentos da Proposta e Proposta Entregue: um documento, marcado como entregue', () => {
    const d = resolveDuplicates([
      { id: '10', hash: 'h', section: 'Documentos da Proposta', parentId: null },
      { id: '11', hash: 'h', section: 'Proposta Entregue', parentId: null },
      { id: '12', hash: 'x', section: 'Documentos da Proposta', parentId: null },
    ]);
    expect(d.get('10')).toEqual({ duplicateOf: '11', delivered: false });
    expect(d.get('11')).toEqual({ duplicateOf: null, delivered: true });
    expect(d.get('12')).toEqual({ duplicateOf: null, delivered: false });
  });

  it('cópias idênticas em outras seções: o mais antigo é a referência', () => {
    const d = resolveDuplicates([
      { id: '5', hash: 'h', section: 'Documentos do Cliente', parentId: null },
      { id: '3', hash: 'h', section: 'Estudo de Custo', parentId: null },
    ]);
    expect(d.get('5')!.duplicateOf).toBe('3');
    expect(d.get('3')!.duplicateOf).toBeNull();
  });
});

describe('trechos', () => {
  it('não atravessam páginas e guardam a origem', () => {
    const long = 'Cláusula de prazo. '.repeat(150);
    const chunks = chunkUnits([{ text: long, page: 3, locator: 'página 3' }, { text: 'Prazo de execução: 18 meses a partir da ordem de serviço.', page: 4, locator: 'página 4' }]);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.content.length <= 1200)).toBe(true);
    expect(chunks.filter((c) => c.page === 4)).toHaveLength(1);
    expect(chunks.at(-1)!.locator).toBe('página 4');
    expect(chunks.map((c) => c.position)).toEqual(chunks.map((_, i) => i));
  });

  it('caracteres de controle (o nulo, por exemplo) saem do texto', () => {
    const [c] = chunkUnits([{ text: 'Amortecedor\u0000 tipo stockbridge\u0007 para cabo condutor', locator: 'linhas 1 a 1' }]);
    expect(c.content).toBe('Amortecedor tipo stockbridge para cabo condutor');
  });

  it('blocos de linhas de planilha com o intervalo de linhas', () => {
    const units = sheetUnits('Cronograma', Array.from({ length: 100 }, (_, i) => ({ row: i + 2, text: `Atividade ${i} | 30 dias | equipe A` })));
    expect(units[0].locator).toMatch(/^aba Cronograma, linhas 2 a \d+$/);
    expect(units.length).toBeGreaterThan(1);
  });
});

describe('idioma', () => {
  it('português e espanhol', () => {
    expect(detectLanguage('O prazo de execução não será prorrogado. As obrigações da contratada são as seguintes, e também a mobilização.')).toBe('pt');
    expect(detectLanguage('El plazo de ejecución de los servicios será de 18 meses, según las condiciones del contrato y la oferta.')).toBe('es');
    expect(detectLanguage('LT 500 kV')).toBeNull();
  });
});

describe('traçado', () => {
  it('extensão pela fórmula de Haversine e eixo pelo nome', () => {
    expect(haversineKm([-47, -15], [-47, -16])).toBeCloseTo(111.19, 1);
    const kml = `<kml><Document><name>LT Teste</name>
      <Placemark><name>Cabo condutor</name><LineString><coordinates>-47,-15 -47,-17</coordinates></LineString></Placemark>
      <Placemark><name>Structure Centerline Tour</name><LineString><coordinates>-47,-15,0 -47,-16,0</coordinates></LineString></Placemark>
      <Placemark><name>T-01</name><Point><coordinates>-47,-15</coordinates></Point><ExtendedData><SchemaData><SimpleData name="NM_MUN">Iaciara</SimpleData></SchemaData></ExtendedData></Placemark>
      </Document></kml>`;
    const r = parseKml(kml);
    expect(r.name).toBe('LT Teste');
    expect(r.lines).toHaveLength(2);
    expect(r.axis).toMatchObject({ name: 'Structure Centerline Tour', rule: 'name' });
    expect(r.axis!.lengthKm).toBeCloseTo(111.19, 1);
    expect(r.municipalities).toEqual(['Iaciara']);
    expect(r.placemarks.map((p) => p.name)).toEqual(['T-01']);
  });
});

describe('o que é analisado', () => {
  it('formatos, imagens, DWG e limite de tamanho', () => {
    expect(analysisScope({ extension: 'pdf', size: 1000 })).toEqual({ analyze: true, extractor: 'pdf' });
    expect(analysisScope({ extension: 'xlsm', size: 1000 })).toEqual({ analyze: true, extractor: 'spreadsheet' });
    expect(analysisScope({ extension: 'kmz', size: 1000 })).toEqual({ analyze: true, extractor: 'route' });
    expect(analysisScope({ extension: 'jpg', size: 1000 })).toMatchObject({ analyze: false });
    expect(analysisScope({ extension: 'dwg', size: 1000 })).toMatchObject({ analyze: false });
    expect(analysisScope({ extension: 'rar', size: 1000 })).toMatchObject({ analyze: false, reason: expect.stringContaining('RAR') });
    expect(analysisScope({ extension: 'pdf', size: DEFAULT_LIMITS.maxBytes + 1 })).toMatchObject({ analyze: false, reason: expect.stringContaining('acima do limite') });
  });
});
