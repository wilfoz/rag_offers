// Marcação dos templates de proposta: onde estão os "XXXX" e os valores de exemplo dos originais e qual marcador
// nomeado os substitui na cópia (decisão de 01/12/2026). Aplicada pelo comando `npm run mark-templates`.

export type TemplateKind = 'PT' | 'PC';

export interface MarkRule {
  docs: TemplateKind[];
  /** Texto do parágrafo (sem espaços nas pontas) em que a regra vale. */
  paragraph: RegExp;
  find: string | RegExp;
  value: string;
  /** Só dentro da tabela de características (PT). */
  inCharacteristics?: boolean;
}

export const TEMPLATE_FILES: Record<TemplateKind, { original: string; marked: string }> = {
  PT: { original: '20XX-XXX-LT-CLIENTE-PROJETO-PT-R0.docx', marked: 'marcadores/20XX-XXX-LT-CLIENTE-PROJETO-PT-R0 (marcadores).docx' },
  PC: { original: '20XX-XXX-LT-CLIENTE-PROJETO-PC-R0.docx', marked: 'marcadores/20XX-XXX-LT-CLIENTE-PROJETO-PC-R0 (marcadores).docx' },
};

const BOTH: TemplateKind[] = ['PT', 'PC'];

export const MARK_RULES: MarkRule[] = [
  // Carimbo do documento.
  { docs: BOTH, paragraph: /^00$/, find: '00', value: '{{revision}}' },
  { docs: BOTH, paragraph: /^XX\/XX\/2026$/, find: 'XX/XX/2026', value: '{{issue_date}}' },
  { docs: BOTH, paragraph: /^XXX$/, find: 'XXX', value: '{{elaborated_by}}' },
  { docs: BOTH, paragraph: /^PROJETO - X+$/, find: /PROJETO - X+/, value: '{{project}}' },
  { docs: BOTH, paragraph: /^X{7}$/, find: /X{7}/, value: '{{client}}' },
  { docs: BOTH, paragraph: /^\d{4} - XXX$/, find: /\d{4} - XXX/, value: '{{opportunity_code}}' },
  { docs: BOTH, paragraph: /^20XX-XXX-LT/, find: /20XX-XXX-LT[–-](\[PROJETO\]|X+)-P[TC]/, value: '{{document_number}}' },
  // Carta de apresentação.
  { docs: BOTH, paragraph: /Rio de Janeiro, XX de [Xx]+ de 2026$/, find: /XX de [Xx]+ de 2026/, value: '{{issue_date_long}}' },
  { docs: BOTH, paragraph: /^(X{6}|X{8})$/, find: /X{6,8}/, value: '{{recipient}}' },
  { docs: BOTH, paragraph: /^Ref\.:/, find: /X+ – Projeto X+/, value: '{{reference}} – Projeto {{project}}' },
  { docs: BOTH, paragraph: /20XX-XXX-.*-PT-R0/, find: /20XX-XXX-(LT|XXX)-X+-PT-R0/, value: '{{proposal_number_pt}}' },
  { docs: ['PC'], paragraph: /20XX-XXX-.*-PC-R0/, find: /20XX-XXX-(LT|XXX)-X+-PC-R0/, value: '{{proposal_number_pc}}' },
  // Introdução e escopo.
  { docs: BOTH, paragraph: /Projeto XXXXXX, localizado/, find: 'Projeto XXXXXX, localizado no estado XXXX, município de XXXXXX', value: 'Projeto {{project}}, localizado no estado {{states}}, município de {{municipalities}}' },
  { docs: ['PC'], paragraph: /Rede de Média Tensão/, find: 'Rede de Média Tensão/ BOP Civil / BOP Elétrico / Subestações / Linha de Transmissão', value: 'Linha de Transmissão' },
  { docs: ['PC'], paragraph: /^Inserir descrição geral do empreendimento/, find: /Inserir descrição geral do empreendimento[\s\S]*/, value: '{{project_description}}' },
  { docs: ['PT'], paragraph: /^LT xxxx$/, find: 'LT xxxx', value: '{{lines_list}}' },
  { docs: ['PT'], paragraph: /o projeto LT XXXXXXXXX/, find: 'LT XXXXXXXXX', value: '{{project}}' },
  { docs: ['PC'], paragraph: /^A data base da proposta é xxxxxx de 2026/, find: 'xxxxxx de 2026', value: '{{price_base_date}}' },
  // Tabela de características da linha (PT): valores de exemplo.
  { docs: ['PT'], inCharacteristics: true, paragraph: /^LT X+$/, find: /LT X+/, value: '{{line_name}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^XX km$/, find: 'XX km', value: '{{line_length}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Simples$/, find: 'Simples', value: '{{circuit_type}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^AAAC 650 Liga 1120$/, find: 'AAAC 650 Liga 1120', value: '{{conductor}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^03 \(três\)$/, find: '03 (três)', value: '{{phases}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^02 \(dois\) cabo\(s\)$/, find: '02 (dois) cabo(s)', value: '{{cables_per_phase}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Duplo$/, find: 'Duplo', value: '{{bundle}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Dotterel 176,9$/, find: 'Dotterel 176,9', value: '{{shield_wire}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^OPGW 14,4 \(24FO\)$/, find: 'OPGW 14,4 (24FO)', value: '{{opgw}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Vidro 120 kN/, find: /Vidro 120 kN \(Escoamento 390 mm\)\s*/, value: '{{insulator}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Simples tipos/, find: /Simples tipos “I” e “J”/, value: '{{suspension_strings}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Dupla$/, find: 'Dupla', value: '{{dead_end_strings}}' },
  { docs: ['PT'], inCharacteristics: true, paragraph: /^Estaiada e Autoportante/, find: /Estaiada e Autoportante\s*/, value: '{{structures}}' },
];

/** Tabela de preços da PC: a linha "LT" (repetida por linha de transmissão) e a linha TOTAL. */
export const PRICE_TABLE = {
  marker: 'com REIDI',
  lineRow: { first: 'LT', cells: ['{{price_line_name}}', '{{price_with_reidi}}', '{{price_without_reidi}}'] },
  totalRow: { first: 'TOTAL', cells: [null, '{{total_with_reidi}}', '{{total_without_reidi}}'] },
} as const;

/** A tabela de características é a que contém este texto. */
export const CHARACTERISTICS_MARKER = 'Extensão aproximada';
