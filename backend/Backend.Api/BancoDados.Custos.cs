using Npgsql;

namespace Backend.Api;

// ProdutoNome vem de material.tipo, que o banco preenche com o nome do produto na inclusão.
public sealed record ItemCustoBanco(int Id, string ProdutoNome, int Quantidade, decimal? CustoUnitario);
public sealed record CustosObraBanco(int ObraId, decimal? CustoMaoObra, decimal? CustoInsumos,
    decimal? ValorObra, bool PrecificacaoCompleta, List<ItemCustoBanco> Materiais,
    DateOnly? DataConfirmacaoPagamento = null, string? ColunaFinanceira = null, bool? LiberadaParaObra = null,
    string[]? Tags = null);
// Card do quadro financeiro (#170).
public sealed record CardFinanceiroBanco(int ObraId, string ClienteNome, string Status, string? SubStatusPosObra,
    string ColunaFinanceira, bool LiberadaParaObra, string[] Tags, decimal? ValorObra, DateOnly? DataConfirmacaoPagamento);
// Campos nulos mantêm o valor atual; tags, quando vêm, substituem o conjunto inteiro.
public sealed record FinanceiroEntradaBanco(string? ColunaFinanceira, bool? LiberadaParaObra, string[]? Tags);
public sealed record BalancoMaterialBanco(string Tipo, int? QuantidadeUtilizada, int QuantidadeComprada);
public sealed record RelatorioCustoBanco(int ObraId, decimal CustoMaoObra, decimal CustoInsumos,
    decimal CustoTotal, List<BalancoMaterialBanco> BalancoMateriais);
public sealed record DreObraBanco(int ObraId, decimal ValorObra, decimal CustoMaoObra,
    decimal CustoInsumos, decimal CustoTotal, decimal Resultado);

public sealed partial class BancoDados
{
    const decimal LimiteMonetarioBanco = 9999999999.99m;

    public CustosObraBanco? BuscarCustosObra(int obraId)
    {
        using var conexao = Abrir();
        return BuscarCustosObra(conexao, null, obraId);
    }

    static CustosObraBanco? BuscarCustosObra(NpgsqlConnection conexao, NpgsqlTransaction? transacao, int obraId)
    {
        decimal? mao, insumos, valor;
        DateOnly? confirmacao;
        string? coluna;
        bool? liberada;
        string[]? tags;
        using (var comando = Comando(conexao, $"""
            SELECT r.custo_mao_obra, r.custo_insumos, r.valor_obra, pg.data_confirmacao,
                   pg.coluna_financeira::text, pg.liberada_para_obra, {TagsDoPagamento}
            FROM obra o LEFT JOIN relatorio_custo r ON r.id_obra = o.id
                LEFT JOIN pagamento pg ON pg.id_obra = o.id
            WHERE o.id = @obra AND o.excluida_em IS NULL
            """, ("obra", obraId)))
        {
            comando.Transaction = transacao;
            using var leitor = comando.ExecuteReader();
            if (!leitor.Read()) return null;
            mao = leitor.IsDBNull(0) ? null : leitor.GetDecimal(0);
            insumos = leitor.IsDBNull(1) ? null : leitor.GetDecimal(1);
            valor = leitor.IsDBNull(2) ? null : leitor.GetDecimal(2);
            confirmacao = leitor.IsDBNull(3) ? null : leitor.GetFieldValue<DateOnly>(3);
            coluna = Texto(leitor, 4);
            liberada = leitor.IsDBNull(5) ? null : leitor.GetBoolean(5);
            tags = leitor.IsDBNull(6) ? null : leitor.GetFieldValue<string[]>(6);
        }
        var materiais = new List<ItemCustoBanco>();
        using (var comando = Comando(conexao,
            "SELECT id, tipo, quantidade, custo_unitario FROM material WHERE id_obra = @obra ORDER BY id", ("obra", obraId)))
        {
            comando.Transaction = transacao;
            using var leitor = comando.ExecuteReader();
            while (leitor.Read()) materiais.Add(new(leitor.GetInt32(0), leitor.GetString(1), leitor.GetInt32(2),
                leitor.IsDBNull(3) ? null : leitor.GetDecimal(3)));
        }
        return new(obraId, mao, insumos, valor, mao is not null && insumos is not null && valor is not null, materiais,
            confirmacao, coluna, liberada, tags);
    }

