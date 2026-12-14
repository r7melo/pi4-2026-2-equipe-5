# 5. MODELO ENTIDADE-RELACIONAMENTO

**2º mapeamento — dezembro/2026 | PostgreSQL 16 | Entrega 3**

Estado final: `database/01_schema.sql` mais as migrations até `20261208_01_fluxo_financeiro_e_tags.sql`, após as Entregas 1 e 2. O schema inicial isolado ainda não contém todo o catálogo, equipes temporais e redefinição de senha. Inventário: **9 enums e 21 tabelas** de `public`.

**Atualização visual:** o diagrama `Modelo Entidade-Relacionamento (MER).png` foi regenerado para refletir o estado final do 2º mapeamento, com **21 tabelas e 9 enums**.

## 5.1. Enums

Valores exatos, na ordem do enum:

| Tipo | Valores |
| --- | --- |
| `status_obra_enum` | `MaterialComprado`, `NoDeposito`, `Separado`, `EmAndamento`, `Concluido`, `Assistencia` |
| `substatus_pos_conclusao_enum` | `Assistencia`, `AssistenciaConcluida` |
| `status_logistico_enum` | `EmSolicitacao`, `Comprado`, `EmTransito`, `Disponivel`, `Utilizado` |
| `nome_perfil_enum` | `Administrador`, `Engenharia`, `Financeiro`, `VisualizadorLeitor`, `InstaladorCampo` |
| `tipo_comentario_enum` | `Cartao`, `Manutencao`, `Timeline` |
| `tipo_acao_historico_enum` | `Cadastro`, `MudancaStatus`, `Comentario`, `ManutencaoConcluida`, `AlteracaoFinanceira`, `MudancaSubStatus` |
| `status_manutencao_enum` | `Pendente`, `Concluida` |
| `coluna_financeira_enum` | `ObraAvulsa`, `ObraComPagamentoEntrada`, `ObraComPagamentoAposInstalacao`, `PagamentoAposInstalacao` |
| `tag_financeira_enum` | `ContratoAssinado`, `AnaliseCredito`, `AgEmissaoNF`, `RegUCLibParecer`, `AgLiberacaoPagamento`, `Definitivo` |

`Assistencia` permanece por compatibilidade: a migration de 07/12 converte os registros existentes para `Concluido` + `Assistencia`, mas não proíbe futuras escritas do valor legado. `VisualizadorLeitor` permanece no enum e no cadastro de perfis; o ajuste de 01/12 remove usuários desse perfil sem referências e inativa os demais.

## 5.2. Tabelas e atributos

Legenda: **NN** = NOT NULL; **N** = aceita NULL; PK implica NN; UQ = UNIQUE; `SERIAL`/`BIGSERIAL` são inteiros com sequência. Cada atributo listado herda a nulabilidade indicada em sua linha. Defaults não implicam NN. `TIMESTAMP` é sem fuso; `TIMESTAMPTZ`, com fuso.

Nas FKs: **R** = ON DELETE RESTRICT; **C** = ON DELETE CASCADE; **SN** = ON DELETE SET NULL. Salvo indicação especial, ON UPDATE NO ACTION e verificação não adiável. Os nomes das colunas e tipos abaixo são os do SQL.

### 1. schema_migrations

| Coluna(s) | Tipo e regra |
| --- | --- |
| `version` | VARCHAR(200), PK |
| `checksum` | VARCHAR(64), NN |
| `aplicado_em` | TIMESTAMPTZ, NN, default NOW() |

Sem FKs. O schema novo registra o baseline com checksum `baseline-schema-v1`.

### 2. perfil_acesso

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `nome_perfil` | nome_perfil_enum, NN, UQ |
| `permissoes` | TEXT, N |

### 3. equipe

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `nome` | VARCHAR(100), NN |
| `especialidade` | VARCHAR(100), N |
| `id_responsavel` | INT, NN, FK → usuario(id), R |

`fk_equipe_responsavel_usuario` e `fk_equipe_responsavel_membro` são DEFERRABLE INITIALLY DEFERRED. A segunda FK liga `(id, id_responsavel)` a `equipe_instalador(id_equipe, id_usuario)`, R. Responsável obrigatório e membro da equipe; gravar equipe e vínculo na mesma transação.

