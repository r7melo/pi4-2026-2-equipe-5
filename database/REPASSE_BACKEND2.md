# Banco para as rotas do Backend 2

**2º mapeamento — dezembro/2026 | PostgreSQL 16 | Entrega 3**

Contrato final após as Entregas 1 e 2: `01_schema.sql` mais as migrations abaixo. São 21 tabelas e 9 enums, detalhados no [MER textual](../docs/Backend/MER_Textual_-_Sistema_de_Gestao_Solar.md). O schema e o seed executados em volume novo são o ponto de partida; as migrations completam o estado final.

## Histórico e execução das migrations

Há **11 migrations**, em ordem. As duas primeiras precedem o array `Sprint5` do `SchemaMigrator`; as **nove seguintes** compõem esse array e são aplicadas individualmente em transações próprias.

| Ordem | Migration | Efeito e observações |
| --- | --- | --- |
| 1 | `20261018_expansao_modelo.sql` | Expansão de clientes, usuários, obras, materiais e custos; equipes fixas, manutenção, auditoria, compartilhamento, constraints e índices. O schema novo já incorpora o baseline; o migrador também reconhece/adota a expansão instalada manualmente. |
| 2 | `20261031_padroniza_perfil_engenharia.sql` | Renomeia EngenhariaObras para Engenharia preservando IDs/vínculos; recusa enum ambíguo ou sem perfil esperado. |
| 3 | `20261122_01_status_em_solicitacao.sql` | Sprint5 1/9: acrescenta EmSolicitacao antes de Comprado no enum logístico. Precisa confirmar antes de usar o novo valor. |
| 4 | `20261122_02_catalogo_produtos.sql` | Sprint5 2/9: cria produto e material.id_produto inicialmente opcional, FK RESTRICT e idx_material_produto. |
| 5 | `20261122_03_materiais_corte.sql` | Sprint5 3/9: exige produto e status em todo material; default EmSolicitacao; triggers de inclusão e imutabilidade do vínculo. Aborta se houver materiais sem reconciliação. |
| 6 | `20261122_04_equipes_temporais.sql` | Sprint5 4/9: equipe_temporal, equipe_integrante, período gerado, reserva e FKs compostas; converte vínculos fixos, torna programacao_obra.id_equipe opcional. A exclusão de sobreposição instalada nessa fase é removida na fase de 07/12. |
| 7 | `20261122_05_redefinicao_senha.sql` | Sprint5 5/9: versão de credencial, hash de token, validade, consumo atômico e índices de redefinição de senha. |
| 8 | `20261201_01_ajustes_finais_banco.sql` | Sprint5 6/9: confirmação de pagamento e equipe de manutenção opcionais; normaliza categoria e instala CHECK; remove leitores sem referências e inativa os demais, preservando perfil/enum; preenche emails ausentes dos dez clientes da fixture. |
| 9 | `20261207_01_gantt_sem_bloqueios_e_substatus_obra.sql` | Sprint5 7/9: converte Assistencia em Concluido + substatus Assistencia, adiciona substatus/CHECK/índice e o tipo de histórico MudancaSubStatus; remove as duas exclusões de agenda e cria GiST parcial não exclusivo para consultar sobreposições. |
| 10 | `20261208_01_fluxo_financeiro_e_tags.sql` | Sprint5 8/9: painéis/endereço/prazo opcionais; enums de quatro colunas e seis tags; liberação para obra, pagamento_tag e índices financeiros. Backfill de confirmados somente quando cria coluna_financeira. |
| 11 | `20261215_01_saneamento_historico_pos_obra.sql` | Sprint5 9/9: converte transições legadas de assistência em MudancaSubStatus sem campos de status; reconcilia a conclusão ausente, preservando cronologia, observações e proteção do histórico. Reaplicação não duplica eventos. |

