SET client_encoding = 'UTF8';
-- A transação pertence ao migrador, que registra a versão atomicamente.

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public' AND t.typname = 'coluna_financeira_enum'
    ) THEN
        CREATE TYPE public.coluna_financeira_enum AS ENUM (
            'ObraAvulsa', 'ObraComPagamentoEntrada',
            'ObraComPagamentoAposInstalacao', 'PagamentoAposInstalacao'
        );
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public' AND t.typname = 'tag_financeira_enum'
    ) THEN
        CREATE TYPE public.tag_financeira_enum AS ENUM (
            'ContratoAssinado', 'AnaliseCredito', 'AgEmissaoNF',
            'RegUCLibParecer', 'AgLiberacaoPagamento', 'Definitivo'
        );
    END IF;
END;
$migration$;

ALTER TABLE public.obra ALTER COLUMN quantidade_paineis DROP NOT NULL;
ALTER TABLE public.obra ALTER COLUMN endereco DROP NOT NULL;
ALTER TABLE public.pagamento ALTER COLUMN prazo_contratual_dias DROP NOT NULL;

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'pagamento'
          AND column_name = 'coluna_financeira'
    ) THEN
        ALTER TABLE public.pagamento ADD COLUMN coluna_financeira
            public.coluna_financeira_enum NOT NULL DEFAULT 'ObraAvulsa';
        -- Somente o upgrade inicial converte os pagamentos já confirmados.
        UPDATE public.pagamento SET coluna_financeira = 'ObraComPagamentoEntrada'
        WHERE data_confirmacao IS NOT NULL AND coluna_financeira = 'ObraAvulsa';
    END IF;
END;
$migration$;

ALTER TABLE public.pagamento ADD COLUMN IF NOT EXISTS
    liberada_para_obra BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_pagamento_coluna_financeira
    ON public.pagamento(coluna_financeira);
CREATE INDEX IF NOT EXISTS idx_pagamento_liberada_para_obra
    ON public.pagamento(liberada_para_obra) WHERE NOT liberada_para_obra;

CREATE TABLE IF NOT EXISTS public.pagamento_tag (
    id_pagamento INT NOT NULL REFERENCES public.pagamento(id) ON DELETE CASCADE,
    tag public.tag_financeira_enum NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id_pagamento, tag)
);
CREATE INDEX IF NOT EXISTS idx_pagamento_tag_tag ON public.pagamento_tag(tag);