### 4. cliente

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `nome` | VARCHAR(200), NN |
| `cidade` | VARCHAR(100), N |
| `dados_contrato` | TEXT, N |
| `cpf_cnpj` | VARCHAR(14), NN, UQ |
| `endereco` | VARCHAR(255), N |
| `telefone` | VARCHAR(30), N |
| `email` | VARCHAR(200), N |

`ck_cliente_cpf_cnpj`: regex `^[0-9]{11}([0-9]{3})?$` (11 ou 14 dígitos, sem validação dos dígitos verificadores).

### 5. usuario

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `nome` | VARCHAR(200), NN |
| `email` | VARCHAR(200), NN, UQ |
| `senha` | VARCHAR(255), NN |
| `id_perfil` | INT, NN, FK → perfil_acesso(id), R |
| `id_equipe` | INT, N, FK → equipe(id), SN |
| `ativo` | BOOLEAN, NN, default TRUE |
| `tentativas_login` | INT, NN, default 0, CHECK >= 0 |
| `bloqueado_ate` | TIMESTAMP, N |
| `versao_credencial` | BIGINT, NN, default 0, CHECK >= 0 |

Além da UQ de email, `idx_usuario_email_busca` é único sobre `lower(email)`. `trg_usuario_versao_credencial` chama `atualizar_versao_credencial`: mudança efetiva de senha, perfil ou ativo define versão antiga + 1; sem essas mudanças, impede retrocesso explícito da versão.

### 6. equipe_instalador

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id_equipe` | INT, NN, FK → equipe(id), R |
| `id_usuario` | INT, NN, FK → usuario(id), R |

PK composta `pk_equipe_instalador(id_equipe, id_usuario)`. Vínculo da equipe fixa, distinto de `usuario.id_equipe` e da equipe temporal.

### 7. obra

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `status` | status_obra_enum, NN, default 'MaterialComprado' |
| `categoria` | VARCHAR(50), N |
| `quantidade_paineis` | INT, N, CHECK > 0 |
| `quantidade_inversores` | INT, N, CHECK >= 0 |
| `endereco` | VARCHAR(255), N, CHECK btrim(endereco) <> '' |
| `descricao`, `instrucoes` | TEXT, N |
| `projeto_arquivo` | VARCHAR(500), N |
| `excluida_em` | TIMESTAMP, N |
| `data_inicio_estimada`, `data_fim_estimada`, `data_inicio_real`, `data_fim_real` | DATE, N |
| `id_cliente` | INT, NN, FK → cliente(id), R |
| `substatus_pos_conclusao` | substatus_pos_conclusao_enum, N |

`ck_obra_categoria`: NULL, Residencial ou Comercial. `ck_obra_datas_estimadas` e `ck_obra_datas_reais`: fim >= início quando ambos existem. `ck_obra_substatus_pos_conclusao`: substatus NULL ou status = Concluido; a API deve limpar o substatus ao sair de Concluido.

`trg_obra_liberar_agenda` chama `liberar_agenda_obra_excluida` após a transição de excluida_em NULL para não NULL: define reserva_agenda = FALSE nas programações; não reativa reservas automaticamente.

### 8. pagamento

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `data_confirmacao` | DATE, N |
| `prazo_contratual_dias` | INT, N, CHECK > 0 |
| `id_obra` | INT, NN, UQ, FK → obra(id), C |
| `coluna_financeira` | coluna_financeira_enum, NN, default 'ObraAvulsa' |
| `liberada_para_obra` | BOOLEAN, NN, default TRUE |

Não há CHECK condicionando liberação à coluna ou às tags. No upgrade que cria a coluna financeira, pagamentos confirmados passam a ObraComPagamentoEntrada; reaplicar não repete o backfill.

### 9. pagamento_tag

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id_pagamento` | INT, NN, FK → pagamento(id), C |
| `tag` | tag_financeira_enum, NN |
| `criado_em` | TIMESTAMPTZ, NN, default NOW() |

