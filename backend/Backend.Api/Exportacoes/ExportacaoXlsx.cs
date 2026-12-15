using System.IO.Compression;
using System.Xml.Linq;
using ClosedXML.Excel;
using ClosedXML.Graphics;
using SixLabors.Fonts;
using static Backend.Api.Exportacoes.IdentidadeExportacao;
using static Backend.Api.Exportacoes.PrepararExportacao;

namespace Backend.Api.Exportacoes;

public static class ExportacaoXlsx
{
    const string FormatoMoeda = "\"R$\" #,##0.00;\"-R$\" #,##0.00";

    public static byte[] Financeiro(DocumentoFinanceiro d) => Gerar(w =>
    {
        var resumo = Folha(w, "Resumo", [30, 95]);
        Banner(resumo, "Relatório financeiro — ZL Engenharia", 2);
        var campos = new (string, object?)[] { ("Período", Periodo(d.Contexto)), ("Cliente", "Todos os clientes"),
            ("Emissão", Emissao(d.Contexto)), ("Critério do período", "Início real da obra ou, na ausência, estimado; datas inclusivas."),
            ("Obras no recorte", d.Obras.Count), ("Obras com apuração", d.Apuradas), ("Receita apurada", d.Receita),
            ("Custo apurado", d.Custo), ("Resultado apurado", d.Resultado),
            ("Cobertura dos totais", "Somente obras concluídas com precificação completa. Ausência de apuração não representa zero.") };
        for (var i = 0; i < campos.Length; i++) Campo(resumo, i + 2, campos[i].Item1, campos[i].Item2);
        var obras = Folha(w, "Obras", [12, 48, 20, 12, 18, 26, 20, 20, 20]);
        CabecalhoFolha(obras, ["Obra", "Cliente", "Situação", "Painéis", "Início", "Apuração", "Receita", "Custo", "Resultado"]);
        var linha = 2;
        foreach (var o in d.Obras) Linha(obras, linha++, [o.Id, o.Cliente, Situacao(o.Status), o.Paineis, o.Inicio,
            o.Apuracao is null ? "Sem dados financeiros" : "Apurada", o.Apuracao?.Receita, o.Apuracao?.Custo, o.Apuracao?.Resultado]);
        FinalizarTabela(obras, linha - 1, 9);
        var custos = Folha(w, "Custos", [12, 42, 10, 95, 20]);
        CabecalhoFolha(custos, ["Obra", "Cliente", "Item", "Descrição do custo", "Valor"]);
        linha = 2;
        foreach (var o in d.Obras.Where(o => o.Apuracao is not null))
        {
            Linha(custos, linha++, [o.Id, o.Cliente, 1, "Mão de obra", o.Apuracao!.MaoObra]);
            Linha(custos, linha++, [o.Id, o.Cliente, 2, "Insumos", o.Apuracao.Insumos]);
        }
        FinalizarTabela(custos, linha - 1, 5);
    });

    public static byte[] Cronograma(DocumentoCronograma d) => Gerar(w =>
    {
        var folha = Folha(w, "Cronograma", [18, 12, 18, 18, 14, 14, 16]);
        CabecalhoFolha(folha, ["Programação", "Obra", "Início", "Fim inclusivo", "Prioridade", "Previstas", "Vinculadas"]);
        var linha = 2;
        foreach (var p in d.Programacoes) Linha(folha, linha++, [p.Id, p.ObraId, p.Inicio, p.Fim, p.Prioridade, p.Previstas, p.Integrantes.Count]);
        FinalizarTabela(folha, linha - 1, 7);
        var nota = linha + 2;
        Campo(folha, nota++, "Período", Periodo(d.Contexto)); Campo(folha, nota++, "Emissão", Emissao(d.Contexto));
        Campo(folha, nota, "Critério", "Sobreposição inclusiva. Quantidade vinculada não garante cobertura diária.");
        var integrantes = Folha(w, "Integrantes", [18, 12, 42, 18, 18]);
        CabecalhoFolha(integrantes, ["Programação", "Obra", "Integrante", "Entrada", "Saída inclusiva"]);
        linha = 2;
        foreach (var p in d.Programacoes) foreach (var i in p.Integrantes) Linha(integrantes, linha++, [p.Id, p.ObraId, i.Nome, i.Entrada, i.Saida]);
        FinalizarTabela(integrantes, linha - 1, 5);
    });

