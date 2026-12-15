# Backend 1: índices e testes de integridade

**2º mapeamento — dezembro/2026 | PostgreSQL 16 | Entrega 3**

Inventário do estado final: `01_schema.sql` mais migrations até a migration #11, `20261215_01_saneamento_historico_pos_obra.sql`. A existência de índice não comprova uso pelo PostgreSQL: consulta, seletividade, estatísticas e volume determinam o plano. Esta revisão não executa EXPLAIN nem mede desempenho.

## Índices explícitos do schema final

B-tree e não único, salvo indicação diferente. Predicados parciais devem ser considerados na consulta.

| Índice | Tabela / chave ou expressão | Método / particularidade |
| --- | --- | --- |
| `idx_obra_ativas_status` | obra(status) | Parcial: excluida_em IS NULL |
| `idx_obra_ativas_substatus` | obra(substatus_pos_conclusao) | Parcial: excluida_em IS NULL AND substatus_pos_conclusao IS NOT NULL |
| `idx_obra_ativas_categoria_status` | obra(categoria, status) | Parcial: excluida_em IS NULL |
| `idx_obra_cliente` | obra(id_cliente) | B-tree |
| `idx_material_obra` | material(id_obra) | B-tree |
| `idx_material_produto` | material(id_produto) | B-tree; criado pela fase catálogo |
| `idx_comentario_obra` | comentario(id_obra) | B-tree |
| `idx_comentario_manutencao` | comentario(id_manutencao) | Parcial: id_manutencao IS NOT NULL |
| `idx_programacao_obra` | programacao_obra(id_obra) | B-tree |
| `idx_programacao_equipe_inicio` | programacao_obra(id_equipe, data_inicio) | Equipe fixa legada, opcional |
| `idx_programacao_datas` | programacao_obra(data_inicio, data_fim) | B-tree |
| `idx_historico_obra_data` | historico_obra(id_obra, data_alteracao DESC, id DESC) | Mesma ordem da consulta de histórico |
| `idx_cliente_nome_busca` | cliente(nome gin_trgm_ops) | GIN, extensão pg_trgm |
| `idx_usuario_email_busca` | usuario(lower(email)) | **UNIQUE**, funcional |
| `idx_equipe_instalador_usuario` | equipe_instalador(id_usuario) | B-tree |
| `idx_equipe_integrante_usuario` | equipe_integrante(id_usuario) | B-tree |
| `idx_equipe_integrante_programacao` | equipe_integrante(id_programacao) | B-tree |
| `idx_equipe_integrante_usuario_periodo` | equipe_integrante(id_usuario, daterange(data_entrada, data_saida, '[]')) | **GiST não exclusivo**, parcial: reserva_agenda; extensão btree_gist para a chave inteira |
| `idx_manutencao_obra_status` | manutencao(id_obra, status) | B-tree |
| `idx_manutencao_equipe_status` | manutencao(id_equipe, status) | B-tree |
| `idx_audit_entidade` | audit_log(entidade, entidade_id) | B-tree |
| `idx_cronograma_expira_em` | cronograma_compartilhado(expira_em) | B-tree |
| `idx_token_redefinicao_usuario` | token_redefinicao_senha(id_usuario) | B-tree |
| `idx_token_redefinicao_expiracao` | token_redefinicao_senha(expira_em) | B-tree |
| `idx_pagamento_coluna_financeira` | pagamento(coluna_financeira) | B-tree |
| `idx_pagamento_liberada_para_obra` | pagamento(liberada_para_obra) | Parcial: NOT liberada_para_obra |
| `idx_pagamento_tag_tag` | pagamento_tag(tag) | B-tree; busca inversa da associação |

São **27 índices explícitos**, incluindo o único funcional, além dos índices de PK/UNIQUE abaixo. `ex_programacao_equipe_periodo` e `ex_instalador_periodo` foram removidas, com seus índices de exclusão, pela migration de 07/12. Não integram o inventário final. O GiST não exclusivo permite consultar sobreposições para **avisos**; não bloqueia alocações concorrentes e não gera 23P01 por conflito de agenda. A ordem das datas, a contenção do intervalo do integrante, as FKs e a equipe temporal obrigatória continuam sendo validadas.

## Índices de chaves primárias e UNIQUEs

Os 21 índices de PK são B-tree únicos; os nomes abaixo são os nomes definidos/derivados pelo DDL:

