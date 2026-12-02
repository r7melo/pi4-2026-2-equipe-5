SET client_encoding = 'UTF8';
-- A transação pertence ao migrador (ou ao psql -1).
ALTER TABLE public.pagamento ALTER COLUMN data_confirmacao DROP NOT NULL;
-- Preserva a coluna e manutencao_id_equipe_fkey para o fallback da API.
ALTER TABLE public.manutencao ALTER COLUMN id_equipe DROP NOT NULL;

UPDATE public.obra
SET categoria = 'Comercial'
WHERE categoria IS NOT NULL AND categoria NOT IN ('Residencial', 'Comercial');

DO $ajustes$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.obra'::regclass AND conname = 'ck_obra_categoria'
    ) THEN
        ALTER TABLE public.obra ADD CONSTRAINT ck_obra_categoria
            CHECK (categoria IS NULL OR categoria = 'Residencial' OR categoria = 'Comercial');
    END IF;
END;
$ajustes$;

-- Remove somente leitores sem vínculos; mantém todo histórico e referência.
DELETE FROM public.usuario AS u
USING public.perfil_acesso AS p
WHERE u.id_perfil = p.id AND p.nome_perfil = 'VisualizadorLeitor'
  AND NOT EXISTS (SELECT 1 FROM public.audit_log r WHERE r.id_usuario = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.historico_obra r WHERE r.id_usuario = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.comentario r WHERE r.id_usuario = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.cronograma_compartilhado r WHERE r.id_usuario = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.equipe_instalador r WHERE r.id_usuario = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.equipe r WHERE r.id_responsavel = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.equipe_integrante r WHERE r.id_usuario = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.token_redefinicao_senha r WHERE r.id_usuario = u.id);


UPDATE public.usuario AS u
SET ativo = FALSE
FROM public.perfil_acesso AS p
WHERE u.id_perfil = p.id AND p.nome_perfil = 'VisualizadorLeitor' AND u.ativo;

-- Identifica a fixture pelo documento e preserva e-mails já cadastrados.
UPDATE public.cliente AS c
SET email = seed.email
FROM (VALUES
    ('12345678000195', 'contato.redealfa@example.com'),
    ('12345678000276', 'contato.metalurgicaramos@example.com'),
    ('12345678000357', 'contato.vistaverde@example.com'),
    ('12345678000438', 'contato.santamaria@example.com'),
    ('12345678000519', 'contato.saolucas@example.com'),
    ('12345678000608', 'contato.solardasflores@example.com'),
    ('12345678000780', 'contato.postoalvorada@example.com'),
    ('12345678000861', 'contato.granjasilva@example.com'),
    ('12345678000942', 'contato.dompedroii@example.com'),
    ('12345678001086', 'contato.belavista@example.com')
) AS seed(cpf_cnpj, email)
WHERE c.cpf_cnpj = seed.cpf_cnpj AND c.email IS NULL;