PK `(id_pagamento, tag)`: até seis tags distintas por pagamento. Associação N:N entre pagamentos e valores do enum; não existe tabela de catálogo de tags.

### 10. produto

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `nome`, `tipo` | VARCHAR(200), NN |
| `unidade` | VARCHAR(30), NN |
| `preco_unitario` | NUMERIC(12,2), NN |
| `ativo` | BOOLEAN, NN, default TRUE |

`ck_produto_nome`, `ck_produto_tipo`, `ck_produto_unidade`: btrim do campo diferente de vazio. `ck_produto_preco`: preço >= 0 e diferente de NaN.

### 11. material

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `tipo` | VARCHAR(200), NN |
| `quantidade` | INT, NN, CHECK >= 0 |
| `quantidade_utilizada` | INT, N, CHECK NULL ou BETWEEN 0 AND quantidade |
| `custo_unitario` | NUMERIC(12,2), N, CHECK >= 0 |
| `status_logistico` | status_logistico_enum, NN, default 'EmSolicitacao' |
| `id_obra` | INT, NN, FK → obra(id), C |
| `id_produto` | INT, NN, FK → produto(id), R (`fk_material_produto`) |

`trg_material_preparar_inclusao` chama `preparar_inclusao_material`: consulta produto com FOR SHARE, rejeita inativo (`ck_material_produto_ativo`), copia nome para tipo e preço para custo_unitario e exige status inicial EmSolicitacao (`ck_material_status_inicial`). `trg_material_preservar_produto` chama `impedir_troca_produto_material`: proíbe trocar id_produto (`ck_material_produto_original`). Esses nomes ck_material_* são diagnósticos dos triggers, não CHECKs declarativos. Alterar preço/nome do catálogo não atualiza lançamentos anteriores.

### 12. comentario

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `descricao` | TEXT, NN, CHECK btrim(descricao) <> '' |
| `tipo` | tipo_comentario_enum, NN |
| `id_manutencao` | INT, N, FK → manutencao(id), R |
| `data_registro` | TIMESTAMP, NN, default NOW() |
| `id_obra` | INT, NN, FK → obra(id), C |
| `id_usuario` | INT, NN, FK → usuario(id), R |

`fk_comentario_manutencao` é DEFERRABLE INITIALLY DEFERRED. Não há CHECK exigindo manutenção conforme tipo nem igualdade entre a obra do comentário e a da manutenção.

### 13. historico_obra

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | BIGSERIAL, PK |
| `tipo_acao` | tipo_acao_historico_enum, NN |
| `status_anterior`, `status_novo` | VARCHAR(50), N |
| `data_alteracao` | TIMESTAMP, NN, default NOW() |
| `observacao` | TEXT, N |
| `id_obra` | INT, NN, FK → obra(id), R |
| `id_usuario` | INT, NN, FK → usuario(id), R |

`trg_historico_somente_insert` chama `impedir_alteracao_log` antes de UPDATE/DELETE (P0001). Os campos de status são textos, não enums.

### 14. programacao_obra

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `data_inicio`, `data_fim` | DATE, NN |
| `prioridade` | INT, N, default 1, CHECK > 0 |
| `duracao_estimada_dias` | DECIMAL(5,1), N |
| `id_obra` | INT, NN, FK → obra(id), C |
| `id_equipe` | INT, N, FK → equipe(id), R (legado) |
| `periodo_programacao` | DATERANGE, N na declaração, GENERATED ALWAYS AS (daterange(data_inicio, data_fim, '[]')) STORED |
| `reserva_agenda` | BOOLEAN, NN, default TRUE |

`ck_programacao_datas`: data_fim >= data_inicio. UQs `uq_programacao_periodo(id, periodo_programacao)` e `uq_programacao_reserva(id, reserva_agenda)` sustentam FKs compostas dos integrantes. Datas obrigatórias produzem período não nulo, embora a coluna gerada não declare NOT NULL. Intervalos incluem as duas datas (`[]`, normalizados pelo PostgreSQL).

### 15. equipe_temporal

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `id_programacao` | INT, NN, UQ, FK → programacao_obra(id), C |
| `pessoas_previstas` | INT, NN, CHECK > 0 |

