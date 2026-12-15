using System.Text;

namespace Backend.Api.Exportacoes;

public static class PrepararExportacao
{
    public const int MaxRegistros = 1000, MaxVinculos = 10000;

    public static void ConferirLimite(int quantidade, int limite = MaxRegistros)
    {
        if (quantidade > limite) throw FalhaExportacao.Limite();
    }

    public static string Texto(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return "Não informado";
        var normal = texto.Replace("\r\n", "\n").Replace('\r', '\n').Normalize(NormalizationForm.FormC);
        if (normal.Length > 32767 || normal.Count(c => c == '\n') > 253 ||
            normal.EnumerateRunes().Any(c => (Rune.IsControl(c) && c.Value is not (9 or 10)) ||
                c.Value is 0xfffd or 0xfffe or 0xffff)) throw FalhaExportacao.Texto();
        return normal.Trim();
    }

    public static DocumentoFinanceiro Financeiro(ContextoExportacao contexto, IReadOnlyList<LinhaFinanceira> linhas)
    {
        ConferirLimite(linhas.Count);
        var obras = linhas.Select(l =>
        {
            ApuracaoExportacao? apuracao = null;
            if (l.Status == "Concluido" && l.Receita is { } r && l.MaoObra is { } m && l.Insumos is { } i)
            {
                if (r < 0 || m < 0 || i < 0 || decimal.Round(r, 2) != r || decimal.Round(m, 2) != m ||
                    decimal.Round(i, 2) != i || l.TotalSalvo != m + i) throw FalhaExportacao.Geracao();
                apuracao = new(r, m, i);
            }
            return new ObraFinanceira(l.Id, Texto(l.Cliente), Texto(l.Status), l.Paineis, l.Inicio, apuracao);
        }).ToArray();
        var apuradas = obras.Where(o => o.Apuracao is not null).Select(o => o.Apuracao!).ToArray();
        return new(contexto, obras, apuradas.Length, apuradas.Length == 0 ? null : apuradas.Sum(a => a.Receita),
            apuradas.Length == 0 ? null : apuradas.Sum(a => a.Custo), apuradas.Length == 0 ? null : apuradas.Sum(a => a.Resultado));
    }

    public static void ConferirProgramacoes(IReadOnlyList<ProgramacaoExportacao> programacoes)
    {
        ConferirLimite(programacoes.Count);
        ConferirLimite(programacoes.Sum(p => p.Integrantes.Count), MaxVinculos);
        foreach (var p in programacoes)
        {
            if (p.Inicio > p.Fim) throw FalhaExportacao.Geracao();
            foreach (var i in p.Integrantes) _ = Texto(i.Nome);
        }
    }

    public static IReadOnlyList<string> Faltantes(DocumentoInstalacao d)
    {
        var avisos = new List<string>();
        if (string.IsNullOrWhiteSpace(d.Endereco)) avisos.Add("Endereço não informado");
        if (string.IsNullOrWhiteSpace(d.Descricao)) avisos.Add("Observações técnicas não informadas");
        if (string.IsNullOrWhiteSpace(d.Instrucoes)) avisos.Add("Instruções de instalação não informadas");
        if (!d.Materiais.Any(m => m.Quantidade > 0)) avisos.Add("Kit de materiais não informado");
        if (d.Programacoes.Count == 0) avisos.Add("Equipe e período não informados");
        foreach (var p in d.Programacoes.Where(p => p.Integrantes.Count == 0)) avisos.Add($"Equipe não informada — programação #{p.Id}");
        return avisos;
    }

    public static string DescricaoMaterial(MaterialExportacao m) => string.IsNullOrWhiteSpace(m.NomeCatalogo) || Texto(m.NomeCatalogo) == Texto(m.Nome)
        ? Texto(m.Nome) : Texto(m.Nome) + "\nCatálogo atual: " + Texto(m.NomeCatalogo);

    public static void ConferirInstalacao(DocumentoInstalacao d)
    {
        ConferirLimite(d.Materiais.Count);
        ConferirProgramacoes(d.Programacoes);
        foreach (var s in new[] { d.Cliente, d.Endereco, d.Status, d.Descricao, d.Instrucoes, d.Projeto }) _ = Texto(s);
        foreach (var m in d.Materiais) foreach (var s in new[] { DescricaoMaterial(m), m.Tipo, m.Unidade, m.Situacao }) _ = Texto(s);
    }
}