    // Tags na ordem do enum; pagamento sem tags dá lista vazia.
    const string TagsDoPagamento =
        "COALESCE((SELECT array_agg(t.tag::text ORDER BY t.tag) FROM pagamento_tag t WHERE t.id_pagamento = pg.id), '{}')";

    public List<CardFinanceiroBanco> ListarQuadroFinanceiro()
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, $"""
            SELECT o.id, c.nome, o.status::text, o.substatus_pos_conclusao::text, pg.coluna_financeira::text,
                   pg.liberada_para_obra, {TagsDoPagamento}, r.valor_obra, pg.data_confirmacao
            FROM obra o JOIN cliente c ON c.id = o.id_cliente JOIN pagamento pg ON pg.id_obra = o.id
                LEFT JOIN relatorio_custo r ON r.id_obra = o.id
            WHERE o.excluida_em IS NULL
            ORDER BY pg.coluna_financeira, o.id
            """);
        using var leitor = comando.ExecuteReader();
        var cards = new List<CardFinanceiroBanco>();
        while (leitor.Read())
            cards.Add(new(leitor.GetInt32(0), leitor.GetString(1), leitor.GetString(2), Texto(leitor, 3), leitor.GetString(4),
                leitor.GetBoolean(5), leitor.GetFieldValue<string[]>(6), leitor.IsDBNull(7) ? null : leitor.GetDecimal(7),
                Data(leitor, 8)));
        return cards;
    }

    // Campos nulos representam omissao: preservam o atual, sem converter ausencia em zero.
    public CustosObraBanco? AtualizarCustosObra(int obraId, decimal? custoMaoObra,
        decimal? custoInsumos, decimal? valorObra, int usuarioId, DateOnly? dataConfirmacaoPagamento = null,
        FinanceiroEntradaBanco? financeiro = null)
    {
        foreach (var valor in new[] { custoMaoObra, custoInsumos, valorObra })
            if (valor is < 0 or > LimiteMonetarioBanco || (valor is not null && decimal.Round(valor.Value, 2) != valor))
                throw new RegraVioladaException(400, "VALIDATION_ERROR", "Valores devem ser nao negativos, ter ate duas casas e caber em NUMERIC(12,2).");
        using var conexao = Abrir();
        using var transacao = conexao.BeginTransaction();
        using (var obra = Comando(conexao, transacao,
            "SELECT id FROM obra WHERE id = @obra AND excluida_em IS NULL FOR UPDATE", ("obra", obraId)))
            if (obra.ExecuteScalar() is null) return null;
        var anterior = BuscarCustosObra(conexao, transacao, obraId)!;
        var mao = custoMaoObra ?? anterior.CustoMaoObra;
        var insumos = custoInsumos ?? anterior.CustoInsumos;
        var valorNovo = valorObra ?? anterior.ValorObra;
        if (mao + insumos > LimiteMonetarioBanco)
            throw new RegraVioladaException(400, "VALIDATION_ERROR", "O custo total excede a capacidade NUMERIC(12,2) do banco.");
        using (var comando = Comando(conexao, transacao, """
            INSERT INTO relatorio_custo (id_obra, custo_mao_obra, custo_insumos, valor_obra)
            VALUES (@obra, @mao, @insumos, @valor)
            ON CONFLICT (id_obra) DO UPDATE SET custo_mao_obra = EXCLUDED.custo_mao_obra,
                custo_insumos = EXCLUDED.custo_insumos, valor_obra = EXCLUDED.valor_obra
            """, ("obra", obraId), ("mao", mao), ("insumos", insumos), ("valor", valorNovo)))
            comando.ExecuteNonQuery();
        if (dataConfirmacaoPagamento is not null)
        {
            using var pagamento = Comando(conexao, transacao,
                "UPDATE pagamento SET data_confirmacao = @data WHERE id_obra = @obra",
                ("data", dataConfirmacaoPagamento), ("obra", obraId));
            if (pagamento.ExecuteNonQuery() == 0)
                throw new RegraVioladaException(400, "VALIDATION_ERROR",
                    "A obra nao tem pagamento cadastrado para registrar a data de confirmacao.");
        }
        if (financeiro is { ColunaFinanceira: not null } or { LiberadaParaObra: not null })
        {
            using var pagamento = Comando(conexao, transacao, """
                UPDATE pagamento SET coluna_financeira = COALESCE(CAST(@coluna AS coluna_financeira_enum), coluna_financeira),
                                     liberada_para_obra = COALESCE(@liberada, liberada_para_obra)
                WHERE id_obra = @obra
                """, ("coluna", financeiro.ColunaFinanceira), ("liberada", financeiro.LiberadaParaObra), ("obra", obraId));
            if (pagamento.ExecuteNonQuery() == 0)
                throw new RegraVioladaException(400, "VALIDATION_ERROR", "A obra nao tem pagamento cadastrado.");
        }
        if (financeiro?.Tags is { } tags)
        {
            // Mantém criado_em das tags que continuam; apaga as que saíram e inclui as novas.
            using var trocar = Comando(conexao, transacao, """
                WITH pg AS (SELECT id FROM pagamento WHERE id_obra = @obra),
                apagadas AS (DELETE FROM pagamento_tag t USING pg
                             WHERE t.id_pagamento = pg.id AND NOT (t.tag::text = ANY(@tags)))
                INSERT INTO pagamento_tag (id_pagamento, tag)
                SELECT pg.id, CAST(tag AS tag_financeira_enum) FROM pg, unnest(@tags) AS tag
                ON CONFLICT DO NOTHING
                """, ("obra", obraId), ("tags", tags));
            trocar.ExecuteNonQuery();
        }
        using (var historico = Comando(conexao, transacao, """
            INSERT INTO historico_obra (tipo_acao, observacao, id_obra, id_usuario, data_alteracao)
            VALUES ('AlteracaoFinanceira', 'Custos e precificacao da obra atualizados.', @obra, @usuario, timezone('UTC', now()))
            """, ("obra", obraId), ("usuario", usuarioId)))
            historico.ExecuteNonQuery();
        Auditar(conexao, transacao, usuarioId, "AlteracaoFinanceira", "obra", obraId,
            new { custoMaoObra = mao, custoInsumos = insumos, valorObra = valorNovo,
                dataConfirmacaoPagamento = dataConfirmacaoPagamento ?? anterior.DataConfirmacaoPagamento,
                colunaFinanceira = financeiro?.ColunaFinanceira ?? anterior.ColunaFinanceira,
                liberadaParaObra = financeiro?.LiberadaParaObra ?? anterior.LiberadaParaObra,
                tags = financeiro?.Tags ?? anterior.Tags });
        var resultado = BuscarCustosObra(conexao, transacao, obraId)!;
        transacao.Commit();
        return resultado;
    }

    public DreObraBanco? BuscarDreObra(int obraId)
    {
        using var conexao = Abrir();
        return ApurarDre(conexao, obraId);
    }

    static DreObraBanco? ApurarDre(NpgsqlConnection conexao, int obraId)
    {
        using var comando = Comando(conexao, """
            SELECT o.status::text, r.custo_mao_obra, r.custo_insumos, r.valor_obra, r.custo_total
            FROM obra o LEFT JOIN relatorio_custo r ON r.id_obra = o.id
            WHERE o.id = @obra AND o.excluida_em IS NULL
            """, ("obra", obraId));
        using var leitor = comando.ExecuteReader();
        if (!leitor.Read()) return null;
        if (leitor.GetString(0) != "Concluido")
            throw new RegraVioladaException(400, "VALIDATION_ERROR", "A apuracao exige obra concluida.");
        if (Enumerable.Range(1, 4).Any(leitor.IsDBNull))
            throw new RegraVioladaException(400, "VALIDATION_ERROR", "A precificacao da obra esta incompleta.");
        var total = leitor.GetDecimal(4);
        var valor = leitor.GetDecimal(3);
        return new(obraId, valor, leitor.GetDecimal(1), leitor.GetDecimal(2), total, valor - total);
    }

    public RelatorioCustoBanco? BuscarRelatorioCusto(int obraId)
    {
        using var conexao = Abrir();
        var dre = ApurarDre(conexao, obraId);
        if (dre is null) return null;
        var materiais = new List<BalancoMaterialBanco>();
        using var comando = Comando(conexao,
            "SELECT tipo, quantidade_utilizada, quantidade FROM material WHERE id_obra = @obra ORDER BY id", ("obra", obraId));
        using var leitor = comando.ExecuteReader();
        while (leitor.Read()) materiais.Add(new(leitor.GetString(0), leitor.IsDBNull(1) ? null : leitor.GetInt32(1), leitor.GetInt32(2)));
        return new(obraId, dre.CustoMaoObra, dre.CustoInsumos, dre.CustoTotal, materiais);
    }
}