UQ adicional `uq_equipe_temporal_programacao(id, id_programacao)`. Constraint triggers `ck_programacao_equipe_temporal` (AFTER INSERT na programação) e `ck_equipe_temporal_programacao` (AFTER DELETE ou UPDATE de id_programacao na equipe) chamam `exigir_equipe_temporal`; ambos DEFERRABLE INITIALLY DEFERRED. Toda programação persistente deve ter equipe temporal ao confirmar a transação. O banco não exige que o número de integrantes seja igual a pessoas_previstas.

### 16. equipe_integrante

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `id_equipe`, `id_programacao` | INT, NN |
| `id_usuario` | INT, NN, FK → usuario(id), R |
| `data_entrada`, `data_saida` | DATE, NN |
| `periodo_programacao` | DATERANGE, NN |
| `reserva_agenda` | BOOLEAN, NN |

UQ `uq_equipe_integrante(id_equipe, id_usuario)`. FKs compostas:

- `fk_integrante_equipe`: `(id_equipe, id_programacao)` → equipe_temporal(id, id_programacao), C.
- `fk_integrante_periodo`: `(id_programacao, periodo_programacao)` → programacao_obra(id, periodo_programacao), ON DELETE/UPDATE NO ACTION, DEFERRABLE INITIALLY DEFERRED.
- `fk_integrante_reserva`: `(id_programacao, reserva_agenda)` → programacao_obra(id, reserva_agenda), ON DELETE NO ACTION, ON UPDATE CASCADE.

`ck_integrante_periodo`: saída >= entrada e daterange inclusivo contido em periodo_programacao. `trg_integrante_temporal_preparar` chama `preparar_integrante_temporal` antes de INSERT ou UPDATE de id_equipe/id_usuario/data_entrada/data_saida. Na inclusão exige usuário ativo InstaladorCampo (`ck_integrante_instalador_ativo`); em alteração impede trocar equipe/usuário (`ck_integrante_vinculo_original`). Deriva programação, período e reserva da equipe temporal; datas omitidas recebem as da programação. Esses dois nomes ck_integrante_* são diagnósticos do trigger.

Sobreposições são permitidas no estado final. O índice GiST parcial **não exclusivo** `idx_equipe_integrante_usuario_periodo` apoia consultas para avisos e não garante exclusividade de agenda.

### 17. relatorio_custo

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `custo_mao_obra`, `custo_insumos` | NUMERIC(12,2), N, default 0.00, CHECK >= 0 em cada campo |
| `custo_total` | NUMERIC(12,2), N, GENERATED ALWAYS AS (custo_mao_obra + custo_insumos) STORED |
| `valor_obra` | NUMERIC(12,2), N, CHECK >= 0 |
| `id_obra` | INT, NN, UQ, FK → obra(id), C |

Se um componente for NULL, a soma gerada é NULL.

### 18. manutencao

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `descricao` | TEXT, NN, CHECK btrim(descricao) <> '' |
| `status` | status_manutencao_enum, NN, default 'Pendente' |
| `data_conclusao` | TIMESTAMP, N |
| `id_obra` | INT, NN, FK → obra(id), R |
| `id_equipe` | INT, N, FK → equipe(id), R |

`ck_manutencao_conclusao`: Pendente exige data NULL; Concluida exige data não NULL. Equipe fixa opcional preservada para fallback da API.

### 19. audit_log

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | BIGSERIAL, PK |
| `id_usuario` | INT, N, FK → usuario(id), R |
| `acao`, `entidade` | VARCHAR(100), NN |
| `entidade_id` | INT, N |
| `detalhes` | JSONB, N |
| `"timestamp"` | TIMESTAMPTZ, NN, default NOW() |

entidade_id não é FK. `trg_audit_somente_insert` chama `impedir_alteracao_log` antes de UPDATE/DELETE (P0001). Os triggers de log não interceptam TRUNCATE nem geram registros automaticamente.

### 20. cronograma_compartilhado

