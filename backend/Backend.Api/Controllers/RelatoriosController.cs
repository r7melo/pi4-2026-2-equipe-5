using Backend.Api.Exportacoes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

[ApiController]
public class RelatoriosController(BancoDados banco) : ControllerBase
{
    /// <summary>Exporta financeiro ou cronograma em PDF/Excel (rota 35).</summary>
    [Authorize(Roles = Perfis.Administrador + "," + Perfis.Financeiro)]
    [HttpGet("api/relatorios/export")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status500InternalServerError)]
    public IActionResult Exportar(string? formato, string? tipo, DateOnly? dataInicio, DateOnly? dataFim)
    {
        if (formato is not ("pdf" or "xlsx")) return Erro.Criar(400, "INVALID_PARAMETER", "formato deve ser pdf ou xlsx.");
        tipo ??= "financeiro";
        if (tipo is not ("financeiro" or "cronograma")) return Erro.Criar(400, "INVALID_PARAMETER", "tipo deve ser financeiro ou cronograma.");
        if (dataFim < dataInicio) return Erro.Criar(400, "INVALID_PARAMETER", "dataFim não pode ser anterior a dataInicio.");
        return Executar(formato, "relatorio-" + tipo, () =>
        {
            var contexto = new ContextoExportacao(dataInicio, dataFim, DateTimeOffset.UtcNow);
            return tipo == "financeiro" ? banco.ExportarFinanceiro(contexto) : banco.ExportarCronograma(contexto);
        });
    }

    /// <summary>Exporta dossiê de instalação sem valores financeiros (rota 36).</summary>
    [Authorize(Roles = Perfis.Administrador)]
    [HttpGet("api/obras/{id:int}/instalacao/export")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status500InternalServerError)]
    public IActionResult ExportarInstalacao(int id, string? formato)
    {
        if (formato is not ("pdf" or "xlsx")) return Erro.Criar(400, "INVALID_PARAMETER", "formato deve ser pdf ou xlsx.");
        return Executar(formato, $"instalacao-obra-{id}", () =>
            banco.ExportarInstalacao(id, new(null, null, DateTimeOffset.UtcNow))
                ?? throw new FalhaExportacao(404, "OBRA_NOT_FOUND", $"Obra {id} não encontrada."));
    }

    IActionResult Executar(string formato, string nome, Func<object> consultar)
    {
        Response.Headers.CacheControl = "no-store";
        try
        {
            var bytes = Exportacao.Gerar(consultar(), formato);
            return File(bytes, formato == "pdf" ? Exportacao.TipoPdf : Exportacao.TipoXlsx, nome + "." + formato);
        }
        catch (FalhaExportacao ex) { return Erro.Criar(ex.Status, ex.Codigo, ex.Message); }
    }
}
