using System.Data;
using Backend.Api.Exportacoes;
using Npgsql;

namespace Backend.Api;

public sealed partial class BancoDados
{
    static NpgsqlTransaction SnapshotExportacao(NpgsqlConnection conexao)
    {
        var transacao = conexao.BeginTransaction(IsolationLevel.RepeatableRead);
        using var comando = Comando(conexao, transacao, "SET TRANSACTION READ ONLY");
        comando.ExecuteNonQuery();
        return transacao;
    }

    public DocumentoFinanceiro ExportarFinanceiro(ContextoExportacao contexto)
    {
        using var conexao = Abrir();
        using var transacao = SnapshotExportacao(conexao);
        using var comando = Comando(conexao, transacao, """
            SELECT o.id, c.nome,
                   CASE WHEN o.status = 'MaterialComprado' AND NOT EXISTS (
                       SELECT 1 FROM material m WHERE m.id_obra = o.id AND m.status_logistico::text <> 'EmSolicitacao'
                   ) THEN 'AguardandoCompra' ELSE o.status::text END,
                   o.quantidade_paineis,
                   COALESCE(o.data_inicio_real, o.data_inicio_estimada),
                   r.valor_obra, r.custo_mao_obra, r.custo_insumos, r.custo_total
            FROM obra o JOIN cliente c ON c.id = o.id_cliente
                LEFT JOIN relatorio_custo r ON r.id_obra = o.id
            WHERE o.excluida_em IS NULL
                AND (@inicio::date IS NULL OR COALESCE(o.data_inicio_real, o.data_inicio_estimada) >= @inicio)
                AND (@fim::date IS NULL OR COALESCE(o.data_inicio_real, o.data_inicio_estimada) <= @fim)
            ORDER BY o.id LIMIT 1001
            """, ("inicio", contexto.Inicio), ("fim", contexto.Fim));
        var linhas = new List<LinhaFinanceira>();
        using (var leitor = comando.ExecuteReader())
        {
            while (leitor.Read())
            {
                decimal? Valor(int i) => leitor.IsDBNull(i) ? null : leitor.GetDecimal(i);
                linhas.Add(new(leitor.GetInt32(0), leitor.GetString(1), leitor.GetString(2),
                    leitor.IsDBNull(3) ? null : leitor.GetInt32(3), Data(leitor, 4), Valor(5), Valor(6), Valor(7), Valor(8)));
            }
        }
        var documento = PrepararExportacao.Financeiro(contexto, linhas);
        transacao.Commit();
        return documento;
    }

    public DocumentoCronograma ExportarCronograma(ContextoExportacao contexto)
    {
        using var conexao = Abrir();
        using var transacao = SnapshotExportacao(conexao);
        var programacoes = ProgramacoesExportacao(conexao, transacao, contexto.Inicio, contexto.Fim, null);
        transacao.Commit();
        return new(contexto, programacoes);
    }

    public DocumentoInstalacao? ExportarInstalacao(int obraId, ContextoExportacao contexto)
    {
        using var conexao = Abrir();
        using var transacao = SnapshotExportacao(conexao);
        string cliente, status;
        string? endereco, descricao;
        using (var comando = Comando(conexao, transacao, """
            SELECT c.nome, o.endereco, o.status::text, o.descricao
            FROM obra o JOIN cliente c ON c.id = o.id_cliente
            WHERE o.id = @id AND o.excluida_em IS NULL
            """, ("id", obraId)))
        {
            using var leitor = comando.ExecuteReader();
            if (!leitor.Read()) return null;
            cliente = leitor.GetString(0); endereco = Texto(leitor, 1); status = leitor.GetString(2);
            descricao = Texto(leitor, 3);
        }
        var materiais = new List<MaterialExportacao>();
        using (var comando = Comando(conexao, transacao, """
            SELECT m.id, m.tipo, p.tipo, m.quantidade, p.unidade, m.status_logistico::text, p.nome
            FROM material m JOIN produto p ON p.id = m.id_produto
            WHERE m.id_obra = @id ORDER BY m.id LIMIT 1001
            """, ("id", obraId)))
        {
            using var leitor = comando.ExecuteReader();
            while (leitor.Read()) materiais.Add(new(leitor.GetInt32(0), leitor.GetString(1), leitor.GetString(2),
                leitor.GetInt32(3), leitor.GetString(4), leitor.GetString(5), leitor.GetString(6)));
        }
        PrepararExportacao.ConferirLimite(materiais.Count);
        var programacoes = ProgramacoesExportacao(conexao, transacao, null, null, obraId);
        var documento = new DocumentoInstalacao(contexto, obraId, cliente, endereco, status, descricao, materiais, programacoes);
        PrepararExportacao.ConferirInstalacao(documento);
        transacao.Commit();
        return documento;
    }

