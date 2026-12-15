using Backend.Api.Exportacoes;

namespace Backend.Api;

public static class Exportacao
{
    public const string TipoPdf = "application/pdf";
    public const string TipoXlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    public static byte[] Gerar(object documento, string formato) => (documento, formato) switch
    {
        (DocumentoFinanceiro d, "pdf") => ExportacaoPdf.Financeiro(d),
        (DocumentoFinanceiro d, "xlsx") => ExportacaoXlsx.Financeiro(d),
        (DocumentoCronograma d, "pdf") => ExportacaoPdf.Cronograma(d),
        (DocumentoCronograma d, "xlsx") => ExportacaoXlsx.Cronograma(d),
        (DocumentoInstalacao d, "pdf") => ExportacaoPdf.Instalacao(d),
        (DocumentoInstalacao d, "xlsx") => ExportacaoXlsx.Instalacao(d),
        _ => throw FalhaExportacao.Geracao(),
    };
}
