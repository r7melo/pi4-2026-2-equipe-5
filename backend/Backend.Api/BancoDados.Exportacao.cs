namespace Backend.Api;

// Dados das exportações (RF-15). RNF-05: no máximo 1.000 registros por arquivo.
public sealed partial class BancoDados
{
    public const int LimiteExportacao = 1000;

    // Rota 35, tipo financeiro: obras ativas cuja data de início (real ou estimada) cai no período.
    public List<object?[]> LinhasRelatorioFinanceiro(DateOnly? inicio, DateOnly? fim)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            SELECT o.id, c.nome, o.status::text, COALESCE(o.data_inicio_real, o.data_inicio_estimada),
                   pg.data_confirmacao, r.valor_obra, r.custo_mao_obra, r.custo_insumos, r.custo_total
            FROM obra o JOIN cliente c ON c.id = o.id_cliente
                LEFT JOIN relatorio_custo r ON r.id_obra = o.id LEFT JOIN pagamento pg ON pg.id_obra = o.id
            WHERE o.excluida_em IS NULL
              AND (@inicio::date IS NULL OR COALESCE(o.data_inicio_real, o.data_inicio_estimada) >= @inicio)
              AND (@fim::date IS NULL OR COALESCE(o.data_inicio_real, o.data_inicio_estimada) <= @fim)
            ORDER BY o.id LIMIT @limite
            """, ("inicio", inicio), ("fim", fim), ("limite", LimiteExportacao));
        using var leitor = comando.ExecuteReader();
        var linhas = new List<object?[]>();
        while (leitor.Read())
        {
            decimal? Valor(int i) => leitor.IsDBNull(i) ? null : leitor.GetDecimal(i);
            var valor = Valor(5);
            var total = Valor(8);
            linhas.Add([leitor.GetInt32(0), leitor.GetString(1), leitor.GetString(2),
                leitor.IsDBNull(3) ? null : leitor.GetFieldValue<DateOnly>(3),
                leitor.IsDBNull(4) ? null : leitor.GetFieldValue<DateOnly>(4),
                valor, Valor(6), Valor(7), total, valor - total]);
        }
        return linhas;
    }

    // Rota 36: cabeçalho da instalação, sem valores (RF-26). null quando a obra não existe ou foi excluída.
    public (string Cliente, string Endereco, string Status, string? Instrucoes, string? Projeto)? CabecalhoInstalacao(int obraId)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            SELECT c.nome, o.endereco, o.status::text, o.instrucoes, o.projeto_arquivo
            FROM obra o JOIN cliente c ON c.id = o.id_cliente WHERE o.id = @id AND o.excluida_em IS NULL
            """, ("id", obraId));
        using var leitor = comando.ExecuteReader();
        if (!leitor.Read()) return null;
        return (leitor.GetString(0), leitor.GetString(1), leitor.GetString(2),
            leitor.IsDBNull(3) ? null : leitor.GetString(3), leitor.IsDBNull(4) ? null : leitor.GetString(4));
    }

    public List<object?[]> KitInstalacao(int obraId)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            SELECT p.nome, p.tipo, m.quantidade, p.unidade, m.status_logistico::text
            FROM material m JOIN produto p ON p.id = m.id_produto WHERE m.id_obra = @id ORDER BY m.id
            """, ("id", obraId));
        using var leitor = comando.ExecuteReader();
        var linhas = new List<object?[]>();
        while (leitor.Read())
            linhas.Add([leitor.GetString(0), leitor.GetString(1), leitor.GetInt32(2), leitor.GetString(3), leitor.GetString(4)]);
        return linhas;
    }
}
