SET client_encoding = 'UTF8';
-- A transação pertence ao migrador, que registra a versão atomicamente.

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public' AND t.typname = 'substatus_pos_conclusao_enum'
    ) THEN
        CREATE TYPE public.substatus_pos_conclusao_enum AS ENUM
            ('Assistencia', 'AssistenciaConcluida');
    END IF;
    -- Bases que rodaram a primeira versão desta migration ficam com os nomes do frontend.
    IF EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'public.substatus_pos_conclusao_enum'::regtype
               AND enumlabel = 'AssistenciaTecnica') THEN
        ALTER TYPE public.substatus_pos_conclusao_enum RENAME VALUE 'AssistenciaTecnica' TO 'Assistencia';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'public.substatus_pos_conclusao_enum'::regtype
               AND enumlabel = 'AssistenciaTecnicaConcluida') THEN
        ALTER TYPE public.substatus_pos_conclusao_enum RENAME VALUE 'AssistenciaTecnicaConcluida' TO 'AssistenciaConcluida';
    END IF;
END;
$migration$;

-- Linha do tempo do pós-obra; o valor novo não é usado nesta transação.
ALTER TYPE public.tipo_acao_historico_enum ADD VALUE IF NOT EXISTS 'MudancaSubStatus';

ALTER TABLE public.obra ADD COLUMN IF NOT EXISTS
    substatus_pos_conclusao public.substatus_pos_conclusao_enum NULL;

UPDATE public.obra
SET status = 'Concluido', substatus_pos_conclusao = 'Assistencia'
WHERE status = 'Assistencia';

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.obra'::regclass
          AND conname = 'ck_obra_substatus_pos_conclusao'
    ) THEN
        ALTER TABLE public.obra ADD CONSTRAINT ck_obra_substatus_pos_conclusao
            CHECK (substatus_pos_conclusao IS NULL OR status = 'Concluido');
    END IF;
END;
$migration$;

CREATE INDEX IF NOT EXISTS idx_obra_ativas_substatus ON public.obra(substatus_pos_conclusao)
    WHERE excluida_em IS NULL AND substatus_pos_conclusao IS NOT NULL;

ALTER TABLE public.equipe_integrante DROP CONSTRAINT IF EXISTS ex_instalador_periodo;
ALTER TABLE public.programacao_obra DROP CONSTRAINT IF EXISTS ex_programacao_equipe_periodo;

CREATE INDEX IF NOT EXISTS idx_equipe_integrante_usuario_periodo ON public.equipe_integrante
    USING gist (id_usuario, daterange(data_entrada, data_saida, '[]')) WHERE (reserva_agenda);
