using System.Text;
using Npgsql;

namespace Backend.Api;

public sealed record PerfilCadastroBanco(int Id, string NomePerfil);
public sealed record UsuarioCriadoBanco(int Id, string Nome, string Email, string Perfil, int? EquipeId, bool Ativo);
public sealed record UsuarioListaBanco(int Id, string Nome, string Email, string Perfil, bool Ativo);
public sealed record ListaUsuariosBanco(int Page, int PageSize, long Total, List<UsuarioListaBanco> Itens);

public sealed partial class BancoDados
{
    // O perfil Leitor permanece no banco, mas ainda nao integra a matriz de cadastro (Q4).
    static readonly string[] PerfisCadastro =
        [Perfis.Administrador, Perfis.Engenharia, Perfis.Financeiro, Perfis.Instalador];

    public List<PerfilCadastroBanco> ListarPerfis()
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            SELECT id, nome_perfil::text FROM perfil_acesso
            WHERE nome_perfil::text = ANY(@perfis) ORDER BY id
            """, ("perfis", PerfisCadastro));
        using var leitor = comando.ExecuteReader();
        var perfis = new List<PerfilCadastroBanco>();
        while (leitor.Read())
            perfis.Add(new PerfilCadastroBanco(leitor.GetInt32(0), leitor.GetString(1)));
        return perfis;
    }

    // RF-01: fronteira unica de hash para cadastro. A senha nao e aparada nem retornada.
    public UsuarioCriadoBanco CriarUsuario(string? nome, string? email, string? senha, string? perfil, int? equipeId = null)
    {
        var nomeLimpo = nome?.Trim();
        var emailLimpo = email?.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(nomeLimpo) || nomeLimpo.Contains('\0') || nomeLimpo.Length is < 3 or > 200)
            throw ValidacaoUsuario("nome deve ter entre 3 e 200 caracteres.");
        if (string.IsNullOrWhiteSpace(emailLimpo) || emailLimpo.Contains('\0') || emailLimpo.Length > 200 || !Validacoes.EmailValido(emailLimpo))
            throw ValidacaoUsuario("Informe um e-mail valido com no maximo 200 caracteres.");
        if (string.IsNullOrWhiteSpace(senha) || senha.Contains('\0') || Encoding.UTF8.GetByteCount(senha) is < 6 or > 72)
            throw ValidacaoUsuario("senha deve ter entre 6 e 72 bytes UTF-8, sem caractere nulo.");
        if (perfil is null || !PerfisCadastro.Contains(perfil, StringComparer.Ordinal))
            throw ValidacaoUsuario("perfil deve ser Administrador, Engenharia, Financeiro ou InstaladorCampo.");
        var instalador = perfil == Perfis.Instalador;
        if (instalador && equipeId is <= 0)
            throw ValidacaoUsuario("equipeId deve ser positivo quando informado para InstaladorCampo.");
        if (!instalador && equipeId is not null)
            throw ValidacaoUsuario("equipeId deve ser nulo para os demais perfis.");

        try
        {
            using var conexao = Abrir();
            using var transacao = conexao.BeginTransaction();
            using var buscarPerfil = Comando(conexao, transacao,
                "SELECT id FROM perfil_acesso WHERE nome_perfil::text = @perfil FOR KEY SHARE", ("perfil", perfil));
            var perfilId = buscarPerfil.ExecuteScalar() as int?
                ?? throw ValidacaoUsuario("O perfil informado nao esta cadastrado no banco.");
            if (instalador && equipeId is not null)
            {
                using var buscarEquipe = Comando(conexao, transacao,
                    "SELECT id FROM equipe WHERE id = @equipe FOR KEY SHARE", ("equipe", equipeId));
                if (buscarEquipe.ExecuteScalar() is null)
                    throw new RegraVioladaException(404, "EQUIPE_NOT_FOUND", $"Equipe {equipeId} nao encontrada.");
            }

            var hash = BCrypt.Net.BCrypt.HashPassword(senha, workFactor: 12);
            using var inserir = Comando(conexao, transacao, """
                INSERT INTO usuario (nome, email, senha, id_perfil, id_equipe)
                VALUES (@nome, @email, @hash, @perfil, @equipe) RETURNING id, ativo
                """, ("nome", nomeLimpo), ("email", emailLimpo), ("hash", hash),
                ("perfil", perfilId), ("equipe", equipeId));
            int usuarioId;
            bool ativo;
            using (var leitor = inserir.ExecuteReader())
            {
                leitor.Read();
                usuarioId = leitor.GetInt32(0);
                ativo = leitor.GetBoolean(1);
            }
            if (instalador && equipeId is not null)
            {
                using var vincular = Comando(conexao, transacao,
                    "INSERT INTO equipe_instalador (id_equipe, id_usuario) VALUES (@equipe, @usuario)",
                    ("equipe", equipeId), ("usuario", usuarioId));
                vincular.ExecuteNonQuery();
            }
            transacao.Commit();
            return new UsuarioCriadoBanco(usuarioId, nomeLimpo, emailLimpo, perfil, equipeId, ativo);
        }
        catch (PostgresException erro) when (erro.SqlState == PostgresErrorCodes.UniqueViolation
            && erro.ConstraintName is "usuario_email_key" or "idx_usuario_email_busca")
        {
            // A restricao do banco tambem cobre duas insercoes concorrentes, sem depender de pre-consulta.
            throw new RegraVioladaException(409, "EMAIL_ALREADY_EXISTS", "E-mail ja cadastrado para outro usuario.");
        }
    }

    static RegraVioladaException ValidacaoUsuario(string mensagem) => new(400, "VALIDATION_ERROR", mensagem);

    const string ColunasUsuarioLista = "u.id, u.nome, u.email, p.nome_perfil::text, u.ativo";

    // Rota 6 (RF-22).
    public ListaUsuariosBanco ListarUsuarios(string? nome, string? perfil, bool? ativo, int page, int pageSize)
    {
        if (page < 1 || pageSize < 1)
            throw new RegraVioladaException(400, "INVALID_PARAMETER", "page e pageSize devem ser maiores ou iguais a 1.");
        if (perfil is not null && !PerfisCadastro.Contains(perfil, StringComparer.Ordinal))
            throw new RegraVioladaException(400, "INVALID_PARAMETER",
                "perfil deve ser Administrador, Engenharia, Financeiro ou InstaladorCampo.");
        if (nome?.Contains('\0') == true)
            throw new RegraVioladaException(400, "INVALID_PARAMETER", "nome nao pode conter caractere nulo.");
        var termo = string.IsNullOrWhiteSpace(nome) ? null : $"%{EscaparLike(nome.Trim())}%";
        const string filtro = """
             FROM usuario u JOIN perfil_acesso p ON p.id = u.id_perfil
            WHERE (@nome::text IS NULL OR u.nome ILIKE @nome ESCAPE '\')
              AND (@perfil::text IS NULL OR p.nome_perfil::text = @perfil)
              AND (@ativo::boolean IS NULL OR u.ativo = @ativo)
            """;
        using var conexao = Abrir();
        using var contar = Comando(conexao, "SELECT count(*)" + filtro, ("nome", termo), ("perfil", perfil), ("ativo", ativo));
        var total = (long)contar.ExecuteScalar()!;
        using var comando = Comando(conexao, "SELECT " + ColunasUsuarioLista + filtro
            + " ORDER BY u.id LIMIT @limite OFFSET @offset", ("nome", termo), ("perfil", perfil), ("ativo", ativo),
            ("limite", pageSize), ("offset", (long)(page - 1) * pageSize));
        using var leitor = comando.ExecuteReader();
        var itens = new List<UsuarioListaBanco>();
        while (leitor.Read()) itens.Add(LerUsuarioLista(leitor));
        return new ListaUsuariosBanco(page, pageSize, total, itens);
    }

    // Rota 8: campo omitido mantém o valor; mudar o perfil incrementa a versão da credencial (trigger) e derruba os tokens.
    public UsuarioListaBanco? EditarUsuario(int id, string? nome, string? email, string? perfil)
    {
        var nomeLimpo = nome?.Trim();
        var emailLimpo = email?.Trim().ToLowerInvariant();
        if (nome is not null && (nomeLimpo!.Contains('\0') || nomeLimpo.Length is < 3 or > 200))
            throw ValidacaoUsuario("nome deve ter entre 3 e 200 caracteres.");
        if (email is not null && (emailLimpo!.Contains('\0') || emailLimpo.Length > 200 || !Validacoes.EmailValido(emailLimpo)))
            throw ValidacaoUsuario("Informe um e-mail valido com no maximo 200 caracteres.");
        if (perfil is not null && !PerfisCadastro.Contains(perfil, StringComparer.Ordinal))
            throw ValidacaoUsuario("perfil deve ser Administrador, Engenharia, Financeiro ou InstaladorCampo.");
        try
        {
            using var conexao = Abrir();
            using var comando = Comando(conexao, """
                UPDATE usuario u SET nome = COALESCE(@nome, u.nome), email = COALESCE(@email, u.email),
                    id_perfil = COALESCE((SELECT id FROM perfil_acesso WHERE nome_perfil::text = @perfil), u.id_perfil)
                WHERE u.id = @id
                RETURNING u.id, u.nome, u.email,
                    (SELECT nome_perfil::text FROM perfil_acesso WHERE id = u.id_perfil), u.ativo
                """, ("id", id), ("nome", nomeLimpo), ("email", emailLimpo), ("perfil", perfil));
            using var leitor = comando.ExecuteReader();
            return leitor.Read() ? LerUsuarioLista(leitor) : null;
        }
        catch (PostgresException erro) when (erro.SqlState == PostgresErrorCodes.UniqueViolation
            && erro.ConstraintName is "usuario_email_key" or "idx_usuario_email_busca")
        {
            throw new RegraVioladaException(409, "EMAIL_ALREADY_EXISTS", "E-mail ja cadastrado para outro usuario.");
        }
    }

    // Rota 9: desativar derruba os tokens (trigger); reativar grava a nova senha gerada e libera o login.
    public UsuarioListaBanco? DefinirUsuarioAtivo(int id, bool ativo, string? novaSenhaHash)
    {
        using var conexao = Abrir();
        using var comando = Comando(conexao, """
            UPDATE usuario u SET ativo = @ativo, senha = COALESCE(@senha, u.senha),
                tentativas_login = CASE WHEN @ativo THEN 0 ELSE u.tentativas_login END,
                bloqueado_ate = CASE WHEN @ativo THEN NULL ELSE u.bloqueado_ate END
            WHERE u.id = @id
            RETURNING u.id, u.nome, u.email, (SELECT nome_perfil::text FROM perfil_acesso WHERE id = u.id_perfil), u.ativo
            """, ("id", id), ("ativo", ativo), ("senha", novaSenhaHash));
        using var leitor = comando.ExecuteReader();
        return leitor.Read() ? LerUsuarioLista(leitor) : null;
    }

    static UsuarioListaBanco LerUsuarioLista(NpgsqlDataReader leitor) => new(
        leitor.GetInt32(0), leitor.GetString(1), leitor.GetString(2), leitor.GetString(3), leitor.GetBoolean(4));
}