    public static byte[] Instalacao(DocumentoInstalacao d)
    {
        ConferirInstalacao(d);
        return Gerar(w =>
        {
            var ficha = Folha(w, "Instalação", [30, 85]);
            Banner(ficha, "Dossiê de instalação solar — ZL Engenharia", 2);
            var campos = new (string, object?)[] { ("Obra", d.ObraId), ("Cliente", d.Cliente), ("Endereço", d.Endereco),
                ("Situação", SituacaoInstalacao(d.Status, d.Materiais)), ("Emissão", Emissao(d.Contexto)), ("Observações técnicas", d.Descricao) };
            var linha = 2;
            foreach (var campo in campos) Campo(ficha, linha++, campo.Item1, campo.Item2);
            foreach (var aviso in Faltantes(d)) { Campo(ficha, linha, "Dados não informados", aviso); ficha.Row(linha++).Style.Fill.BackgroundColor = Cor(AlertaFundo); }
            var materiais = Folha(w, "Materiais", [16, 45, 16, 14, 24, 24]);
            CabecalhoFolha(materiais, ["Identificação", "Material", "Quantidade", "Unidade", "Tipo", "Situação logística"]);
            linha = 2;
            foreach (var m in d.Materiais) Linha(materiais, linha++, [m.Id, DescricaoMaterial(m), m.Quantidade, m.Unidade, m.Tipo, Situacao(m.Situacao)]);
            FinalizarTabela(materiais, linha - 1, 6);
            var programacoes = Folha(w, "Programações", [18, 34, 18, 22, 42, 18, 18]);
            CabecalhoFolha(programacoes, ["Programação", "Equipe", "Início", "Término inclusivo", "Integrante", "Entrada", "Saída inclusiva"]);
            linha = 2;
            foreach (var p in d.Programacoes)
            {
                if (p.Integrantes.Count == 0) Linha(programacoes, linha++, [p.Id, $"0/{p.Previstas} pessoas vinculadas", p.Inicio, p.Fim, null, null, null]);
                foreach (var i in p.Integrantes) Linha(programacoes, linha++, [p.Id, $"{p.Integrantes.Count}/{p.Previstas} pessoas vinculadas", p.Inicio, p.Fim, i.Nome, i.Entrada, i.Saida]);
            }
            FinalizarTabela(programacoes, linha - 1, 7);
        });
    }

    static byte[] Gerar(Action<XLWorkbook> preencher)
    {
        try
        {
            using var fonte = AbrirFonte(); using var negrito = AbrirFonte(true);
            using var livro = new XLWorkbook(new ClosedXML.Excel.LoadOptions { GraphicEngine = DefaultGraphicEngine.CreateOnlyWithFonts(fonte, negrito) });
            livro.Properties.Author = "ZL Engenharia";
            preencher(livro);
            AplicarEstiloBase(livro);
            AjustarLeitura(livro);
            using var saida = new MemoryStream(); livro.SaveAs(saida); return OrdenarColunasXml(saida.ToArray());
        }
        catch (FalhaExportacao) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { throw FalhaExportacao.Geracao(ex); }
    }

