SET client_encoding = 'UTF8';
-- A transação pertence ao migrador, que registra a versão atomicamente.

DO $$
DECLARE
    estado_trigger "char";
    primeiro_usuario INTEGER;
    lacuna RECORD;
    obra_pendente RECORD;
    instante_conclusao TIMESTAMP;
    data_real_ts TIMESTAMP;
BEGIN
    -- Serializa reaplicações e impede escritas enquanto a proteção está suspensa.
    LOCK TABLE public.historico_obra IN SHARE ROW EXCLUSIVE MODE;

    IF EXISTS (
        SELECT 1 FROM public.historico_obra
        WHERE tipo_acao = 'MudancaStatus'
          AND ((status_anterior = 'Concluido' AND status_novo = 'Assistencia')
            OR (status_anterior = 'Assistencia' AND status_novo = 'Concluido'))
    ) THEN
        SELECT t.tgenabled INTO estado_trigger
        FROM pg_trigger t
        WHERE t.tgrelid = 'public.historico_obra'::regclass
          AND t.tgname = 'trg_historico_somente_insert';

        IF estado_trigger IN ('O', 'A', 'R') THEN
            ALTER TABLE public.historico_obra DISABLE TRIGGER trg_historico_somente_insert;
        END IF;

        UPDATE public.historico_obra
        SET tipo_acao = 'MudancaSubStatus',
            observacao = CASE
                WHEN observacao LIKE 'Pós-obra:%' THEN observacao
                ELSE CASE WHEN status_anterior = 'Concluido'
                    THEN 'Pós-obra: nenhum → Assistencia. '
                    ELSE 'Pós-obra: Assistencia → nenhum. '
                END || COALESCE(observacao, '')
            END,
            status_anterior = NULL,
            status_novo = NULL
        WHERE tipo_acao = 'MudancaStatus'
          AND ((status_anterior = 'Concluido' AND status_novo = 'Assistencia')
            OR (status_anterior = 'Assistencia' AND status_novo = 'Concluido'));

        -- Restaura inclusive os modos ALWAYS/REPLICA; falhas revertem todo o DO.
        IF estado_trigger = 'O' THEN
            ALTER TABLE public.historico_obra ENABLE TRIGGER trg_historico_somente_insert;
        ELSIF estado_trigger = 'A' THEN
            ALTER TABLE public.historico_obra ENABLE ALWAYS TRIGGER trg_historico_somente_insert;
        ELSIF estado_trigger = 'R' THEN
            ALTER TABLE public.historico_obra ENABLE REPLICA TRIGGER trg_historico_somente_insert;
        END IF;
    END IF;

    SELECT id INTO primeiro_usuario FROM public.usuario ORDER BY id LIMIT 1;
    IF primeiro_usuario IS NULL THEN
        RETURN;
    END IF;

    -- Reconcilia lacunas intermediárias (ex.: obra reaberta a partir de 'Concluido' sem registro prévio de conclusão).
    FOR lacuna IN
        WITH transicoes AS (
            SELECT h.id, h.id_obra, h.status_anterior, h.status_novo, h.data_alteracao, h.id_usuario,
                   LAG(h.status_novo) OVER (PARTITION BY h.id_obra ORDER BY h.data_alteracao, h.id) AS prev_status_novo,
                   LAG(h.data_alteracao) OVER (PARTITION BY h.id_obra ORDER BY h.data_alteracao, h.id) AS prev_data
            FROM public.historico_obra h
            JOIN public.obra o ON o.id = h.id_obra
            WHERE h.tipo_acao = 'MudancaStatus'
              AND o.status = 'Concluido'
        )
        SELECT id_obra, prev_status_novo AS status_origem, prev_data AS data_origem,
               data_alteracao AS data_destino, id_usuario
        FROM transicoes
        WHERE status_anterior = 'Concluido'
          AND prev_status_novo IS NOT NULL
          AND prev_status_novo <> 'Concluido'
        ORDER BY id_obra, data_alteracao, id
    LOOP
        instante_conclusao := CASE
            WHEN lacuna.data_origem + INTERVAL '1 second' < lacuna.data_destino
                THEN lacuna.data_origem + INTERVAL '1 second'
            ELSE lacuna.data_destino - INTERVAL '1 microsecond'
        END;

        INSERT INTO public.historico_obra
            (tipo_acao, status_anterior, status_novo, data_alteracao, observacao, id_obra, id_usuario)
        VALUES ('MudancaStatus', lacuna.status_origem, 'Concluido', instante_conclusao,
                'Conclusão reconciliada na migração de pós-obra.',
                lacuna.id_obra, COALESCE(lacuna.id_usuario, primeiro_usuario));
    END LOOP;

    FOR obra_pendente IN
        SELECT o.id, o.data_fim_real,
               transicao.status_novo AS ultimo_status_novo,
               transicao.data_alteracao AS ultima_transicao,
               pos_obra.primeiro_substatus,
               historico.id_usuario AS ultimo_usuario,
               historico.data_alteracao AS ultimo_historico
        FROM public.obra o
        LEFT JOIN LATERAL (
            SELECT h.status_novo, h.data_alteracao
            FROM public.historico_obra h
            WHERE h.id_obra = o.id AND h.tipo_acao = 'MudancaStatus'
            ORDER BY h.data_alteracao DESC, h.id DESC LIMIT 1
        ) transicao ON TRUE
        LEFT JOIN LATERAL (
            SELECT MIN(h.data_alteracao) AS primeiro_substatus
            FROM public.historico_obra h
            WHERE h.id_obra = o.id AND h.tipo_acao = 'MudancaSubStatus'
        ) pos_obra ON TRUE
        LEFT JOIN LATERAL (
            SELECT h.id_usuario, h.data_alteracao
            FROM public.historico_obra h
            WHERE h.id_obra = o.id
            ORDER BY h.data_alteracao DESC, h.id DESC LIMIT 1
        ) historico ON TRUE
        WHERE o.status = 'Concluido'
          AND (historico.id_usuario IS NOT NULL OR o.substatus_pos_conclusao IS NOT NULL)
          AND transicao.status_novo IS DISTINCT FROM 'Concluido'
        ORDER BY o.id
    LOOP
        -- DATE + TIME gera TIMESTAMP no PostgreSQL 16.
        data_real_ts := CASE
            WHEN obra_pendente.data_fim_real IS NOT NULL
                THEN obra_pendente.data_fim_real + TIME '17:00:00'
            ELSE NULL
        END;

        IF obra_pendente.ultima_transicao IS NULL THEN
            IF data_real_ts IS NOT NULL
               AND (obra_pendente.primeiro_substatus IS NULL OR data_real_ts < obra_pendente.primeiro_substatus) THEN
                instante_conclusao := data_real_ts;
            ELSE
                instante_conclusao := COALESCE(
                    obra_pendente.primeiro_substatus - INTERVAL '1 minute',
                    data_real_ts,
                    obra_pendente.ultimo_historico,
                    CURRENT_TIMESTAMP::timestamp);
            END IF;
        ELSE
            IF data_real_ts IS NOT NULL
               AND data_real_ts > obra_pendente.ultima_transicao
               AND (obra_pendente.primeiro_substatus IS NULL OR data_real_ts < obra_pendente.primeiro_substatus) THEN
                instante_conclusao := data_real_ts;
            ELSE
                instante_conclusao := obra_pendente.ultima_transicao + INTERVAL '1 second';
            END IF;
        END IF;

        INSERT INTO public.historico_obra
            (tipo_acao, status_anterior, status_novo, data_alteracao, observacao, id_obra, id_usuario)
        VALUES ('MudancaStatus', COALESCE(obra_pendente.ultimo_status_novo, 'EmAndamento'),
                'Concluido', instante_conclusao, 'Conclusão reconciliada na migração de pós-obra.',
                obra_pendente.id, COALESCE(obra_pendente.ultimo_usuario, primeiro_usuario));
    END LOOP;
END;
$$;