| Índice de PK | Chave |
| --- | --- |
| `schema_migrations_pkey` | schema_migrations(version) |
| `perfil_acesso_pkey` | perfil_acesso(id) |
| `equipe_pkey` | equipe(id) |
| `cliente_pkey` | cliente(id) |
| `usuario_pkey` | usuario(id) |
| `pk_equipe_instalador` | equipe_instalador(id_equipe, id_usuario) |
| `obra_pkey` | obra(id) |
| `pagamento_pkey` | pagamento(id) |
| `pagamento_tag_pkey` | pagamento_tag(id_pagamento, tag) |
| `produto_pkey` | produto(id) |
| `material_pkey` | material(id) |
| `comentario_pkey` | comentario(id) |
| `historico_obra_pkey` | historico_obra(id) |
| `programacao_obra_pkey` | programacao_obra(id) |
| `equipe_temporal_pkey` | equipe_temporal(id) |
| `equipe_integrante_pkey` | equipe_integrante(id) |
| `relatorio_custo_pkey` | relatorio_custo(id) |
| `manutencao_pkey` | manutencao(id) |
| `audit_log_pkey` | audit_log(id) |
| `cronograma_compartilhado_pkey` | cronograma_compartilhado(id) |
| `token_redefinicao_senha_pkey` | token_redefinicao_senha(token_hash) |

| Índice de UNIQUE | Chave |
| --- | --- |
| `perfil_acesso_nome_perfil_key` | perfil_acesso(nome_perfil) |
| `cliente_cpf_cnpj_key` | cliente(cpf_cnpj) |
| `usuario_email_key` | usuario(email) |
| `pagamento_id_obra_key` | pagamento(id_obra) |
| `relatorio_custo_id_obra_key` | relatorio_custo(id_obra) |
| `cronograma_compartilhado_token_key` | cronograma_compartilhado(token) |
| `uq_programacao_periodo` | programacao_obra(id, periodo_programacao) |
| `uq_programacao_reserva` | programacao_obra(id, reserva_agenda) |
| `equipe_temporal_id_programacao_key` | equipe_temporal(id_programacao) |
| `uq_equipe_temporal_programacao` | equipe_temporal(id, id_programacao) |
| `uq_equipe_integrante` | equipe_integrante(id_equipe, id_usuario) |

FK não cria índice automaticamente no lado que referencia. As UNIQUEs compostas de programação/equipe temporal sustentam as FKs compostas dos integrantes; não representam bloqueios de sobreposição. A PK de pagamento_tag impede repetir a mesma tag no pagamento, e permite múltiplas tags distintas.

## Consultas da DAL e limites do mapeamento

| Consulta | Índice relacionado / limite |
| --- | --- |
| Login `lower(email) = lower(@email)` | idx_usuario_email_busca corresponde à expressão e garante unicidade sem distinguir caixa |
| Obras ativas por status/substatus | Índices parciais correspondentes; incluir o predicado de atividade |
| Categoria `lower(categoria) = lower(@categoria)` | idx_obra_ativas_categoria_status guarda categoria sem lower; não comprova cobertura da expressão usada na DAL |
| Busca `cliente.nome ILIKE '%termo%'` | GIN trigram; termos curtos e seletividade afetam o plano |
| Perfil `nome_perfil::text = ANY(@perfis)` | A UNIQUE guarda enum, não a expressão convertida para text |
| Pagamento/relatório por obra | UNIQUEs sobre id_obra; no máximo um registro de cada por obra |
| Materiais por obra `ORDER BY id` | idx_material_obra filtra; id não integra sua ordenação |
| Comentários por obra/tipo/data | idx_comentario_obra não inclui tipo nem ordenação por data_registro/id |
| Histórico `ORDER BY data_alteracao DESC, id DESC` por obra | idx_historico_obra_data corresponde às chaves e ordem |
| Programações por equipe/data, prioridade e id | idx_programacao_equipe_inicio não inclui prioridade/id; equipe é a fixa legada |
| Programações `data_fim >= @inicio AND data_inicio <= @fim` | idx_programacao_datas existe; duas desigualdades não garantem cobertura integral |
| Avisos de instaladores sobrepostos | Usar reserva_agenda e daterange inclusivo com operador && no GiST não exclusivo; a API ainda precisa adaptar GarantirInstaladoresLivres |
| Manutenções por equipe e `status::text` | idx_manutencao_equipe_status armazena enum; o cast limita a correspondência da segunda chave |
| Auditoria por entidade/registro | idx_audit_entidade existe; não comprova endpoint de consulta implementado |
| Financeiro e tags | Índices de coluna, liberação FALSE e tag existem; não comprovam operação das novas rotas |
| Expiração de cronogramas/tokens | Índices por expira_em apoiam seleção; não apagam nem invalidam registros automaticamente |

Não foram criados índices nesta revisão documental. Avaliar planos com volume representativo quando houver necessidade observada.

## Papel dos testes SQL

### testes_integridade.sql — inventário legado de 44 objetos

`tests/database/testes_integridade.sql` valida o **banco legado reconstruído pelo runner Sprint5**, antes da expansão de catálogo/equipes/senha e das Entregas 1 e 2. Os 44 objetos não são o total do schema final.

