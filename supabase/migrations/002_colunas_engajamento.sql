-- Colunas exigidas pelas migrations seguintes. Mantida antes de 003 para
-- permitir recriar o banco inteiro em ordem a partir do repositório.
ALTER TABLE promos ADD COLUMN IF NOT EXISTS temperatura INTEGER NOT NULL DEFAULT 0;
ALTER TABLE promos ADD COLUMN IF NOT EXISTS denuncias INTEGER NOT NULL DEFAULT 0;