O migrador serializa inicializações com advisory lock de sessão, liberado em finally; registra versão e checksum na mesma transação da fase. O baseline aceita `baseline-schema-v1`. Versões já registradas são conferidas pelo checksum. As fases Sprint5 confirmam separadamente, inclusive a inclusão de EmSolicitacao antes do corte.

```sql
SELECT version, checksum, aplicado_em
FROM schema_migrations ORDER BY version;
```

`04_catalogo_demonstracao.sql` é carga auxiliar, **não integra a contagem de migrations**. Antes do corte, o migrador só carrega a demonstração se o catálogo estiver vazio, existirem materiais sem produto e todos os materiais sem produto tiverem IDs entre 501 e 515. Em outras bases, reconciliar produto/status explicitamente. O runner carrega essa fixture após a fase 02 e antes da 03. A conversão temporal da fase 04 ainda pode recusar conflitos existentes nessa etapa; o estado final sem bloqueios chega com 07/12.

## Adaptações obrigatórias no Backend 2

### Programação — BancoDados.Programacoes.cs

- `SET CONSTRAINTS ex_instalador_periodo DEFERRED` **já foi removido na linha 314** na alteração da Entrega 1. A constraint não existe mais; não reintroduzir o comando.
- Converter `GarantirInstaladoresLivres` e seus consumidores para **avisos**, permitindo salvar sobreposições. Consultar `idx_equipe_integrante_usuario_periodo`, GiST não exclusivo sobre `(id_usuario, daterange(data_entrada, data_saida, '[]')) WHERE reserva_agenda`; usar o mesmo predicado e operador de sobreposição `&&`. O índice não impede conflitos nem os serializa.
- Revisar `StatusAptos`, ainda baseado em Separado/EmAndamento/Assistencia, para considerar **status Concluido + substatus Assistencia**. AssistenciaConcluida é substatus distinto. Ler também o substatus ao avaliar aptidão.
- `ex_programacao_equipe_periodo` e `ex_instalador_periodo` foram removidas. Não depender de SQLSTATE 23P01/HTTP 409 dessas restrições para conflitos de agenda. As validações restantes de vínculo, datas, perfil ativo e equipe temporal continuam vigentes.
- Tratar quantidade_paineis NULL também no cálculo de duração da programação, sem leitura GetInt32 incondicional; definir o tratamento funcional na API.

Inserir programação, equipe temporal e integrantes na mesma transação. `id_equipe` do integrante aponta para **equipe_temporal**, enquanto o campo legado da programação aponta para **equipe fixa** e aceita NULL. O trigger deriva programação, período, reserva e datas omitidas dos integrantes. Um usuário tem um único vínculo por equipe temporal.

Na reordenação, atualizar programação e integrantes na mesma transação, inclusive para renovar periodo_programacao quando as datas individuais permanecerem iguais. A FK de período continua adiável. Exclusão lógica da obra muda reserva_agenda para FALSE e propaga aos integrantes, preservando vínculos; não há reativação automática. Na conversão inicial, pessoas_previstas é o número conhecido de membros fixos, mínimo um; datas representam planejamento, sem atestar presença real.

### Obras — BancoDados.cs (LerObra/ListarObras/MoverStatus)

- Tratar **NULL** em `obra.quantidade_paineis`, `obra.endereco` e `pagamento.prazo_contratual_dias` em leituras, DTOs e escritas. `pagamento.data_confirmacao` também é opcional. Ausência de dados não deve virar zero/string vazia: valores presentes ainda precisam respeitar painéis > 0, endereço não vazio após btrim e prazo > 0.
- Expor e atualizar `obra.substatus_pos_conclusao`: NULL, Assistencia ou AssistenciaConcluida (mesmos nomes do frontend). Mudança de substatus grava MudancaSubStatus em historico_obra.
- Ao sair de Concluido, definir **substatus_pos_conclusao = NULL na mesma atualização** para respeitar `ck_obra_substatus_pos_conclusao`. Substatus preenchido exige status Concluido; status Concluido pode ter substatus NULL.
- Categoria aceita apenas NULL, Residencial ou Comercial. Manter filtros de exclusão lógica por excluida_em.

