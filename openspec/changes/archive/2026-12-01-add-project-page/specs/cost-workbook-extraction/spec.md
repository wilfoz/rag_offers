## ADDED Requirements

### Requirement: Condições e responsabilidades
O sistema MUST extrair da aba Info&Cond a matriz de condições da oferta: para cada item, o grupo (engenharia, suprimentos, construção, meio ambiente, servidões, impostos), o responsável (cliente ou contratada), se o cliente aceita faturamento direto e o risco de câmbio, cada valor com a célula de origem, lidos por rótulo.

#### Scenario: Estruturas fornecidas pelo cliente
- **WHEN** a linha "Estructura metálica" do grupo SUMINISTROS tem responsável `CLIENTE`
- **THEN** a extração registra o item no grupo de suprimentos com responsável cliente e a célula de origem

#### Scenario: Matriz ausente
- **WHEN** a aba Info&Cond não tem o rótulo `RESPONSABLE`
- **THEN** a extração registra a ausência da matriz como inconsistência e as demais abas seguem extraídas