    static XLColor Cor(string valor) => XLColor.FromHtml(valor);
    static IXLWorksheet Folha(XLWorkbook livro, string nome, double[] larguras)
    {
        var folha = livro.AddWorksheet(nome);
        for (var i = 0; i < larguras.Length; i++) folha.Column(i + 1).Width = larguras[i];
        folha.PageSetup.PageOrientation = XLPageOrientation.Landscape;
        folha.PageSetup.FitToPages(1, 0);
        return folha;
    }
    static void Banner(IXLWorksheet folha, string titulo, int colunas)
    {
        folha.Range(1, 1, 1, colunas).Merge(); folha.Cell(1, 1).Value = titulo;
        var estilo = folha.Range(1, 1, 1, colunas).Style;
        estilo.Fill.BackgroundColor = Cor(Institucional); estilo.Font.FontColor = Cor(Branco); estilo.Font.Bold = true; estilo.Font.FontSize = 14;
        folha.Row(1).Height = 36;
    }
    static void CabecalhoFolha(IXLWorksheet folha, string[] titulos)
    {
        for (var i = 0; i < titulos.Length; i++) folha.Cell(1, i + 1).Value = titulos[i];
        var estilo = folha.Range(1, 1, 1, titulos.Length).Style;
        estilo.Fill.BackgroundColor = Cor(Institucional); estilo.Font.FontColor = Cor(Branco); estilo.Font.Bold = true;
        folha.Row(1).Height = 36; folha.SheetView.FreezeRows(1); folha.PageSetup.SetRowsToRepeatAtTop(1, 1);
    }
    static void Valor(IXLCell celula, object? valor)
    {
        switch (valor)
        {
            case decimal numero:
                celula.Value = numero; celula.Style.NumberFormat.Format = FormatoMoeda;
                if (numero < 0) celula.Style.Font.FontColor = Cor(Negativo);
                break;
            case int numero: celula.Value = numero; celula.Style.NumberFormat.Format = "0"; break;
            case DateOnly data when data.Year >= 1900:
                celula.Value = data.ToDateTime(TimeOnly.MinValue); celula.Style.NumberFormat.Format = "dd/mm/yyyy"; break;
            case DateOnly data:
                celula.Value = data.ToString("yyyy-MM-dd"); celula.CreateComment().AddText("Data anterior a 1900 preservada como texto ISO."); break;
            default: celula.Value = Texto(valor?.ToString()); break;
        }
    }
    static void Linha(IXLWorksheet folha, int linha, object?[] valores)
    {
        for (var i = 0; i < valores.Length; i++) Valor(folha.Cell(linha, i + 1), valores[i]);
        var estilo = folha.Range(linha, 1, linha, valores.Length).Style;
        estilo.Fill.BackgroundColor = Cor(linha % 2 == 1 ? Superficie : Branco);
        estilo.Border.BottomBorder = XLBorderStyleValues.Thin; estilo.Border.BottomBorderColor = Cor(Borda);
        folha.Row(linha).Height = 28;
    }
    static void Campo(IXLWorksheet folha, int linha, string rotulo, object? valor)
    {
        folha.Cell(linha, 1).Value = rotulo;
        folha.Cell(linha, 1).Style.Fill.BackgroundColor = Cor(Cabecalho);
        folha.Cell(linha, 1).Style.Font.Bold = true;
        Valor(folha.Cell(linha, 2), valor); folha.Row(linha).Height = 28;
    }
    static void FinalizarTabela(IXLWorksheet folha, int ultimaLinha, int colunas)
    {
        folha.Range(1, 1, Math.Max(1, ultimaLinha), colunas).SetAutoFilter();
        if (ultimaLinha == 1) folha.Cell(2, 1).Value = "Nenhum registro";
    }

    static void AplicarEstiloBase(XLWorkbook livro)
    {
        foreach (var folha in livro.Worksheets)
        {
            var usada = folha.RangeUsed();
            if (usada is null) continue;
            var estilo = usada.Style;
            estilo.Font.FontName = "Calibri";
            estilo.Alignment.Vertical = XLAlignmentVerticalValues.Top;
            estilo.Alignment.WrapText = true;
        }
    }

