using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Módulo do instalador de campo (RF-19, RN-04): só obras cujas equipes ele integra ou integrou, sem valores.
// O usuário vem sempre do token, nunca de parâmetro da requisição.
[ApiController]
[Route("api/instalador")]
[Authorize(Roles = Perfis.Instalador)]
public class InstaladorController(BancoDados banco) : ControllerBase
{
    /// <summary>Instalações das equipes do usuário logado, com o período em que ele está escalado (rota 37, RF-19).</summary>
    [HttpGet("instalacoes")]
    [ProducesResponseType(typeof(List<InstalacaoListaBanco>), StatusCodes.Status200OK)]
    public IActionResult ListarInstalacoes() => Ok(banco.ListarInstalacoes(this.UsuarioAtualId()));

    /// <summary>Detalhe da instalação: kit sem preços, endereço, projeto, instruções e link de navegação (rota 38, RF-19).</summary>
    /// <remarks>Obra inexistente responde 404; obra de outra equipe responde 403 e grava o audit_log (matriz de rotas, 04-regras-negocio.md).</remarks>
    [HttpGet("instalacoes/{obraId:int}")]
    [ProducesResponseType(typeof(InstalacaoDetalheSaida), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult DetalharInstalacao(int obraId)
    {
        var detalhe = banco.BuscarInstalacao(obraId, this.UsuarioAtualId());
        if (detalhe is null)
            return banco.BuscarObra(obraId) is null
                ? Erro.Criar(404, "OBRA_NOT_FOUND", $"Obra {obraId} não encontrada.")
                : this.ObraDeOutraEquipe(obraId);
        return Ok(new InstalacaoDetalheSaida(detalhe.ObraId, detalhe.ClienteNome, detalhe.Endereco,
            LinkNavegacao(detalhe.Endereco), detalhe.Kit, detalhe.Projeto, detalhe.Instrucoes));
    }

    /// <summary>Lista as manutenções das obras cujas equipes o usuário logado integra ou integrou (rota 39, RF-05 e RF-19).</summary>
    /// <remarks>Vínculo pela equipe temporal (equipe_integrante); a equipe fixa da manutenção vale para os dados antigos.</remarks>
    /// <param name="status">Opcional: <c>Pendente</c> ou <c>Concluida</c>.</param>
    [HttpGet("manutencoes")]
    [ProducesResponseType(typeof(List<ManutencaoBanco>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    public IActionResult ListarManutencoes(string? status)
    {
        try
        {
            return Ok(banco.ListarManutencoesInstalador(this.UsuarioAtualId(), status));
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }

    // "Abrir rota": o app de mapas do celular abre a busca pelo endereço.
    static string LinkNavegacao(string endereco) =>
        "https://www.google.com/maps/search/?api=1&query=" + WebUtility.UrlEncode(endereco);

    public sealed record InstalacaoDetalheSaida(int ObraId, string ClienteNome, string Endereco, string LinkNavegacao,
        List<KitInstalacaoBanco> Kit, ProjetoInstalacaoBanco Projeto, string? Instrucoes);
}