| Coluna(s) | Tipo e regra |
| --- | --- |
| `id` | SERIAL, PK |
| `token` | VARCHAR(128), NN, UQ |
| `data_inicio`, `data_fim` | DATE, NN |
| `expira_em` | TIMESTAMPTZ, NN |
| `id_usuario` | INT, NN, FK → usuario(id), R |
| `criado_em` | TIMESTAMPTZ, NN, default NOW() |

`ck_cronograma_datas`: fim >= início; não há CHECK ligando expiração à criação.

### 21. token_redefinicao_senha

| Coluna(s) | Tipo e regra |
| --- | --- |
| `token_hash` | BYTEA, PK, CHECK octet_length(token_hash) = 32 |
| `id_usuario` | INT, NN, FK → usuario(id), C |
| `versao_credencial` | BIGINT, NN, CHECK >= 0 |
| `criado_em` | TIMESTAMPTZ, NN, default statement_timestamp() |
| `expira_em` | TIMESTAMPTZ, NN, default statement_timestamp() + INTERVAL '1 hour' |
| `consumido_em` | TIMESTAMPTZ, N |

`ck_token_redefinicao_expiracao`: expira_em > criado_em e <= criado_em + 1 hora. `ck_token_redefinicao_consumo`: NULL ou criado_em <= consumido_em < expira_em. `consumir_token_redefinicao(BYTEA)` bloqueia o usuário ativo primeiro (FOR UPDATE), consome uma única vez apenas token vigente e da versão atual e retorna ID ou NULL. Consumo e troca da senha devem confirmar na mesma transação da API.

## 5.3. Relacionamentos e cardinalidades

`1 → 0..N` permite pai sem filhos; cada filho tem exatamente um pai, exceto onde descrito como opcional.

| Relacionamento | Cardinalidade efetiva |
| --- | --- |
| perfil_acesso → usuario | 1 → 0..N; perfil obrigatório |
| equipe → usuario (id_equipe) | 1 → 0..N; equipe opcional no usuário |
| equipe ↔ usuario via equipe_instalador | N:N; par único; responsável obrigatório da equipe deve ser membro |
| usuario → equipe (id_responsavel) | 1 → 0..N; usuário pode responder por várias equipes |
| cliente → obra | 1 → 0..N; cliente obrigatório |
| obra → pagamento | 1 → 0..1; obra obrigatória no pagamento, sem obrigação inversa de existência |
| pagamento ↔ valores de tag_financeira_enum via pagamento_tag | N:N; pagamento com 0..6 tags; cada tag em 0..N pagamentos |
| obra → relatorio_custo | 1 → 0..1; obra obrigatória no relatório |
| obra → material; produto → material | Cada pai 1 → 0..N; ambos obrigatórios no material |
| obra → comentario; usuario → comentario | Cada pai 1 → 0..N; ambos obrigatórios |
| manutencao → comentario | 1 → 0..N; manutenção opcional no comentário |
| obra → historico_obra; usuario → historico_obra | Cada pai 1 → 0..N; ambos obrigatórios |
| obra → programacao_obra | 1 → 0..N; obra obrigatória |
| equipe fixa → programacao_obra | 1 → 0..N; equipe fixa opcional |
| programacao_obra ↔ equipe_temporal | 1:1 obrigatório ao fim da transação |
| equipe_temporal → equipe_integrante | 1 → 0..N; equipe obrigatória |
| programacao_obra → equipe_integrante | 1 → 0..N; mesma programação da equipe temporal, período e reserva coerentes por FKs compostas |
| usuario ↔ equipe_temporal via equipe_integrante | N:N; um vínculo por par equipe/usuário |
| obra → manutencao | 1 → 0..N; obra obrigatória |
| equipe fixa → manutencao | 1 → 0..N; equipe opcional |
| usuario → audit_log | 1 → 0..N; usuário opcional no log |
| usuario → cronograma_compartilhado; usuario → token_redefinicao_senha | Cada pai 1 → 0..N; usuário obrigatório |
| schema_migrations | Sem relacionamentos por FK |

CASCADE não supera outras referências RESTRICT/NO ACTION. Exclusão lógica da obra preserva registros e libera reservas. O inventário de índices e a cobertura dos runners estão em `database/INDICES_E_TESTES.md`.
