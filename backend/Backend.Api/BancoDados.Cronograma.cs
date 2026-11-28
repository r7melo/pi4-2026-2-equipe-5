namespace Backend.Api;

public sealed record CronogramaCompartilhadoBanco(DateOnly DataInicio, DateOnly DataFim);

// RF-16: link público do cronograma. Só o SHA-256 do token fica no banco, como nos tokens de senha.
public sealed partial class BancoDados
{
    public static readonly TimeSpan ValidadeCronogramaCompartilhado = TimeSpan.FromDays(30);

    public DateTime CriarCronogramaCompartilhado(string tokenHash, DateOnly inicio, DateOnly fim, int usuarioId)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            INSERT INTO cronograma_compartilhado (token, data_inicio, data_fim, expira_em, id_usuario)
            VALUES (@token, @inicio, @fim, now() + @validade, @usuario) RETURNING expira_em
            """, ("token", tokenHash), ("inicio", inicio), ("fim", fim),
            ("validade", ValidadeCronogramaCompartilhado), ("usuario", usuarioId));
        return ((DateTime)comando.ExecuteScalar()!).ToUniversalTime();
    }

    // null quando o token não existe ou expirou.
    public CronogramaCompartilhadoBanco? BuscarCronogramaCompartilhado(string tokenHash)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao,
            "SELECT data_inicio, data_fim FROM cronograma_compartilhado WHERE token = @token AND expira_em > now()",
            ("token", tokenHash));
        using var leitor = comando.ExecuteReader();
        return leitor.Read()
            ? new(leitor.GetFieldValue<DateOnly>(0), leitor.GetFieldValue<DateOnly>(1))
            : null;
    }
}
