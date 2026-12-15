\set ON_ERROR_STOP on

BEGIN;

DO $testes$
DECLARE
    produto_teste INT;
    material_teste INT;
    programacao_a INT;
    programacao_b INT;
    equipe_a INT;
    equipe_b INT;
    versao_atual BIGINT;
    restricao TEXT;
    categoria_invalida TEXT;
    substatus_teste public.substatus_pos_conclusao_enum;
    status_teste public.status_obra_enum;
    token_valido BYTEA := decode(repeat('11', 32), 'hex');
    token_expirado BYTEA := decode(repeat('22', 32), 'hex');
    token_revogado BYTEA := decode(repeat('33', 32), 'hex');
BEGIN
    IF EXISTS (SELECT 1 FROM public.obra WHERE status = 'Assistencia') OR
       NOT EXISTS (SELECT 1 FROM public.obra WHERE id = 308 AND status = 'Concluido'
                   AND substatus_pos_conclusao = 'Assistencia') THEN
        RAISE EXCEPTION 'Assistência legada não foi convertida para substatus';
    END IF;
    FOREACH substatus_teste IN ARRAY enum_range(NULL::public.substatus_pos_conclusao_enum) LOOP
        UPDATE public.obra SET status = 'Concluido', substatus_pos_conclusao = substatus_teste
        WHERE id = 301;
        IF NOT EXISTS (SELECT 1 FROM public.obra WHERE id = 301
                       AND status = 'Concluido' AND substatus_pos_conclusao = substatus_teste) THEN
            RAISE EXCEPTION 'Substatus de conclusão não foi persistido: %', substatus_teste;
        END IF;
        FOREACH status_teste IN ARRAY enum_range(NULL::public.status_obra_enum) LOOP
            IF status_teste = 'Concluido' THEN CONTINUE; END IF;
            BEGIN
                UPDATE public.obra SET status = status_teste WHERE id = 301;
                RAISE EXCEPTION 'Substatus aceito fora de Concluido: % / %', status_teste, substatus_teste;
            EXCEPTION WHEN check_violation THEN
                GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
                IF restricao <> 'ck_obra_substatus_pos_conclusao' THEN RAISE; END IF;
            END;
        END LOOP;
    END LOOP;
    UPDATE public.obra SET status = 'MaterialComprado', substatus_pos_conclusao = NULL WHERE id = 301;

    IF EXISTS (SELECT 1 FROM pg_constraint
               WHERE (conrelid = 'public.equipe_integrante'::regclass AND conname = 'ex_instalador_periodo')
                  OR (conrelid = 'public.programacao_obra'::regclass AND conname = 'ex_programacao_equipe_periodo')) THEN
        RAISE EXCEPTION 'Ainda existem bloqueios de sobreposição no Gantt';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_index
                   WHERE indexrelid = to_regclass('public.idx_equipe_integrante_usuario_periodo')
                     AND indrelid = 'public.equipe_integrante'::regclass AND indisvalid AND NOT indisunique) THEN
        RAISE EXCEPTION 'Índice de consulta de períodos do instalador ausente ou inválido';
    END IF;

    -- Valida os dez pagamentos legados/seed antes de testar nulabilidade em pagamento.id = 1.
    IF (SELECT count(*) FROM public.pagamento WHERE id BETWEEN 1 AND 10
        AND data_confirmacao IS NOT NULL AND coluna_financeira = 'ObraComPagamentoEntrada'
        AND liberada_para_obra) <> 10 THEN
        RAISE EXCEPTION 'Seed ou backfill financeiro incompatível com os pagamentos legados';
    END IF;

    UPDATE public.pagamento SET data_confirmacao = NULL WHERE id = 1;
    IF NOT FOUND OR NOT EXISTS (
        SELECT 1 FROM public.pagamento WHERE id = 1 AND data_confirmacao IS NULL
    ) THEN
        RAISE EXCEPTION 'Pagamento não aceitou confirmação nula';
    END IF;
    UPDATE public.pagamento SET data_confirmacao = DATE '2026-08-20' WHERE id = 1;

    INSERT INTO public.manutencao (descricao, id_obra, id_equipe)
    VALUES ('Manutenção sem equipe para teste', 301, NULL);
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.manutencao'::regclass
          AND conname = 'manutencao_id_equipe_fkey' AND contype = 'f'
    ) OR NOT EXISTS (SELECT 1 FROM public.manutencao WHERE id = 2 AND id_equipe = 10) THEN
        RAISE EXCEPTION 'FK ou equipe legada de manutenção não foi preservada';
    END IF;

    FOREACH categoria_invalida IN ARRAY ARRAY['Industrial', 'Rural', 'Manutenção'] LOOP
        BEGIN
            UPDATE public.obra SET categoria = categoria_invalida WHERE id = 301;
            RAISE EXCEPTION 'Categoria inválida aceita: %', categoria_invalida;
        EXCEPTION WHEN SQLSTATE '23514' THEN
            GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
            IF restricao <> 'ck_obra_categoria' THEN RAISE; END IF;
        END;
    END LOOP;
    IF EXISTS (SELECT 1 FROM public.obra
               WHERE categoria IS NOT NULL AND categoria NOT IN ('Residencial', 'Comercial')) THEN
        RAISE EXCEPTION 'Ainda existem obras com categoria inválida';
    END IF;

    IF EXISTS (SELECT 1 FROM public.usuario u JOIN public.perfil_acesso p ON p.id = u.id_perfil
               WHERE p.nome_perfil = 'VisualizadorLeitor' AND u.ativo) THEN
        RAISE EXCEPTION 'Ainda existe usuário leitor ativo';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.perfil_acesso WHERE nome_perfil = 'VisualizadorLeitor') THEN
        RAISE EXCEPTION 'Cadastro do perfil VisualizadorLeitor não foi preservado';
    END IF;

    IF (SELECT count(*) FROM public.cliente
        WHERE cpf_cnpj IN ('12345678000195', '12345678000276', '12345678000357',
                          '12345678000438', '12345678000519', '12345678000608',
                          '12345678000780', '12345678000861', '12345678000942',
                          '12345678001086')
          AND email IS NOT NULL AND btrim(email) <> '') <> 10 THEN
        RAISE EXCEPTION 'Clientes do seed sem e-mail preenchido';
    END IF;

    IF (SELECT count(*) FROM public.produto) <> 7 OR
       (SELECT count(*) FROM public.material WHERE id_produto IS NOT NULL) <> 15 THEN
        RAISE EXCEPTION 'Conversão dos materiais incompleta';
    END IF;

    INSERT INTO public.produto (nome, tipo, unidade, preco_unitario)
    VALUES ('Material teste', 'Painel', 'un', 32.50) RETURNING id INTO produto_teste;
    INSERT INTO public.material (id_produto, quantidade, id_obra)
    VALUES (produto_teste, 2, 301) RETURNING id INTO material_teste;
    UPDATE public.produto SET preco_unitario = 99, ativo = FALSE WHERE id = produto_teste;
    IF NOT EXISTS (SELECT 1 FROM public.material WHERE id = material_teste AND tipo = 'Material teste'
                   AND custo_unitario = 32.50 AND status_logistico = 'EmSolicitacao') THEN
        RAISE EXCEPTION 'Status inicial, tipo de compatibilidade ou custo original divergente';
    END IF;

    BEGIN
        INSERT INTO public.material (id_produto, quantidade, id_obra) VALUES (produto_teste, 2, 301);
        RAISE EXCEPTION 'Inclusão com produto inativo foi aceita';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'ck_material_produto_ativo' THEN RAISE; END IF;
    END;
    BEGIN
        INSERT INTO public.material (tipo, quantidade, id_obra) VALUES ('Sem produto', 2, 301);
        RAISE EXCEPTION 'Inclusão sem produto foi aceita';
    EXCEPTION WHEN not_null_violation THEN NULL;
    END;

    IF (SELECT count(*) FROM public.equipe_temporal) <> 10 OR
       (SELECT count(*) FROM public.equipe_integrante) <> 10 OR
       NOT EXISTS (SELECT 1 FROM public.manutencao WHERE id = 2 AND id_equipe = 10) THEN
        RAISE EXCEPTION 'Conversão de equipe ou preservação da manutenção incompleta';
    END IF;

    INSERT INTO public.programacao_obra (id_obra, data_inicio, data_fim)
    VALUES (301, DATE '2030-01-07', DATE '2030-01-10') RETURNING id INTO programacao_a;
    INSERT INTO public.equipe_temporal (id_programacao, pessoas_previstas)
    VALUES (programacao_a, 2) RETURNING id INTO equipe_a;
    INSERT INTO public.equipe_integrante (id_equipe, id_usuario) VALUES (equipe_a, 8);

    INSERT INTO public.programacao_obra (id_obra, data_inicio, data_fim)
    VALUES (302, DATE '2030-01-10', DATE '2030-01-11') RETURNING id INTO programacao_b;
    INSERT INTO public.equipe_temporal (id_programacao, pessoas_previstas)
    VALUES (programacao_b, 2) RETURNING id INTO equipe_b;
    INSERT INTO public.equipe_integrante (id_equipe, id_usuario) VALUES (equipe_b, 8);
    IF (SELECT count(*) FROM public.equipe_integrante
        WHERE id_equipe IN (equipe_a, equipe_b) AND id_usuario = 8) <> 2 THEN
        RAISE EXCEPTION 'Sobreposição na fronteira inclusiva não foi preservada';
    END IF;
    BEGIN
        INSERT INTO public.equipe_integrante (id_equipe, id_usuario) VALUES (equipe_b, 1);
        RAISE EXCEPTION 'Usuário que não é instalador foi aceito';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'ck_integrante_instalador_ativo' THEN RAISE; END IF;
    END;
    BEGIN
        UPDATE public.equipe_integrante SET data_saida = DATE '2030-01-11' WHERE id_equipe = equipe_a;
        RAISE EXCEPTION 'Integrante fora da programação foi aceito';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'ck_integrante_periodo' THEN RAISE; END IF;
    END;

    SET CONSTRAINTS ALL IMMEDIATE;
    BEGIN
        DELETE FROM public.equipe_temporal WHERE id = equipe_a;
        RAISE EXCEPTION 'Programação ficou sem equipe temporal';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'ck_programacao_equipe_temporal' THEN RAISE; END IF;
    END;
    BEGIN
        UPDATE public.programacao_obra SET data_fim = DATE '2030-01-08' WHERE id = programacao_a;
        RAISE EXCEPTION 'Programação mudou sem atualizar o intervalo do integrante';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    SET CONSTRAINTS ALL DEFERRED;
    UPDATE public.programacao_obra SET data_fim = DATE '2030-01-09' WHERE id = programacao_a;
    UPDATE public.equipe_integrante SET data_saida = DATE '2030-01-09' WHERE id_equipe = equipe_a;
    SET CONSTRAINTS ALL IMMEDIATE;

    UPDATE public.obra SET excluida_em = clock_timestamp() WHERE id = 301;
    IF NOT EXISTS (SELECT 1 FROM public.equipe_integrante WHERE id_equipe = equipe_a AND NOT reserva_agenda) THEN
        RAISE EXCEPTION 'Exclusão lógica não liberou a agenda preservando o vínculo';
    END IF;

    SELECT versao_credencial INTO STRICT versao_atual FROM public.usuario WHERE id = 8;
    INSERT INTO public.token_redefinicao_senha (token_hash, id_usuario, versao_credencial)
    VALUES (token_valido, 8, versao_atual), (token_revogado, 8, versao_atual);
    INSERT INTO public.token_redefinicao_senha (token_hash, id_usuario, versao_credencial, criado_em, expira_em)
    VALUES (token_expirado, 8, versao_atual, now() - INTERVAL '2 hours', now() - INTERVAL '1 hour');
    IF public.consumir_token_redefinicao(token_expirado) IS NOT NULL THEN
        RAISE EXCEPTION 'Token expirado aceito';
    END IF;
    IF public.consumir_token_redefinicao(token_valido) IS DISTINCT FROM 8 OR
       public.consumir_token_redefinicao(token_valido) IS NOT NULL THEN
        RAISE EXCEPTION 'Token não respeitou o uso único';
    END IF;
    UPDATE public.usuario SET senha = 'hash fictício para o teste' WHERE id = 8;
    IF (SELECT versao_credencial FROM public.usuario WHERE id = 8) <> versao_atual + 1 OR
       public.consumir_token_redefinicao(token_revogado) IS NOT NULL THEN
        RAISE EXCEPTION 'Troca de senha não invalidou o token anterior';
    END IF;
    UPDATE public.usuario SET ativo = FALSE WHERE id = 8;
    UPDATE public.usuario SET id_perfil = 1 WHERE id = 8;
    IF (SELECT versao_credencial FROM public.usuario WHERE id = 8) <> versao_atual + 3 THEN
        RAISE EXCEPTION 'Status ou perfil não atualizou a versão de credencial';
    END IF;
