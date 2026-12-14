namespace Backend.Api;

public static class RegrasBase
{
    public static readonly string[] StatusObra =
        ["MaterialComprado", "NoDeposito", "Separado", "EmAndamento", "Concluido", "Assistencia"];
    // Pós-obra (substatus_pos_conclusao_enum): só com status Concluido.
    public static readonly string[] SubStatusPosObra = ["Assistencia", "AssistenciaConcluida"];
    // Quadro financeiro (#168 a #170): coluna do card e tags do contrato, na ordem dos enums do banco.
    public static readonly string[] ColunasFinanceiras =
        ["ObraAvulsa", "ObraComPagamentoEntrada", "ObraComPagamentoAposInstalacao", "PagamentoAposInstalacao"];
    public static readonly string[] TagsFinanceiras =
        ["ContratoAssinado", "AnaliseCredito", "AgEmissaoNF", "RegUCLibParecer", "AgLiberacaoPagamento", "Definitivo"];
    public static readonly string[] StatusLogistico = ["EmSolicitacao", "Comprado", "EmTransito", "Disponivel", "Utilizado"];

    // Transições do funil (04-regras-negocio.md, seção 2). Mudar para o status atual não está em nenhuma lista.
    public static readonly Dictionary<string, string[]> Transicoes = new()
    {
        ["MaterialComprado"] = ["NoDeposito"],
        ["NoDeposito"] = ["Separado"],
        ["Separado"] = ["EmAndamento"],
        ["EmAndamento"] = ["Concluido", "Assistencia"],
        ["Concluido"] = ["Assistencia"],
        ["Assistencia"] = ["EmAndamento"],
    };

    public static DateTime Agora()
    {
        var agora = DateTime.UtcNow;
        return agora.AddTicks(-(agora.Ticks % TimeSpan.TicksPerSecond));
    }
}
