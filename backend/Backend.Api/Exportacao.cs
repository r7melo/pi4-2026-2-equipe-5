using System.Globalization;
using System.IO.Compression;
using System.Security;
using System.Text;

namespace Backend.Api;

// Uma tabela do arquivo exportado. Células numéricas (int/decimal) viram número no Excel.
public sealed record SecaoExportacao(string Titulo, string[] Cabecalho, List<object?[]> Linhas);

// RF-15: PDF e XLSX gerados à mão, sem dependência nova. PDF em Courier (colunas alinhadas, A4 paisagem)
// com WinAnsi, que cobre os acentos do português; XLSX como zip de XML com strings inline.
public static class Exportacao
{
    public const string TipoPdf = "application/pdf";
    public const string TipoXlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    static readonly CultureInfo PtBr = CultureInfo.GetCultureInfo("pt-BR");

    public static string Texto(object? valor) => valor switch
    {
        null => "",
        decimal d => d.ToString("N2", PtBr),
        DateOnly data => data.ToString("dd/MM/yyyy", PtBr),
        DateTime data => data.ToString("dd/MM/yyyy HH:mm", PtBr),
        _ => Convert.ToString(valor, PtBr) ?? "",
    };

    // ---------- PDF ----------
    const int LinhasPorPagina = 50, ColunasPorLinha = 150;
    const double TamanhoFonte = 8, Entrelinha = 10.5, Margem = 36;

    public static byte[] Pdf(string titulo, IEnumerable<SecaoExportacao> secoes)
    {
        var linhas = new List<string> { titulo, $"Gerado em {DateTime.UtcNow.AddHours(-3):dd/MM/yyyy HH:mm} (horário de Brasília)", "" };
        foreach (var secao in secoes)
        {
            linhas.Add(secao.Titulo);
            var tabela = new List<string[]> { secao.Cabecalho };
            tabela.AddRange(secao.Linhas.Select(l => l.Select(Texto).ToArray()));
            // Largura de cada coluna pelo maior conteúdo, reduzida por igual se a linha não couber na página.
            var larguras = secao.Cabecalho.Select((_, i) => tabela.Max(l => i < l.Length ? l[i].Length : 0)).ToArray();
            while (larguras.Sum() + 3 * (larguras.Length - 1) > ColunasPorLinha && larguras.Max() > 6)
                larguras[Array.IndexOf(larguras, larguras.Max())]--;
            string Formatar(string[] l) => string.Join(" | ", larguras.Select((w, i) =>
            {
                var t = i < l.Length ? l[i] : "";
                return (t.Length > w ? t[..(w - 1)] + "…" : t).PadRight(w);
            })).TrimEnd();
            linhas.Add(Formatar(secao.Cabecalho));
            linhas.Add(new string('-', Math.Min(ColunasPorLinha, larguras.Sum() + 3 * (larguras.Length - 1))));
            linhas.AddRange(tabela.Skip(1).Select(Formatar));
            if (secao.Linhas.Count == 0) linhas.Add("(nenhum registro)");
            linhas.Add("");
        }
        var paginas = linhas.Chunk(LinhasPorPagina).ToList();

        // Objetos: 1 catálogo, 2 páginas, 3 fonte, depois página e conteúdo de cada página.
        var objetos = new List<byte[]>();
        var kids = string.Join(" ", paginas.Select((_, i) => $"{4 + 2 * i} 0 R"));
        objetos.Add(Ascii("<< /Type /Catalog /Pages 2 0 R >>"));
        objetos.Add(Ascii($"<< /Type /Pages /Kids [{kids}] /Count {paginas.Count} >>"));
        objetos.Add(Ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>"));
        for (var i = 0; i < paginas.Count; i++)
        {
            objetos.Add(Ascii($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] " +
                $"/Resources << /Font << /F1 3 0 R >> >> /Contents {5 + 2 * i} 0 R >>"));
            var conteudo = new MemoryStream();
            void Escrever(string s) => conteudo.Write(Encoding.Latin1.GetBytes(s));
            Escrever(FormattableString.Invariant($"BT /F1 {TamanhoFonte} Tf {Entrelinha} TL {Margem} {595 - Margem} Td\n"));
            foreach (var linha in paginas[i]) { Escrever("("); conteudo.Write(TextoPdf(linha)); Escrever(") Tj T*\n"); }
            Escrever(FormattableString.Invariant($"ET BT /F1 {TamanhoFonte} Tf {842 - Margem - 60} {Margem / 2} Td (Página {i + 1}/{paginas.Count}) Tj ET\n"));
            var bytes = conteudo.ToArray();
            objetos.Add([.. Ascii($"<< /Length {bytes.Length} >>\nstream\n"), .. bytes, .. Ascii("\nendstream")]);
        }

        var pdf = new MemoryStream();
        pdf.Write(Ascii("%PDF-1.4\n%âãÏÓ\n"));
        var offsets = new List<long>();
        for (var i = 0; i < objetos.Count; i++)
        {
            offsets.Add(pdf.Position);
            pdf.Write(Ascii($"{i + 1} 0 obj\n"));
            pdf.Write(objetos[i]);
            pdf.Write(Ascii("\nendobj\n"));
        }
        var xref = pdf.Position;
        var tabelaXref = new StringBuilder($"xref\n0 {objetos.Count + 1}\n0000000000 65535 f \n");
        foreach (var o in offsets) tabelaXref.Append($"{o:D10} 00000 n \n");
        tabelaXref.Append($"trailer\n<< /Size {objetos.Count + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n");
        pdf.Write(Ascii(tabelaXref.ToString()));
        return pdf.ToArray();
    }

