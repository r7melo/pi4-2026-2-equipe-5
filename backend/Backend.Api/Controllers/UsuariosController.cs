using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Gestão de usuários (RF-01, RF-22). Só o Administrador.
[ApiController]
[Route("api/usuarios")]
[Authorize(Roles = Perfis.Administrador)]
public class UsuariosController(BancoDados banco, Email email, IConfiguration config) : ControllerBase
{
    public record UsuarioEntrada(string? Nome, string? Email, string? Perfil);
    public record AtivoEntrada(bool? Ativo);

    /// <summary>Lista os usuários com nome, e-mail, perfil e situação (rota 6).</summary>
    /// <param name="nome">Parte do nome.</param>
    /// <param name="perfil">Administrador, Engenharia, Financeiro ou InstaladorCampo.</param>
    /// <param name="ativo">true ou false.</param>
    /// <param name="page">Página, a partir de 1.</param>
    /// <param name="pageSize">Itens por página.</param>
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    public IActionResult Listar(string? nome, string? perfil, bool? ativo, int page = 1, int pageSize = 20) =>
        Executar(() => Ok(banco.ListarUsuarios(nome, perfil, ativo, page, pageSize)));

    /// <summary>Cadastra usuário de qualquer perfil (rota 7). A senha inicial é gerada e enviada por e-mail.</summary>
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public IActionResult Criar(UsuarioEntrada e) => Executar(() =>
    {
        var senha = GerarSenha();
        var criado = banco.CriarUsuario(e.Nome, e.Email, senha, e.Perfil);
        EnviarSenha(criado.Email, criado.Nome, senha, "Seu acesso foi criado");
        return Created($"/api/usuarios/{criado.Id}",
            new UsuarioListaBanco(criado.Id, criado.Nome, criado.Email, criado.Perfil, criado.Ativo));
    });

    /// <summary>Edita nome, e-mail e perfil (rota 8). Mudar o perfil invalida os tokens do usuário.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status409Conflict)]
    public IActionResult Editar(int id, UsuarioEntrada e) => Executar(() =>
        banco.EditarUsuario(id, e.Nome, e.Email, e.Perfil) is { } usuario ? Ok(usuario) : NaoEncontrado(id));

    /// <summary>Desativa ou reativa o usuário (rota 9). Reativar envia nova senha por e-mail.</summary>
    /// <remarks>Desativar invalida todos os tokens. O administrador não pode desativar a si mesmo.</remarks>
    [HttpPatch("{id:int}/ativo")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult DefinirAtivo(int id, AtivoEntrada e)
    {
        if (e.Ativo is not bool ativo)
            return Erro.Criar(400, "VALIDATION_ERROR", "ativo é obrigatório (true ou false).");
        if (!ativo && id == this.UsuarioAtualId())
            return Erro.Criar(400, "VALIDATION_ERROR", "Você não pode desativar o seu próprio usuário.");
        var senha = ativo ? GerarSenha() : null;
        var usuario = banco.DefinirUsuarioAtivo(id, ativo,
            senha is null ? null : BCrypt.Net.BCrypt.HashPassword(senha, workFactor: 12));
        if (usuario is null) return NaoEncontrado(id);
        if (senha is not null) EnviarSenha(usuario.Email, usuario.Nome, senha, "Seu acesso foi reativado");
        return Ok(usuario);
    }

    void EnviarSenha(string para, string nome, string senha, string motivo)
    {
        var frontend = (config["FRONTEND_URL"] ?? "http://localhost:3000").TrimEnd('/');
        email.EnviarEmSegundoPlano(para, $"{motivo} - ZL Engenharia Solar",
            $"Olá, {nome}.\n\n{motivo}. Sua senha provisória é:\n\n{senha}\n\n" +
            $"Entre em {frontend}/login e troque a senha em Configurações.");
    }

    // Atende à política do RF-21 (8+ caracteres com maiúscula, minúscula e número).
    static string GerarSenha()
    {
        const string letras = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
        string senha;
        do senha = RandomNumberGenerator.GetString(letras, 12);
        while (!senha.Any(char.IsUpper) || !senha.Any(char.IsLower) || !senha.Any(char.IsDigit));
        return senha;
    }

    static ObjectResult NaoEncontrado(int id) => Erro.Criar(404, "USUARIO_NOT_FOUND", $"Usuário {id} não encontrado.");

    static IActionResult Executar(Func<IActionResult> acao)
    {
        try { return acao(); }
        catch (RegraVioladaException ex) { return Erro.Criar(ex.Status, ex.Code, ex.Message); }
    }
}
