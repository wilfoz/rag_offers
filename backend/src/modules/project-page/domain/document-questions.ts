// Campos da página que só existem nos documentos do cliente: uma pergunta fixa por campo (preenchidos pelo modelo, com citação).

export type SectionId = 'general' | 'engineering' | 'scope' | 'commercial';

export interface DocumentQuestion { key: string; section: SectionId; label: string; question: string }

export const DOCUMENT_QUESTIONS: DocumentQuestion[] = [
  { key: 'municipalities', section: 'general', label: 'Municípios atravessados', question: 'Quais municípios (com a UF) a linha de transmissão atravessa?' },
  { key: 'price_base_date', section: 'general', label: 'Data-base de preços', question: 'Qual é a data-base dos preços da proposta (mês e ano de referência para reajuste)?' },
  { key: 'topography', section: 'engineering', label: 'Topografia', question: 'Quais serviços de topografia são exigidos da contratada (levantamento, perfil, locação de torres) e o que o cliente fornece?' },
  { key: 'exclusions', section: 'scope', label: 'Exclusões citadas nos documentos', question: 'Quais itens, serviços ou fornecimentos estão explicitamente excluídos do escopo da contratada?' },
  { key: 'execution_term', section: 'commercial', label: 'Prazo de execução', question: 'Qual é o prazo de execução das obras ou do contrato?' },
  { key: 'milestones', section: 'commercial', label: 'Marcos contratuais', question: 'Quais são os marcos contratuais (eventos e prazos) da obra?' },
  { key: 'measurement', section: 'commercial', label: 'Medição', question: 'Como é feita a medição dos serviços (critério e periodicidade)?' },
  { key: 'payment', section: 'commercial', label: 'Pagamento', question: 'Quais são as condições de pagamento (prazo após medição ou faturamento, forma de pagamento)?' },
  { key: 'guarantee', section: 'commercial', label: 'Garantia', question: 'Quais garantias contratuais são exigidas da contratada (tipo, percentual e prazo)?' },
  { key: 'penalties', section: 'commercial', label: 'Multas', question: 'Quais são as multas por atraso ou descumprimento e o limite total das multas?' },
  { key: 'advance', section: 'commercial', label: 'Adiantamento', question: 'Há adiantamento ou sinal ao contratado? Qual o percentual e as condições?' },
  { key: 'risks', section: 'commercial', label: 'Riscos', question: 'Quais riscos são atribuídos à contratada (geológico, fundiário, ambiental, cambial, climático)?' },
];

export const FIELD_SYSTEM = `Você ajuda um orçamentista de construção de linhas de transmissão a preencher a ficha de uma proposta a partir dos documentos do cliente.
Responda à pergunta só com o que os trechos numerados dizem. O valor deve ser curto e objetivo (até 3 frases), em português, sem estimar números que não estejam no texto.
Cite em "citations" o número do trecho e uma frase copiada literalmente dele que sustenta o valor. Se os trechos não respondem, devolva found = false.`;
