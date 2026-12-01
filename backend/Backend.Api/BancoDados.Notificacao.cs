namespace Backend.Api;

public sealed record ContatoConclusaoBanco(string ClienteNome, string? ClienteEmail, string Endereco);

public sealed partial class BancoDados
{
    // RF-13: destinatário do e-mail de conclusão (cliente da obra).
    public ContatoConclusaoBanco? BuscarContatoConclusao(int obraId)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            SELECT c.nome, c.email, o.endereco
            FROM obra o JOIN cliente c ON c.id = o.id_cliente WHERE o.id = @id
            """, ("id", obraId));
        using var leitor = comando.ExecuteReader();
        return leitor.Read()
            ? new(leitor.GetString(0), leitor.IsDBNull(1) ? null : leitor.GetString(1), leitor.GetString(2))
            : null;
    }
}
