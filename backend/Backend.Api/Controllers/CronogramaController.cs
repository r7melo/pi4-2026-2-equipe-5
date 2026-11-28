using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Cronograma compartilhado (RF-16): link público, somente leitura, sem cliente, custos nem usuários (RF-26).
[ApiController]
[Route("api/cronograma/compartilhado")]
public class CronogramaController(BancoDados banco) : ControllerBase
{
    public record CompartilharEntrada(DateOnly? DataInicio, DateOnly? DataFim);
    public record LinkSaida(string Token, string Url, DateTime ExpiraEm);
    public record EquipePublicaSaida(int PessoasPrevistas, int PessoasAlocadas, int PessoasFaltantes, int PessoaDia);
    public record ProgramacaoPublicaSaida(int Id, int ObraId, DateOnly DataInicio, DateOnly DataFim, int Prioridade,
        decimal? DuracaoEstimadaDias, EquipePublicaSaida Equipe);

    /// <summary>Gera o link público do cronograma para o período (rota 42). O link vale 30 dias.</summary>
    [Authorize(Roles = Perfis.Gestao)]
    [HttpPost]
    [ProducesResponseType(typeof(LinkSaida), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    public IActionResult Gerar(CompartilharEntrada e)
    {
        if (e.DataInicio is not DateOnly inicio || e.DataFim is not DateOnly fim)
            return Erro.Criar(400, "VALIDATION_ERROR", "Informe dataInicio e dataFim do período.");
        if (fim < inicio)
            return Erro.Criar(400, "VALIDATION_ERROR", "dataFim não pode ser anterior a dataInicio.");
        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        var expiraEm = banco.CriarCronogramaCompartilhado(Hash(token), inicio, fim, this.UsuarioAtualId());
        var url = $"/cronograma/compartilhado/{token}";
        return Created(url, new LinkSaida(token, url, expiraEm));
    }

    /// <summary>Cronograma público do link, com filtro opcional de datas dentro do período compartilhado (rota 43).</summary>
    /// <remarks>Mesmo formato da rota 28, sem os integrantes da equipe. Token inválido ou expirado responde 404.</remarks>
    [AllowAnonymous]
    [HttpGet("{token}")]
    [ProducesResponseType(typeof(List<ProgramacaoPublicaSaida>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult Abrir(string token, DateOnly? dataInicio, DateOnly? dataFim)
    {
        var link = token.Length > 128 ? null : banco.BuscarCronogramaCompartilhado(Hash(token));
        if (link is null)
            return Erro.Criar(404, "ROUTE_NOT_FOUND", "Link de cronograma inválido ou expirado. Peça um novo link.");
        if (dataFim < dataInicio)
            return Erro.Criar(400, "INVALID_PARAMETER", "dataFim não pode ser anterior a dataInicio.");
        // O filtro só estreita o período do link, nunca amplia.
        var inicio = dataInicio > link.DataInicio ? dataInicio.Value : link.DataInicio;
        var fim = dataFim < link.DataFim ? dataFim.Value : link.DataFim;
        if (fim < inicio) return Ok(Array.Empty<ProgramacaoPublicaSaida>());
        return Ok(banco.ListarProgramacoes(inicio, fim, null).Select(p => new ProgramacaoPublicaSaida(p.Id, p.ObraId,
            p.DataInicio, p.DataFim, p.Prioridade, p.DuracaoEstimadaDias, new EquipePublicaSaida(p.Equipe.PessoasPrevistas,
            p.Equipe.PessoasAlocadas, p.Equipe.PessoasFaltantes, p.Equipe.PessoaDia))));
    }

    static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