    // Leitores como o Google Planilhas ignoram <col> quando o ClosedXML grava intervalos fora de ordem.
    static byte[] OrdenarColunasXml(byte[] xlsx)
    {
        using var entrada = new MemoryStream(xlsx);
        using var saida = new MemoryStream();
        using (var origem = new ZipArchive(entrada, ZipArchiveMode.Read))
        using (var destino = new ZipArchive(saida, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var item in origem.Entries)
            {
                var novo = destino.CreateEntry(item.FullName, CompressionLevel.Optimal);
                using var sOrigem = item.Open();
                using var sDestino = novo.Open();
                if (item.FullName.StartsWith("xl/worksheets/sheet", StringComparison.OrdinalIgnoreCase) &&
                    item.FullName.EndsWith(".xml", StringComparison.OrdinalIgnoreCase))
                {
                    var doc = XDocument.Load(sOrigem);
                    var ns = doc.Root?.GetDefaultNamespace() ?? XNamespace.None;
                    var cols = doc.Root?.Element(ns + "cols");
                    if (cols is not null)
                    {
                        var ordenadas = cols.Elements(ns + "col")
                            .OrderBy(c => (int?)c.Attribute("min") ?? int.MaxValue)
                            .ThenBy(c => (int?)c.Attribute("max") ?? int.MaxValue)
                            .ToArray();
                        cols.ReplaceAll(ordenadas);
                    }
                    doc.Save(sDestino);
                }
                else
                {
                    sOrigem.CopyTo(sDestino);
                }
            }
        }
        return saida.ToArray();
    }

    // Mede com a fonte distribuída. Conteúdo acima da altura máxima legível permanece na célula
    // original e também em blocos de leitura, associados à sua coordenada, sem cortar o valor.
    static void AjustarLeitura(XLWorkbook livro)
    {
        using var stream = AbrirFonte();
        var colecao = new FontCollection(); var familia = colecao.Add(stream);
        var fonte = familia.CreateFont(11);
        foreach (var folha in livro.Worksheets)
        {
            var extensos = new List<(string Origem, string Texto)>();
            foreach (var linha in folha.RowsUsed().ToArray())
            {
                double altura = linha.Height;
                foreach (var celula in linha.CellsUsed())
                {
                    if (celula.DataType != XLDataType.Text) continue;
                    var texto = Texto(celula.GetString());
                    var largura = folha.Column(celula.Address.ColumnNumber).Width * 7f;
                    if (celula.IsMerged()) largura = (float)celula.MergedRange().Columns().Sum(c => folha.Column(c.ColumnNumber()).Width * 7);
                    var tamanho = TextMeasurer.MeasureSize(texto, new TextOptions(fonte) { WrappingLength = Math.Max(10, (float)largura - 12) });
                    var necessaria = tamanho.Height * 0.75 + 14;
                    altura = Math.Max(altura, Math.Min(396, necessaria));
                    if (necessaria > 396) extensos.Add((celula.Address.ToString() ?? "", texto));
                }
                linha.Height = altura;
            }
            if (extensos.Count == 0) continue;
            var r = (folha.LastRowUsed()?.RowNumber() ?? 0) + 3;
            Campo(folha, r++, "Leitura completa", "Textos extensos preservados integralmente nas células de origem e nos blocos abaixo.");
            foreach (var (origem, texto) in extensos)
            {
                // Linhas curtas e blocos pequenos garantem leitura mesmo em colunas estreitas.
                var linhas = texto.Split('\n').SelectMany(l => l.EnumerateRunes().Chunk(24)
                    .Select(c => string.Concat(c.Select(rune => rune.ToString()))).DefaultIfEmpty("")).ToArray();
                foreach (var bloco in linhas.Chunk(10))
                {
                    Campo(folha, r, origem + " — continuação", string.Join("\n", bloco));
                    folha.Row(r++).Height = 190;
                }
            }
        }
    }
}