    static IReadOnlyList<ProgramacaoExportacao> ProgramacoesExportacao(NpgsqlConnection conexao, NpgsqlTransaction transacao,
        DateOnly? inicio, DateOnly? fim, int? obraId)
    {
        var linhas = new List<(int Id, int ObraId, DateOnly Inicio, DateOnly Fim, int Prioridade, int Previstas)>();
        using (var comando = Comando(conexao, transacao, """
            SELECT p.id, p.id_obra, p.data_inicio, p.data_fim, COALESCE(p.prioridade, 1), COALESCE(e.pessoas_previstas, 0)
            FROM programacao_obra p JOIN obra o ON o.id = p.id_obra
                LEFT JOIN equipe_temporal e ON e.id_programacao = p.id
            WHERE o.excluida_em IS NULL AND (@obra::int IS NULL OR p.id_obra = @obra)
                AND (@inicio::date IS NULL OR p.data_fim >= @inicio)
                AND (@fim::date IS NULL OR p.data_inicio <= @fim)
            ORDER BY p.data_inicio, p.prioridade, p.id LIMIT 1001
            """, ("obra", obraId), ("inicio", inicio), ("fim", fim)))
        {
            using var leitor = comando.ExecuteReader();
            while (leitor.Read()) linhas.Add((leitor.GetInt32(0), leitor.GetInt32(1), leitor.GetFieldValue<DateOnly>(2),
                leitor.GetFieldValue<DateOnly>(3), leitor.GetInt32(4), leitor.GetInt32(5)));
        }
        PrepararExportacao.ConferirLimite(linhas.Count);
        var integrantes = linhas.ToDictionary(p => p.Id, _ => new List<IntegranteExportacao>());
        if (linhas.Count > 0)
        {
            using var comando = Comando(conexao, transacao, """
                SELECT i.id_programacao, u.id, u.nome, i.data_entrada, i.data_saida
                FROM equipe_integrante i JOIN usuario u ON u.id = i.id_usuario
                WHERE i.id_programacao = ANY(@ids) ORDER BY i.id_programacao, i.data_entrada, u.nome, u.id LIMIT 10001
                """, ("ids", linhas.Select(p => p.Id).ToArray()));
            using var leitor = comando.ExecuteReader();
            var total = 0;
            while (leitor.Read())
            {
                PrepararExportacao.ConferirLimite(++total, PrepararExportacao.MaxVinculos);
                integrantes[leitor.GetInt32(0)].Add(new(leitor.GetInt32(1), PrepararExportacao.Texto(leitor.GetString(2)),
                    leitor.GetFieldValue<DateOnly>(3), leitor.GetFieldValue<DateOnly>(4)));
            }
        }
        var resultado = linhas.Select(p => new ProgramacaoExportacao(p.Id, p.ObraId, p.Inicio, p.Fim, p.Prioridade,
            p.Previstas, integrantes[p.Id])).ToArray();
        PrepararExportacao.ConferirProgramacoes(resultado);
        return resultado;
    }
}
