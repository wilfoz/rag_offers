# RAG-OFERTAS

Agente especialista em ofertas e orçamentos de construção de linhas de transmissão. Analisa propostas realizadas e a documentação dos clientes para apoiar a elaboração de novas propostas, seguindo os exemplos e planilhas das propostas já feitas. Usuários: orçamentistas.

## Onde está cada coisa

| Caminho | Conteúdo |
|---|---|
| `docs/levantamento-requisitos.md` | Escopo, decisões, workflow de 10 passos, requisitos, pendências |
| `docs/mapeamento-calculo-lt.md` | Estrutura da planilha de custo "Calculo LT" e origem dos indicadores |
| `docs/mapeamento-templates-e-controle.md` | Templates de PT e PC e Controle de Ofertas |
| `docs/mapeamento-base-json.md` | Estrutura da base de KPIs `BASE/base.json` e comparação com as planilhas |
| `docs/analise-dashboard-existente.md` | Análise do painel atual `lt-ofertas-dashboard`, de onde vem o extrator reaproveitado |
| `docs/extracao-planilha-custo.md` | Como a planilha de custo é extraída, medições, comparação com o `base.json`, descarte da base e perguntas em aberto |
| `docs/prototipo-telas.md` | Descrição das telas do protótipo, do sistema de design e do que o protótipo não cobre |
| `docs/cotacoes-fornecedores.md` | Cotações de fornecedores: amostras, funcionamento e conferência com a equalização da equipe |
| `docs/roteiro-de-mudancas.md` | Ordem das mudanças planejadas |
| `openspec/` | Especificações (`specs/`) e mudanças (`changes/`) |
| `BASE/` | Base de KPIs existente (`base.json`); usada só para a carga inicial e depois descartada; não alterar |
| `.claude/skills/` | Skills de fontes oficiais; origem em `.claude/skills/FONTES.md` |
| `templates/` | Templates de proposta (`20XX-XXX-LT-CLIENTE-PROJETO-PT-R0.docx`, `...-PC-R0.docx`), cópias marcadas (`marcadores/`), fichas em branco (`fichas/`) e Controle de Ofertas (`FI.BRA.GER-06.01B - CONTROLE DE OFERTAS - *.xlsx`). Só na máquina, fora do git: têm contatos e valores reais |
| `Prototipagem/` | Protótipo das telas e sistema de design Broadsheet; referência visual da aplicação, não alterar |
| `backend/` | API NestJS (ESM) e processo trabalhador, em camadas por módulo (`src/modules/<módulo>/{domain,application,infrastructure,presentation}`); comandos de linha de comando em `src/cli/`; migrações SQL em `backend/migrations/`; regras de dependência verificadas em `test/architecture/` (métricas com `npm run architecture-metrics -w backend`) |
| `frontend/` | Aplicação Angular (`src/app/{core,features,shared}`); `src/styles/broadsheet.css` é cópia gerada da folha do protótipo |
| `packages/spreadsheets/` | Biblioteca de planilhas: `src/lib` copiada do `lt-ofertas-dashboard`, sem edição (origem em `ORIGEM.md`); `src/extraction` é a extração nova, pelo mapa `maps/calculo-lt.json` |
| `data/` | Arquivos gerados (`data/saida`), valores de controle das pilotos (`pilot-control-values.json`) e a cópia de teste `data/propostas`, sem uso no fluxo normal; fora do git |

Propostas (somente leitura): `G:\.shortcut-targets-by-id\1ChVJIaInitLfD6fJfUcG-UM2FMiCySeO\BRA-2026`, alcançada no app por `G:\Meu Drive` e o atalho `BRA-2026`.

Oportunidades-piloto: `2026-050 - LT - ENGIE - Asa Branca`, e em `004-2026` o Lote 04 (Celeo) e o Lote 02 (Axia).

## Como trabalhar

1. **Especificação antes de código.** Toda funcionalidade passa por uma mudança OpenSpec (proposal, specs, design quando necessário, tasks). Não implementar nada que não esteja em `openspec/changes/<id>/tasks.md`.
2. Seguir a ordem de `docs/roteiro-de-mudancas.md`. Uma mudança por vez.
3. Ao concluir uma tarefa, marcar a caixa em `tasks.md`. Ao concluir a mudança, verificar e arquivar pelo OpenSpec.
4. Requisito novo ou alterado: criar ou atualizar uma mudança; não editar `openspec/specs/` à mão.
5. Rodar `openspec validate --all` antes de pedir revisão.

Comandos: `/opsx:propose`, `/opsx:apply`, `/opsx:archive`, disponíveis depois de `openspec init --tools claude`; ou as skills `openspec-*`. Todos exigem a CLI `openspec` instalada.

## Regras do domínio

