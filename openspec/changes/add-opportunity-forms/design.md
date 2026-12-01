# Design

## Context

As fichas FI.ELN.GEN-06.06 são documentos Word em espanhol, organizados em tabelas: uma célula com o rótulo (`NOMBRE PROYECTO:`, `CLIENTE:`, `Plazo de Ejecución:`…) e, ao lado, a célula do valor, que no formulário em branco traz um texto-guia (`EPC/Subcontrato/O&M`, `__/__/____`, `SI/NO`). A 06.06B e a 06.06C têm a mesma tabela de riscos contratuais (28 linhas: `Entrada en vigor`, `Forma de pago`, `Penalizaciones`, `Garantía`, `Avales`, `Fuerza mayor`…), com as colunas `Riesgo`, `Nivel` e `Aspecto valorado`; o nível segue o Anexo 1 do próprio formulário.

Levantamento nas pastas das pilotos (01/12/2026):
- 06.06A Rev.01 e 06.06C Rev.03 em branco, com o mesmo texto na Lote 04 e na ENGIE; copiadas para `templates/fichas/`.
- 06.06B Rev.03 em branco não existe: a cópia com nome genérico na pasta da Lote 04 está preenchida com dados da ENGIE Asa Branca, e as da ENGIE estão preenchidas. Decisão do orçamentista: a equipe fornece a B em branco, que entra em `templates/fichas/`; até lá, a B aparece como "template não disponível".

A base já tem, com a fonte: os campos da página do projeto (cliente, empreendimento, estados, prazo, adiantamento, forma de pagamento, multas, garantias, data de recebimento do RFP e de entrega da proposta), o Controle de Ofertas (data de entrega, valor estimado, situação), a planilha vigente (linhas e extensão em `Datos`, venda total em `RT`, margem em `BDI`), a matriz de riscos do RFP (`rfp_risk`, com documento e página) e as abas `Risk{n}` (`extraction_risk`, com aba e célula).

## Goals / Non-Goals

**Goals:** gerar as fichas A, B (quando houver template) e C como novos arquivos, com cada valor vindo da base e com a fonte; deixar os campos de julgamento com o texto-guia do formulário e listá-los; propor os riscos das tabelas da B e da C a partir da matriz do RFP e das abas `Risk{n}`, cada um com a fonte; tela Fichas.

**Non-Goals:** nível do risco (julgamento da equipe pelo Anexo 1); mitigação; assinaturas e aprovações; envio da ficha; tradução dos nomes próprios (cliente, projeto e linhas ficam como na fonte).

## Decisions

### Templates e mapa de campos

`templates/fichas/` guarda as fichas em branco, com o nome original. O mapa (`backend/src/modules/opportunity-forms/domain/form-map.ts`) declara, por ficha, cada campo: rótulo (comparado sem acento, caixa ou espaços, pelo começo do texto da célula), posição da célula do valor em relação ao rótulo (a seguinte, por padrão), chave e tipo: `data` (valor da base, com fonte) ou `manual` (julgamento). O preenchimento troca o texto da célula de valor, mantendo a formatação do primeiro trecho; campo `data` sem valor fica com o texto-guia e entra na lista de pendências com o motivo; campo `manual` fica com o texto-guia e entra na lista "preenchimento manual".

| Ficha | Campos com dado (fonte) |
|---|---|
| A | Nombre proyecto e Cliente (página do projeto); País (Brasil e estados da página); Fecha de entrada (recebimento do RFP, página); Fecha presentación (entrega no Controle de Ofertas ou na página); Alcance (linhas e extensão de `Datos`); Plazo de ejecución, % Anticipo / Forma de pago e Penalizaciones (página); Presupuesto aprox. (valor estimado do Controle de Ofertas) |
| B | Os da A que existem na B; Venta total (venda "TOTAL EPC" de `RT`) e Margen bruto (margem bruta da aba `BDI`); tabela de riscos |
| C | Nombre proyecto, Código (pasta), Alcance, Cliente, País, Fecha de presentación, Importe del Contrato (venda "TOTAL EPC" de `RT`), Plazo de ejecución; tabela de riscos |

Os demais campos (tipo de processo, relação com o cliente, compliance, sócio, competência, equipe, assinaturas, nível de cada risco) são `manual`.

Datas em `dd/mm/aaaa`; valores em reais com a moeda (`BRL [valor omitido]`). As funções de edição de DOCX (`DocxPackage`, `ooxml`) passam de `proposal-assembly/infrastructure` para `shared/infrastructure/docx`, usadas pelos dois módulos.

### Riscos propostos

Tarefa `propose_form_risks` da camada de modelos (Anthropic `claude-opus-5-5`, esforço `medium`), na fila. Entrada: as 28 linhas da tabela de riscos (rótulo e pergunta-guia), os riscos da última análise do RFP do escopo (identificador, texto, responsável, limite, documento e página) e as linhas das abas `Risk{n}` da planilha vigente (identificador, categoria, nome, situação, consideração, avaliação, aba e célula). Saída: para cada linha da tabela, os identificadores que se aplicam e um resumo em espanhol. Identificadores inexistentes e linhas fora da tabela são descartados; linha sem identificador válido não é proposta. Cada risco proposto guarda as fontes (documento e página, ou aba e célula).

Na ficha, a coluna `Aspecto valorado` recebe o resumo seguido de "Fuente: …" com cada origem; `Nivel` fica em branco. O orçamentista pode descartar uma proposta na tela; as descartadas não entram na ficha.

### Disponibilidade da 06.06C

A C (negociação de contrato) só é gerada quando o Controle de Ofertas registra a oferta como ganha; antes disso, a tela explica e o pedido é recusado (decisão do protótipo).

### Gravação

Pasta de saída (`OUTPUT_DIR`), subpasta escolhida pelo usuário (padrão `{pasta da oportunidade}/Fichas`), criação exclusiva como na montagem da proposta. Nome: `FI.ELN.GEN-06.06{A|B|C} {código} {projeto}.docx`. Tabela `opportunity_form` (oportunidade, escopo, ficha, pasta, arquivo, campos com fonte, manuais e pendentes, data) e `form_risk_run` / `form_risk` para as propostas de risco.

### Rotas e tela

`GET /opportunities/:id/forms?scope=` (templates disponíveis, campos de cada ficha com fonte, riscos propostos, fichas geradas, se a C está liberada), `POST /opportunities/:id/forms/risks` (fila `propose_form_risks`), `PUT /form-risks/:id` (descartar ou restaurar), `POST /opportunities/:id/forms` (`{scope, form, folder}`), `GET /opportunity-forms/:id/file`. Tela `/opportunities/:id/forms` conforme o protótipo complementar: abas A, B e C, campos com o painel de origem, campos manuais marcados, riscos propostos com a origem e o botão "Gerar ficha (.docx)".

## Risks / Trade-offs

- Rótulo alterado numa revisão do formulário → o campo não é encontrado e entra na lista de pendências ("rótulo não encontrado na ficha"); o mapa é ajustado.
- Riscos do RFP em português e ficha em espanhol → o resumo é escrito em espanhol pelo modelo; a fonte aponta o trecho original.
- Abas `Risk{n}` copiadas de outra oportunidade (a da ENGIE cita "celeo") → a ficha mostra a fonte; a conferência é da equipe.
- B sem template → a tela informa; o mapa da B é declarado e testado quando o template chegar.