    static byte[] Ascii(string s) => Encoding.Latin1.GetBytes(s);

    // Escapa \ ( ) e troca por ? o que o WinAnsi não representa.
    static byte[] TextoPdf(string texto)
    {
        var saida = new List<byte>();
        foreach (var c in texto.Replace('…', '~'))
        {
            if (c is '\\' or '(' or ')') saida.Add((byte)'\\');
            saida.Add(c <= 0xFF && !char.IsControl(c) ? (byte)c : (byte)'?');
        }
        return [.. saida];
    }

    // ---------- XLSX ----------
    public static byte[] Xlsx(string titulo, IEnumerable<SecaoExportacao> secoes)
    {
        var linhas = new List<object?[]> { new object?[] { titulo }, Array.Empty<object?>() };
        foreach (var secao in secoes)
        {
            linhas.Add([secao.Titulo]);
            linhas.Add(secao.Cabecalho);
            linhas.AddRange(secao.Linhas);
            linhas.Add([]);
        }
        var planilha = new StringBuilder("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>""");
        for (var r = 0; r < linhas.Count; r++)
        {
            planilha.Append($"<row r=\"{r + 1}\">");
            for (var c = 0; c < linhas[r].Length; c++)
            {
                var celula = $"{Coluna(c)}{r + 1}";
                switch (linhas[r][c])
                {
                    case null: break;
                    case int or long or decimal:
                        planilha.Append($"<c r=\"{celula}\"><v>{Convert.ToString(linhas[r][c], CultureInfo.InvariantCulture)}</v></c>");
                        break;
                    default:
                        planilha.Append($"<c r=\"{celula}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{SecurityElement.Escape(Texto(linhas[r][c]))}</t></is></c>");
                        break;
                }
            }
            planilha.Append("</row>");
        }
        planilha.Append("</sheetData></worksheet>");

        var arquivos = new Dictionary<string, string>
        {
            ["[Content_Types].xml"] = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>""",
            ["_rels/.rels"] = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>""",
            ["xl/workbook.xml"] = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Relatorio" sheetId="1" r:id="rId1"/></sheets></workbook>""",
            ["xl/_rels/workbook.xml.rels"] = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>""",
            ["xl/worksheets/sheet1.xml"] = planilha.ToString(),
        };
        var zip = new MemoryStream();
        using (var arquivo = new ZipArchive(zip, ZipArchiveMode.Create, leaveOpen: true))
            foreach (var (nome, conteudo) in arquivos)
            {
                using var entrada = arquivo.CreateEntry(nome, CompressionLevel.Optimal).Open();
                entrada.Write(new UTF8Encoding(false).GetBytes(conteudo));
            }
        return zip.ToArray();
    }

    static string Coluna(int indice)
    {
        var nome = "";
        for (indice++; indice > 0; indice = (indice - 1) / 26) nome = (char)('A' + (indice - 1) % 26) + nome;
        return nome;
    }
}
