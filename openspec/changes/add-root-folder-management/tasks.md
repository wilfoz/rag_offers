# Tasks

## 1. Banco e domínio

- [x] 1.1 Migração: coluna `root_folder.removed_at`
- [x] 1.2 Regra de domínio: quem pode ser inventariado, reativado e apagado (pasta removida, nome digitado), com testes

## 2. Backend

- [x] 2.1 Remover: marcar a pasta e as oportunidades, cancelar as tarefas pendentes de inventário e de análise dos arquivos dela (`DELETE /api/root-folders/:id`)
- [x] 2.2 Reativar no registro: caminho de pasta removida reativa e inventaria; sobreposição só com pastas ativas
- [x] 2.3 Inventário recusa pasta removida, inclusive ao gravar um inventário que estava em execução; Controle de Ofertas só de pastas ativas
- [x] 2.4 Apagar dados (`POST /api/root-folders/:id/purge`): só pasta removida, nome conferido, escolhas de planilha vigente apagadas antes da cascata
- [x] 2.5 Lista de pastas com `removedAt`; navegador marca pasta removida
- [x] 2.6 Testes com banco: remover, reativar sem reanalisar, recusas e apagar dados

## 3. Tela

- [x] 3.1 Diálogo "Pastas de propostas": lista de ativas e removidas, "Adicionar pasta" com o navegador e "Voltar"
- [x] 3.2 Remover, Reativar e Apagar dados com confirmação na linha (Apagar dados pelo nome da pasta)
- [x] 3.3 Página Oportunidades: botão do diálogo e seção de pastas só com as ativas; corrigir o espaço sobrando no texto de ajuda do navegador

## 4. Verificação

- [ ] 4.1 Conferir no app: remover e reativar `BRA-2026` sem reanálise; apagar dados de uma pasta de teste