- **Originais são somente leitura.** Nunca alterar, mover ou apagar arquivos existentes nas pastas de propostas.
- **Todo valor tem fonte:** arquivo, aba e célula, ou documento, seção e cláusula. Sem fonte, declarar a lacuna. Nunca estimar preço.
- **Não misturar** oportunidades, clientes ou revisões numa mesma resposta de preço. Usar a revisão vigente, salvo pedido em contrário.
- **Arquivo vigente** de estudo de custo é o indicado pelo orçamentista; não deduzir pelo nome.
- **Planilha de custo:** organizada por linha (LT ou trecho); `CR{n}`, `S{n}`, `H{n}`, `Risk{n}`, `R{n}`, `D{n}` são da linha n; `RT`, `HT`, `DT` são totais. Ler por rótulo, não por endereço fixo. Erro de fórmula não é zero.
- **Identidade da oportunidade** vem da pasta e do Controle de Ofertas, não do cabeçalho da planilha.
- **Decisões humanas:** preço, margem e escolha de fornecedor são do orçamentista. Proposta montada é minuta até ser aprovada.
- **Indicadores:** extensão pela aba `R{n}` (`Datos` para conferência); peso das torres pela aba `Torres`; fundações por torre sem acessos nem limpeza; histograma em quantidade, sem horas; margem é a margem bruta da aba `BDI`, com margem-alvo da planilha ou 16% por padrão.
- **Arquivos gerados** vão para a pasta de destino escolhida pelo usuário, sem sobrescrever.
- **Repositório sem dados reais:** valores de ofertas, margens, preços de fornecedores, templates e fichas da empresa não entram no git; documentação, especificações e testes usam `[valor omitido]` ou valores fictícios.
- **DWG** fora da análise. Descargas atmosféricas fora do escopo climático.
- **Idioma:** responder em português; oferecer tradução para o espanhol quando pedido. As planilhas e as fichas FI.ELN.GEN estão em espanhol.

## Código

- **Código em inglês**, no padrão de mercado: identificadores, nomes de arquivo e de pasta, tabelas e colunas do banco, rotas e JSON da API (camelCase), chaves do mapa de extração e valores enumerados. Comentários, especificações, mudanças OpenSpec, documentação, mensagens de erro e textos da interface ficam em português. Dados não se traduzem: rótulos da planilha (espanhol), situações do Controle de Ofertas, nomes de abas da lista oficial, campos do `base.json` e nomes das pastas de propostas.
- **Clean architecture no backend:** `domain` (entidades e regras puras, sem NestJS, `pg` ou sistema de arquivos), `application` (casos de uso e portas), `infrastructure` (repositórios PostgreSQL, leitor de planilha, sistema de arquivos) e `presentation` (controllers e DTOs). Casos de uso dependem de portas; a ligação fica no `*.module.ts`. Regras de domínio têm testes sem banco.
- Convenções e glossário em `openspec/changes/archive/*-refactor-english-clean-architecture/design.md`.

## Stack

Backend NestJS e frontend Angular, ambos em TypeScript; PostgreSQL com pgvector; fila de tarefas no próprio banco. Banco e tela no Docker; API e trabalhador no Windows (`npm run api` e `npm run worker`), porque o Docker Desktop não lê o `G:`. Modelos da Anthropic, do Gemini e de um terceiro provedor a definir, escolhidos por tarefa; embeddings do Gemini. O LangChain fica restrito ao serviço de modelos do backend: nenhum outro módulo o importa. Chamadas registradas no banco, sem rastreamento externo. A leitura das planilhas parte da biblioteca do `lt-ofertas-dashboard` (`C:\Users\wilerson.rufino\Desktop\DEV\lt-ofertas-dashboard`, somente leitura).

## Interface

As telas seguem o protótipo em `Prototipagem/` (descrito em `docs/prototipo-telas.md`): quatro páginas (Projeto, Dashboard, Cotações, Consulta), cinco telas complementares (Oportunidades, Planilha vigente, Montar proposta, Fichas, Análise do RFP) e um painel de origem que abre ao clicar em qualquer valor. Cores, fontes e espaçamentos vêm das variáveis de `Prototipagem/_ds/*/styles.css`; não usar valores fixos. Os dados e os endereços de célula do protótipo são fictícios.

## Skills

Usar apenas skills de fontes oficiais, registradas em `.claude/skills/FONTES.md`. Para planilhas usar `xlsx`, para Word `docx`, para PDF `pdf`. Não adicionar skill de outra origem sem registrar fonte, commit e licença.

## Glossário espanhol → português

| Planilha | Significado |
|---|---|
| Coste / Venta | Custo / Venda |
| Suministro | Suprimento (materiais) |
| Tendido / Lanzamiento | Lançamento de cabos |
| Engrapado | Grampeação |
| Montaje de torres | Montagem de torres |
| Torre atirantada / autoportante | Estaiada / autoportante |
| Cables de guarda (CG) | Cabos para-raios |
| Cadenas | Cadeias de isoladores |
| Puestas a tierra / Tierras | Aterramento |
| Patios y almacenes | Canteiros e almoxarifados |
| Limpieza de franja / servidumbre | Limpeza da faixa de servidão |
| Suelos / Fundaciones (pila, zapata) | Solos / Fundações (tubulão, sapata) |
| Repuestos | Sobressalentes |
| Desembolsos | Desembolsos (fluxo de caixa) |
| BAI / BDI | Resultado antes / depois de impostos |
