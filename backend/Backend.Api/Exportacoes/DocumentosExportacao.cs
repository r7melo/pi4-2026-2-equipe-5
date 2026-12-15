namespace Backend.Api.Exportacoes;

public sealed class FalhaExportacao(int status, string codigo, string mensagem, Exception? causa = null) : Exception(mensagem, causa)
{
    public int Status { get; } = status;
    public string Codigo { get; } = codigo;
    public static FalhaExportacao Limite() => new(400, "EXPORT_LIMIT", "O recorte excede o limite de exportação. Reduza o período ou a quantidade de registros.");
    public static FalhaExportacao Texto() => new(422, "EXPORT_TEXT_LIMIT", "Há texto extenso demais ou sem representação no arquivo. Revise o conteúdo para exportar sem cortes.");
    public static FalhaExportacao Geracao(Exception? causa = null) => new(500, "EXPORT_GENERATION_FAILED", "Não foi possível gerar o arquivo. Confira a configuração de exportação ou tente novamente.", causa);
}

public sealed record ContextoExportacao(DateOnly? Inicio, DateOnly? Fim, DateTimeOffset Emissao);
public sealed record LinhaFinanceira(int Id, string Cliente, string Status, int? Paineis, DateOnly? Inicio,
    decimal? Receita, decimal? MaoObra, decimal? Insumos, decimal? TotalSalvo);
public sealed record ApuracaoExportacao(decimal Receita, decimal MaoObra, decimal Insumos)
{
    public decimal Custo => MaoObra + Insumos;
    public decimal Resultado => Receita - Custo;
}
public sealed record ObraFinanceira(int Id, string Cliente, string Status, int? Paineis, DateOnly? Inicio, ApuracaoExportacao? Apuracao);
public sealed record DocumentoFinanceiro(ContextoExportacao Contexto, IReadOnlyList<ObraFinanceira> Obras,
    int Apuradas, decimal? Receita, decimal? Custo, decimal? Resultado);
public sealed record IntegranteExportacao(int Id, string Nome, DateOnly Entrada, DateOnly Saida);
public sealed record ProgramacaoExportacao(int Id, int ObraId, DateOnly Inicio, DateOnly Fim, int Prioridade,
    int Previstas, IReadOnlyList<IntegranteExportacao> Integrantes);
public sealed record DocumentoCronograma(ContextoExportacao Contexto, IReadOnlyList<ProgramacaoExportacao> Programacoes);
// Não há campos financeiros nestes contratos ou nas consultas do dossiê.
public sealed record MaterialExportacao(int Id, string Nome, string Tipo, int Quantidade, string Unidade, string Situacao, string? NomeCatalogo = null);
public sealed record DocumentoInstalacao(ContextoExportacao Contexto, int ObraId, string Cliente, string? Endereco,
    string Status, string? Descricao, string? Instrucoes, string? Projeto,
    IReadOnlyList<MaterialExportacao> Materiais, IReadOnlyList<ProgramacaoExportacao> Programacoes);
