# Origem das skills

Regra do projeto: só entram skills de fontes oficiais, copiadas sem alteração, com origem e licença registradas aqui.

| Skill | Fonte oficial | Commit | Data da cópia | Licença |
|---|---|---|---|---|
| `xlsx`, `docx`, `pdf`, `skill-creator` | https://github.com/anthropics/skills (pasta `skills/`) | `e4bb5d960d87126ff3b3a8af1a104b7db67560ba` | 26/11/2026 | Apache 2.0 (`LICENSE.txt` em cada pasta) |
| `openspec`, `openspec-*` (13 skills) | https://github.com/Fission-AI/OpenSpec (pasta `skills/`) | `f1cd852f4edce22b8df9548a4df889172ca8ff25` (versão 2.2.0 no `package.json`) | 26/11/2026 | MIT (`docs/licencas/OpenSpec-LICENSE-MIT.txt`) |

## Para que serve cada uma

- `xlsx`: leitura e geração de planilhas (planilha de custo, planilha de preços, Controle de Ofertas).
- `docx`: leitura e edição de documentos Word (templates de proposta, fichas FI.ELN.GEN-06.06).
- `pdf`: leitura de PDFs (documentos do cliente, cotações).
- `skill-creator`: criação e avaliação de novas skills do projeto.
- `openspec` e `openspec-*`: fluxo de especificação (propor, aplicar, verificar e arquivar mudanças). Exigem a CLI `openspec` instalada.

## Atualização

- Skills do OpenSpec: depois de instalar a CLI, rodar `openspec update` na raiz do projeto. O comando regrava estas skills na versão da CLI instalada.
- Skills da Anthropic: copiar novamente da fonte e atualizar o commit nesta tabela. No Claude Code também é possível instalá-las como plugin: `/plugin marketplace add anthropics/skills`.

## Skills do domínio

Não há skills próprias do projeto. O conhecimento do domínio está em `docs/`. Se a equipe quiser transformá-lo em skills, usar a `skill-creator` e registrar aqui a autoria interna.