| Objeto do legado reconstruído | Casos de rejeição |
| --- | ---: |
| FKs | 21 |
| UNIQUEs | 6 |
| Índice único funcional idx_usuario_email_busca | 1 |
| PKs (incluindo schema_migrations e pk_equipe_instalador) | 16 |
| Total | 44 |

Quando `public.pagamento_tag` está presente (caso do `database/01_schema.sql` atual carregado por `tests/executar-backend1.ps1`), o script inclui condicionalmente `pagamento_tag_pkey` e `pagamento_tag_id_pagamento_fkey`, totalizando **46 objetos** sem quebrar a execução sobre o legado reconstruído de 44 objetos.

O script exige SQLSTATE, nome de constraint/índice e tabela corretos, confronta os casos com o catálogo e falha diante de objetos inventariados sem teste. Não representa cobertura de todos os CHECKs, NOT NULL ou regras de negócio. Auditoria básica e ausência de constraints não validadas são pré-condições.

Para isolar a FK direta do responsável, adia a FK composta; para isolar usuario_email_key, remove temporariamente o índice funcional. Subtransações revertem essas mudanças e a suíte termina em ROLLBACK. Sequências podem avançar apesar do rollback: usar banco descartável e permissão de dono dos objetos.

Não executar esse inventário diretamente no schema final esperando 44 aprovações: novas PKs/FKs/UNIQUEs não possuem casos nessa suíte. O comando antigo que carregava apenas schema + seed + testes_integridade.sql não representa mais o caminho de validação final.

### testes_catalogo_sprint5.sql — expansão antes do corte

Executado após `20261122_01` e `20261122_02`, antes de `20261122_03`. Verifica ordem do enum logístico, compatibilidade da escrita legada ainda sem produto/status, produto ativo por padrão, PK/CHECKs do catálogo e FK de material para produto. Não rodar essa etapa no schema já cortado: sua escrita legada aceita NULL de propósito.

### testes_banco_sprint5.sql — contrato final

Executado após as nove fases Sprint5, nos caminhos novo e atualizado. Valida materiais reconciliados, custo/nome copiados, produto ativo e obrigatório, conversão temporal, instalador ativo, contenção do intervalo, equipe obrigatória, reordenação com coerência da FK de período, preservação de manutenção e liberação de reservas na exclusão lógica.

Cobre consumo/expiração de token e versão de credencial; ajustes de categorias/leitores/emails; conversão de Assistencia para substatus; CHECK do substatus fora de Concluido; ausência das exclusões e presença do GiST não exclusivo; sobreposição inclusiva permitida. Também cobre criação financeira com campos opcionais, quatro colunas/seis tags, defaults/backfill, rejeição de valores inválidos, duplicata de tag, cascatas e índices financeiros. A migration #11 é validada pelo histórico da obra 308, por substatus sem campos de status e pela cadeia de transições encerrada em Concluido. Não é um inventário exaustivo de todos os objetos do schema final.

## Runners PowerShell

| Runner | Execução e escopo |
| --- | --- |
| `tests/executar-banco-sprint5.ps1` | PostgreSQL 16 isolado em container aleatório, sem rede/portas e sem Compose. Reconstrói legado, executa inventário de 44 objetos, dump/restore, confirma enum em sessão separada, testa catálogo nos dois caminhos, verifica proteção do corte antes da reconciliação, carrega demonstração e aplica fases restantes. |
| `tests/executar-backend1.ps1` | Cria PostgreSQL 16 e rede Docker exclusivos; usa SDK .NET 8, build da API e suites perfis/usuarios/cadastros/operacoes, removendo recursos próprios em finally. O arquivo `tests/database/testes_integridade.sql` agora cobre condicionalmente `pagamento_tag` no schema inicial (46 objetos), mantendo compatibilidade com a reconstrução legada de 44 objetos do runner Sprint5. O runner `tests/executar-banco-sprint5.ps1` valida o estado final completo após todas as migrations. |

O runner Sprint5 compara schemas finais novo/upgrade e dados originais dos materiais, reaplica 07/12, 08/12 e 15/12 conferindo schema, preservação das escolhas financeiras/tags e igualdade do histórico e da sequência (sem eventos duplicados), e abre duas conexões para comprovar **duas alocações sobrepostas aceitas sem 23P01** e **um único consumo do mesmo token**. Não verifica registro/checksums do SchemaMigrator nem fluxos Front/API. Os arquivos SQL de testes são executados por psql; as migrations são aplicadas diretamente pelo runner.

```powershell
powershell -NoProfile -File tests/executar-banco-sprint5.ps1
powershell -NoProfile -File tests/executar-backend1.ps1
```

Requer Docker Desktop em modo Linux e imagens disponíveis. Os runners usam ambientes descartáveis e limpam seus recursos em `finally`. Com a cobertura condicional de `pagamento_tag` em `tests/database/testes_integridade.sql`, ambos os runners operam sem conflito de inventário (44 objetos no schema legado reconstruído e 46 objetos no schema inicial atual).
