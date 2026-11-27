# Tasks

## 1. Ambiente

- [x] 1.1 Validar a montagem somente leitura da pasta `G:\...\BRA-2026` e da pasta de templates em contêiner no Windows
- [x] 1.2 Criar `docker-compose.yml` com banco PostgreSQL + pgvector, API NestJS, processo trabalhador e frontend Angular
- [x] 1.3 Criar estrutura do backend NestJS, dependências e configuração por variáveis de ambiente (`.env.example`)
- [x] 1.4 Criar o pacote compartilhado com a biblioteca do painel atual (`xlsxlite`, `extract`, `model`, `scan` e testes), registrando a origem
- [x] 1.5 Criar o esqueleto da aplicação Angular com a folha `styles.css` do Broadsheet e os ícones Phosphor servidos localmente
- [x] 1.6 Implementar o cabeçalho, a navegação entre as quatro páginas e a lista de oportunidades
- [x] 1.7 Implementar o componente do painel de origem (planilha, documento, indicador calculado, API externa)
- [x] 1.8 Implementar a tela Oportunidades e, na tela Planilha vigente, a lista de versões do "Calculo LT", a escolha da vigente e a indicação de REIDI, conforme o protótipo complementar (`Prototipagem/RAG Ofertas - telas complementares.html`); a conferência da extração fica em `add-cost-workbook-extraction`
- [x] 1.9 Implementar a fila de tarefas no PostgreSQL e o processo trabalhador
- [x] 1.10 Configurar migrações do banco e testes automatizados

## 2. Modelo de dados

- [x] 2.1 Criar tabelas de pasta raiz, oportunidade, arquivo e histórico de inventário
- [x] 2.2 Criar tabela de arquivo vigente de estudo de custo, com marcação REIDI

## 3. Inventário

- [x] 3.1 Implementar o registro de pasta raiz com validação de acesso
- [x] 3.2 Implementar a leitura dos nomes de pasta (padrão `AAAA-NNN - TIPO - CLIENTE - EMPREENDIMENTO` e estudos de leilão)
- [x] 3.3 Implementar a varredura de arquivos com seção, data de remessa e revisão extraídas do caminho
- [x] 3.4 Implementar a detecção de novos, alterados e removidos
- [x] 3.5 Marcar DWG e arquivos apenas na nuvem com situação própria

## 4. Interface e verificação

- [x] 4.1 Expor comandos ou rotas para registrar pasta, listar oportunidades e indicar o arquivo vigente
- [x] 4.2 Testar com as três oportunidades-piloto e conferir a contagem de arquivos com a pasta real
- [x] 4.3 Repetir o inventário e confirmar que nada é reencaminhado
