using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Backend.Api.Controllers;

// Exportações em PDF ou Excel (RF-15). A rota 36 não leva valores (RF-26).
[ApiController]
public class RelatoriosController(BancoDados banco) : ControllerBase
{
    /// <summary>Exporta o relatório financeiro ou o cronograma do período em PDF ou Excel (rota 35).</summary>
    /// <param name="tipo">financeiro (padrão) ou cronograma.</param>
    /// <param name="dataInicio">Início do período (opcional).</param>
    /// <param name="dataFim">Fim do período (opcional).</param>
    /// <param name="formato">pdf ou xlsx.</param>
    [Authorize(Roles = Perfis.Administrador + "," + Perfis.Financeiro)]
    [HttpGet("api/relatorios/export")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    public IActionResult Exportar(string? formato, string? tipo, DateOnly? dataInicio, DateOnly? dataFim)
    {
        if (formato is not ("pdf" or "xlsx"))
            return Erro.Criar(400, "INVALID_PARAMETER", "formato deve ser pdf ou xlsx.");
        tipo ??= "financeiro";
        if (tipo is not ("financeiro" or "cronograma"))
            return Erro.Criar(400, "INVALID_PARAMETER", "tipo deve ser financeiro ou cronograma.");
        if (dataFim < dataInicio)
            return Erro.Criar(400, "INVALID_PARAMETER", "dataFim não pode ser anterior a dataInicio.");

        var periodo = dataInicio is null && dataFim is null ? "todo o período"
            : (dataInicio is null ? "início" : Exportacao.Texto(dataInicio)) + " a " + (dataFim is null ? "hoje" : Exportacao.Texto(dataFim));
        SecaoExportacao secao = tipo == "financeiro"
            ? new($"Obras ({periodo})",
                ["Obra", "Cliente", "Status", "Início", "Pagamento confirmado", "Valor", "Mão de obra", "Insumos", "Custo total", "Resultado"],
                banco.LinhasRelatorioFinanceiro(dataInicio, dataFim))
            : new($"Programações ({periodo})",
                ["Programação", "Obra", "Início", "Fim", "Prioridade", "Previstas", "Alocadas", "Integrantes"],
                banco.ListarProgramacoes(dataInicio, dataFim, null).Take(BancoDados.LimiteExportacao).Select(p => new object?[]
                {
                    p.Id, p.ObraId, p.DataInicio, p.DataFim, p.Prioridade, p.Equipe.PessoasPrevistas,
                    p.Equipe.PessoasAlocadas, string.Join(", ", p.Equipe.Integrantes.Select(n => n.Nome)),
                }).ToList());
        var titulo = tipo == "financeiro" ? "Relatório financeiro - ZL Engenharia Solar" : "Cronograma de instalações - ZL Engenharia Solar";
        return Arquivo(formato, titulo, $"relatorio-{tipo}", [secao]);
    }

    /// <summary>Exporta os detalhes da instalação: kit, endereço, equipe, período e instruções, sem valores (rota 36).</summary>
    /// <param name="id">Id da obra.</param>
    /// <param name="formato">pdf ou xlsx.</param>
    [Authorize(Roles = Perfis.Administrador)]
    [HttpGet("api/obras/{id:int}/instalacao/export")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ErroSaida), StatusCodes.Status404NotFound)]
    public IActionResult ExportarInstalacao(int id, string? formato)
    {
        if (formato is not ("pdf" or "xlsx"))
            return Erro.Criar(400, "INVALID_PARAMETER", "formato deve ser pdf ou xlsx.");
        if (banco.CabecalhoInstalacao(id) is not { } obra)
            return Erro.Criar(404, "OBRA_NOT_FOUND", $"Obra {id} não encontrada.");
        var programacoes = banco.ListarProgramacoes(null, null, null).Where(p => p.ObraId == id).ToList();
        SecaoExportacao[] secoes =
        [
            new("Obra", ["Campo", "Valor"],
            [
                ["Obra", id], ["Cliente", obra.Cliente], ["Endereço", obra.Endereco], ["Status", obra.Status],
                ["Projeto", obra.Projeto ?? "-"], ["Instruções", obra.Instrucoes ?? "-"],
            ]),
            new("Kit de materiais", ["Produto", "Tipo", "Quantidade", "Unidade", "Situação"], banco.KitInstalacao(id)),
            new("Período e equipe", ["Programação", "Início", "Fim", "Integrante", "Entrada", "Saída"],
                programacoes.SelectMany(p => p.Equipe.Integrantes.Count == 0
                    ? [new object?[] { p.Id, p.DataInicio, p.DataFim, "(sem integrantes)", null, null }]
                    : p.Equipe.Integrantes.Select(i => new object?[] { p.Id, p.DataInicio, p.DataFim, i.Nome, i.DataEntrada, i.DataSaida }))
                .ToList()),
        ];
        return Arquivo(formato, $"Instalação da obra {id} - ZL Engenharia Solar", $"instalacao-obra-{id}", secoes);
    }

    FileContentResult Arquivo(string formato, string titulo, string nome, SecaoExportacao[] secoes) => formato == "pdf"
        ? File(Exportacao.Pdf(titulo, secoes), Exportacao.TipoPdf, nome + ".pdf")
        : File(Exportacao.Xlsx(titulo, secoes), Exportacao.TipoXlsx, nome + ".xlsx");
}
