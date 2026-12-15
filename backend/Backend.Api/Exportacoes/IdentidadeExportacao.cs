using System.Globalization;

namespace Backend.Api.Exportacoes;

public static class IdentidadeExportacao
{
    public const string Institucional = "#1E3A8A", Texto = "#0F172A", Secundario = "#64748B",
        Borda = "#E2E8F0", Superficie = "#F8FAFC", Cabecalho = "#F1F5F9", Branco = "#FFFFFF",
        Alerta = "#B45309", AlertaFundo = "#FFFBEB", AlertaBorda = "#FDE68A", Negativo = "#B91C1C";
    public const string FontePdf = "DejaVu Sans";
    static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    public static Stream AbrirFonte(bool negrito = false) => typeof(IdentidadeExportacao).Assembly.GetManifestResourceStream(
        "Backend.Api.Exportacoes.Fontes.DejaVuSans" + (negrito ? "-Bold" : "") + ".ttf") ?? throw FalhaExportacao.Geracao();

    public static string Moeda(decimal? valor) => valor?.ToString("C2", PtBr) ?? "Não informado";
    public static string Data(DateOnly? data) => data?.ToString("dd/MM/yyyy", PtBr) ?? "Não informado";
    public static string Emissao(ContextoExportacao c) => TimeZoneInfo.ConvertTime(c.Emissao,
        TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo")).ToString("dd/MM/yyyy HH:mm", PtBr) + " (Brasília)";
    public static string Periodo(ContextoExportacao c) => c.Inicio is null && c.Fim is null ? "Todo o período" :
        (c.Inicio is null ? "Sem início definido" : Data(c.Inicio)) + " a " + (c.Fim is null ? "Sem fim definido" : Data(c.Fim));
    public static string Situacao(string status) => status switch
    {
        "Concluido" => "Concluída", "EmAndamento" => "Em andamento", "NoDeposito" => "No depósito",
        "MaterialComprado" => "Material comprado", "AguardandoCompra" => "Aguardando compra de materiais",
        "Separado" => "Separada", "Agendado" => "Agendada",
        "Recebido" => "Recebida", "Assistencia" => "Assistência", "EmSolicitacao" => "Em solicitação", _ => status,
    };

    public static string SituacaoInstalacao(string status, IReadOnlyList<MaterialExportacao> materiais) =>
        status == "MaterialComprado" && !materiais.Any(m => m.Situacao != "EmSolicitacao")
            ? "Aguardando compra de materiais"
            : Situacao(status);
}