END;
$testes$;

DO $financeiro$
DECLARE
    indice TEXT;
    restricao TEXT;
BEGIN
    -- O seed novo e o backfill legado devem manter os dez pagamentos confirmados.
    IF (SELECT count(*) FROM public.pagamento WHERE id BETWEEN 1 AND 10
        AND data_confirmacao IS NOT NULL AND coluna_financeira = 'ObraComPagamentoEntrada'
        AND liberada_para_obra) <> 10 THEN
        RAISE EXCEPTION 'Seed ou backfill financeiro incompatível com os pagamentos legados';
    END IF;

    INSERT INTO public.obra (id, id_cliente) VALUES (-167, 1), (-168, 1);
    INSERT INTO public.pagamento
        (id, id_obra, coluna_financeira, liberada_para_obra, prazo_contratual_dias)
    VALUES (-167, -167, 'ObraComPagamentoEntrada', FALSE, 45);
    IF NOT EXISTS (
        SELECT 1 FROM public.obra o JOIN public.pagamento p ON p.id_obra = o.id
        WHERE o.id = -167 AND o.quantidade_paineis IS NULL AND o.endereco IS NULL
          AND NOT p.liberada_para_obra AND p.coluna_financeira = 'ObraComPagamentoEntrada'
          AND p.prazo_contratual_dias = 45
    ) THEN
        RAISE EXCEPTION 'Criação inicial pelo Financeiro incompatível';
    END IF;

    -- Os defaults devem permitir obra avulsa sem confirmação ou prazo contratual.
    INSERT INTO public.pagamento (id, id_obra) VALUES (-168, -168);
    IF NOT EXISTS (
        SELECT 1 FROM public.pagamento WHERE id = -168
          AND coluna_financeira = 'ObraAvulsa' AND liberada_para_obra
          AND data_confirmacao IS NULL AND prazo_contratual_dias IS NULL
    ) THEN
        RAISE EXCEPTION 'Criação de obra avulsa pela Engenharia incompatível';
    END IF;

    BEGIN
        UPDATE public.obra SET quantidade_paineis = 0 WHERE id = -167;
        RAISE EXCEPTION 'Quantidade de painéis zero aceita';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'obra_quantidade_paineis_check' THEN RAISE; END IF;
    END;
    BEGIN
        UPDATE public.obra SET endereco = '   ' WHERE id = -167;
        RAISE EXCEPTION 'Endereço em branco aceito';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'obra_endereco_check' THEN RAISE; END IF;
    END;
    BEGIN
        UPDATE public.pagamento SET prazo_contratual_dias = 0 WHERE id = -167;
        RAISE EXCEPTION 'Prazo contratual zero aceito';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'pagamento_prazo_contratual_dias_check' THEN RAISE; END IF;
    END;

    INSERT INTO public.pagamento_tag (id_pagamento, tag)
    SELECT p.id, t.tag FROM public.pagamento p
    CROSS JOIN unnest(enum_range(NULL::public.tag_financeira_enum)) AS t(tag)
    WHERE p.id IN (-167, -168);
    IF (SELECT count(*) FROM public.pagamento_tag
        WHERE id_pagamento IN (-167, -168) AND criado_em IS NOT NULL) <> 12 THEN
        RAISE EXCEPTION 'Múltiplas tags por pagamento não foram persistidas';
    END IF;
    BEGIN
        INSERT INTO public.pagamento_tag (id_pagamento, tag) VALUES (-167, 'ContratoAssinado');
        RAISE EXCEPTION 'Tag duplicada no mesmo pagamento aceita';
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS restricao = CONSTRAINT_NAME;
        IF restricao <> 'pagamento_tag_pkey' THEN RAISE; END IF;
    END;

    DELETE FROM public.pagamento WHERE id = -167;
    IF EXISTS (SELECT 1 FROM public.pagamento_tag WHERE id_pagamento = -167) THEN
        RAISE EXCEPTION 'Exclusão de pagamento não removeu suas tags';
    END IF;
    DELETE FROM public.obra WHERE id IN (-167, -168);
    IF EXISTS (SELECT 1 FROM public.pagamento WHERE id = -168) OR
       EXISTS (SELECT 1 FROM public.pagamento_tag WHERE id_pagamento = -168) THEN
        RAISE EXCEPTION 'Exclusão de obra não removeu pagamento e tags em cascata';
    END IF;

    FOREACH indice IN ARRAY ARRAY['idx_pagamento_coluna_financeira',
        'idx_pagamento_liberada_para_obra', 'idx_pagamento_tag_tag'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_index
                       WHERE indexrelid = to_regclass('public.' || indice) AND indisvalid) THEN
            RAISE EXCEPTION 'Índice financeiro ausente ou inválido: %', indice;
        END IF;
    END LOOP;
