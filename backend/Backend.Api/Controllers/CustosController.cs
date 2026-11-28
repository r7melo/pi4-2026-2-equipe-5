using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Precificação da obra (RF-14, RF-26): valores só para Administrador e Financeiro.
[ApiController]
[Route("api/obras/{id:int}/custos")]
public class CustosController(BancoDados banco) : ControllerBase
{
    public record CustosEntrada(decimal? CustoMaoObra, decimal? CustoInsumos, decimal? ValorObra,
        DateOnly? DataConfirmacaoPagamento);

    /// <summary>Custos, valor da obra, data de confirmação do pagamento e materiais com custo unitário (rota 31).</summary>
    [Authorize(Roles = Perfis.Administrador + "," + Perfis.Financeiro)]
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult Buscar(int id) =>
        banco.BuscarCustosObra(id) is { } custos ? Ok(custos) : ObraNaoEncontrada(id);

    /// <summary>Registra ou atualiza custos, valor e data de confirmação do pagamento (rota 32).</summary>
    /// <remarks>Campo omitido mantém o valor atual. Grava historico_obra (AlteracaoFinanceira) e audit_log.</remarks>
    [Authorize(Roles = Perfis.Financeiro)]
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult Registrar(int id, CustosEntrada e)
    {
        try
        {
            var custos = banco.AtualizarCustosObra(id, e.CustoMaoObra, e.CustoInsumos, e.ValorObra,
                this.UsuarioAtualId(), e.DataConfirmacaoPagamento);
            return custos is null ? ObraNaoEncontrada(id) : Ok(custos);
        }
        catch (RegraVioladaException ex)
        {
            return Erro.Criar(ex.Status, ex.Code, ex.Message);
        }
    }

    /// <summary>Custo total da obra concluída, com balanço de materiais (rota 33, RF-14 e RN-03).</summary>
    /// <remarks>Obra não concluída ou com precificação incompleta responde 400 com o motivo.</remarks>
    [Authorize(Roles = Perfis.Administrador + "," + Perfis.Financeiro)]
    [HttpGet("~/api/obras/{id:int}/relatorio-custo")]
    [ProducesResponseType(typeof(RelatorioCustoBanco), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult RelatorioCusto(int id) => Apurar(id, banco.BuscarRelatorioCusto);

    /// <summary>DRE da obra concluída: valor, custo total e resultado (rota 34, RF-20 e RN-03).</summary>
    /// <remarks>Obra não concluída ou com precificação incompleta responde 400 com o motivo.</remarks>
    [Authorize(Roles = Perfis.Administrador + "," + Perfis.Financeiro)]
    [HttpGet("~/api/obras/{id:int}/dre")]
    [ProducesResponseType(typeof(DreObraBanco), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult Dre(int id) => Apurar(id, banco.BuscarDreObra);

    IActionResult Apurar<T>(int id, Func<int, T?> apuracao) where T : class
    {
        try { return apuracao(id) is { } resultado ? Ok(resultado) : ObraNaoEncontrada(id); }
        catch (RegraVioladaException ex) { return Erro.Criar(ex.Status, ex.Code, ex.Message); }
    }

    static ObjectResult ObraNaoEncontrada(int id) => Erro.Criar(404, "OBRA_NOT_FOUND", $"Obra {id} não encontrada.");
}
