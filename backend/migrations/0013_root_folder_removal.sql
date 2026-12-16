-- Remoção de pasta raiz (add-root-folder-management): a pasta removida sai das listas e do inventário, mas os dados
-- gerados para ela ficam guardados até o usuário pedir para apagá-los.
ALTER TABLE root_folder ADD COLUMN removed_at timestamptz;