END;
$financeiro$;

DO $historico_pos_obra$
DECLARE
    ultima_conclusao public.historico_obra%ROWTYPE;
BEGIN
    IF EXISTS (SELECT 1 FROM public.historico_obra
               WHERE tipo_acao = 'MudancaSubStatus'
                 AND (status_anterior IS NOT NULL OR status_novo IS NOT NULL)) THEN
        RAISE EXCEPTION 'MudancaSubStatus contém status de obra';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.historico_obra h JOIN public.obra o ON o.id = h.id_obra
        WHERE o.status = 'Concluido' AND h.tipo_acao = 'MudancaStatus'
          AND (h.status_anterior = 'Assistencia' OR h.status_novo = 'Assistencia')
    ) THEN
        RAISE EXCEPTION 'Obra concluída mantém assistência como transição de status';
    END IF;

    -- Espelha a cadeia cronológica exigida por conclusaoObra.ts, inclusive em empates.
    IF EXISTS (
        SELECT 1 FROM (
            SELECT h.status_anterior, h.status_novo,
                   lag(h.status_novo) OVER (PARTITION BY h.id_obra ORDER BY h.data_alteracao, h.id) AS anterior,
                   row_number() OVER (PARTITION BY h.id_obra ORDER BY h.data_alteracao, h.id) AS ordem
            FROM public.historico_obra h JOIN public.obra o ON o.id = h.id_obra
            WHERE o.status = 'Concluido' AND h.tipo_acao = 'MudancaStatus'
        ) cadeia
        WHERE status_anterior IS NULL OR status_novo IS NULL OR status_anterior = status_novo
           OR (ordem > 1 AND status_anterior IS DISTINCT FROM anterior)
    ) OR EXISTS (
        SELECT 1 FROM public.obra o
        LEFT JOIN LATERAL (
            SELECT h.status_novo FROM public.historico_obra h
            WHERE h.id_obra = o.id AND h.tipo_acao = 'MudancaStatus'
            ORDER BY h.data_alteracao DESC, h.id DESC LIMIT 1
        ) ultima ON TRUE
        WHERE o.status = 'Concluido'
          AND EXISTS (SELECT 1 FROM public.historico_obra h WHERE h.id_obra = o.id)
          AND ultima.status_novo IS DISTINCT FROM 'Concluido'
    ) THEN
        RAISE EXCEPTION 'Cadeia de status de obra concluída inválida';
    END IF;

    SELECT * INTO ultima_conclusao FROM public.historico_obra
    WHERE id_obra = 308 AND tipo_acao = 'MudancaStatus'
    ORDER BY data_alteracao DESC, id DESC LIMIT 1;
    IF ultima_conclusao.status_novo IS DISTINCT FROM 'Concluido' OR NOT EXISTS (
        SELECT 1 FROM public.historico_obra h
        WHERE h.id_obra = 308 AND h.tipo_acao = 'MudancaSubStatus'
          AND h.status_anterior IS NULL AND h.status_novo IS NULL
          AND (h.data_alteracao, h.id) > (ultima_conclusao.data_alteracao, ultima_conclusao.id)
    ) THEN
        RAISE EXCEPTION 'Granja Silva sem conclusão seguida de substatus de pós-obra saneado';
    END IF;
    IF (SELECT count(*) FROM public.historico_obra WHERE id_obra = 308) <> 2 THEN
        RAISE EXCEPTION 'Saneamento duplicou o histórico da obra 308';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger
                   WHERE tgrelid = 'public.historico_obra'::regclass
                     AND tgname = 'trg_historico_somente_insert' AND tgenabled = 'O') THEN
        RAISE EXCEPTION 'Proteção contra alteração do histórico não foi restaurada';
    END IF;
END;
$historico_pos_obra$;

-- Confere a inclusão do novo tipo após validar o histórico real do seed/upgrade.
INSERT INTO public.historico_obra (tipo_acao, id_obra, id_usuario)
VALUES ('MudancaSubStatus', 308, 1);

ROLLBACK;