### Quadro Financeiro — #167–#170

Expor/operar `pagamento.coluna_financeira` (NN, default ObraAvulsa), com os quatro valores exatos:

| Coluna |
| --- |
| `ObraAvulsa` |
| `ObraComPagamentoEntrada` |
| `ObraComPagamentoAposInstalacao` |
| `PagamentoAposInstalacao` |

Expor/atualizar `pagamento.liberada_para_obra` (BOOLEAN NN, default TRUE), sem inferir seu valor da coluna ou da confirmação. O banco não impõe essa correspondência. No upgrade que cria a coluna, pagamentos já confirmados passam a ObraComPagamentoEntrada; reaplicações preservam movimentos posteriores.

Operar `pagamento_tag` como associação **N:N** entre pagamentos e seis tags do enum: `ContratoAssinado`, `AnaliseCredito`, `AgEmissaoNF`, `RegUCLibParecer`, `AgLiberacaoPagamento`, `Definitivo`. PK `(id_pagamento, tag)`, criado_em TIMESTAMPTZ default NOW(); cada pagamento admite 0..6 tags sem duplicatas. Remover pagamento apaga tags em cascata; pagamento é único por obra. Não existe tabela separada de tags.

### Materiais — #146

`produto` e `material` foram **preservados intactos pelas Entregas 1 e 2**. Manter o contrato do corte: enviar id_produto, id_obra e quantidade; banco exige produto/status, preenche tipo com nome do produto e custo com preço vigente, recusa produto inativo e exige EmSolicitacao na inclusão. id_produto não pode ser trocado depois; alterar o catálogo não muda lançamentos anteriores. Progressão de status e ocultação de custos por perfil pertencem à API.

### Equipes, manutenção, senha e registros

Responsável da equipe fixa é obrigatório e precisa constar em equipe_instalador; gravar ambos na mesma transação (FKs adiáveis). `manutencao.id_equipe` permanece opcional com FK RESTRICT para fallback legado. Pendente exige data_conclusao NULL; Concluida exige data preenchida.

Emitir token aleatório na API e armazenar apenas SHA-256 de 32 bytes, usuário e versão atual em token_redefinicao_senha. A validade é no máximo uma hora; chamar `consumir_token_redefinicao(hash)` e trocar o hash da senha na mesma transação. Retorno: ID ou NULL. Incluir versão no JWT e conferir com a atual; alteração de senha/perfil/ativo incrementa a versão no banco. Tratar tokens emitidos antes da adoção da versão.

Histórico e auditoria rejeitam UPDATE/DELETE; a API deve inserir os registros necessários. Comentário pode referenciar manutenção por FK opcional. Essas FKs não garantem por si mesmas a autorização do usuário nem a coerência entre a obra do comentário e a da manutenção.

## Verificação

```powershell
powershell -NoProfile -File tests/executar-banco-sprint5.ps1
```

O runner usa PostgreSQL 16 descartável, reconstrói o legado para os **44 objetos** de testes_integridade.sql, testa catálogo antes do corte e schema final após as nove fases Sprint5. Confere dump/restore, preservação de materiais, equivalência novo/upgrade, reaplicação das migrations de 07/12, 08/12 e 15/12 (histórico e sequência sem alterações), sobreposições concorrentes permitidas e consumo único concorrente de token. Não constitui teste dos fluxos Front/API nem do registro de versões pelo SchemaMigrator.

`tests/executar-backend1.ps1` cobre build e suítes Backend 1. O arquivo `tests/database/testes_integridade.sql` foi atualizado com cobertura condicional para `pagamento_tag`: 46 objetos no schema inicial, preservando compatibilidade com o inventário legado de 44 objetos usado pelo runner Sprint5. O runner `tests/executar-banco-sprint5.ps1` segue sendo o validador principal do estado final com todas as migrations. Veja [índices e testes](INDICES_E_TESTES.md).
