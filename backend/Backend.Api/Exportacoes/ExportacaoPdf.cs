using SkiaSharp;
using System.Globalization;
using static Backend.Api.Exportacoes.IdentidadeExportacao;
using static Backend.Api.Exportacoes.PrepararExportacao;

namespace Backend.Api.Exportacoes;

public static class ExportacaoPdf
{
    public static byte[] Financeiro(DocumentoFinanceiro d) => Gerar("Relatório financeiro", d.Contexto, false, p =>
    {
        p.QuadroPeriodo(d.Contexto);
        p.Paragrafo("Filtro pelo início real da obra ou, na ausência, pelo início estimado. Datas inclusivas.", 8, cor: Secundario);
        p.Indicadores(d.Receita, d.Custo, d.Resultado);
        p.Paragrafo($"{d.Apuradas} de {d.Obras.Count} obras com apuração financeira. Totais consideram somente as obras apuradas.", cor: Secundario);
        p.Titulo("Obras do recorte");
        p.Tabela(["Obra", "Cliente", "Situação", "Painéis", "Início", "Receita", "Custo", "Resultado"],
            d.Obras.Select(o => new[] { o.Id.ToString(), o.Cliente, Situacao(o.Status), o.Paineis?.ToString() ?? "Não informado", Data(o.Inicio), Moeda(o.Apuracao?.Receita), Moeda(o.Apuracao?.Custo), Moeda(o.Apuracao?.Resultado) }),
            [36, 190, 88, 47, 85, 102, 102, 104], [3, 5, 6, 7]);
        p.Paragrafo("Não informado: a obra não possui apuração financeira disponível.", 8, cor: Secundario);
        if (d.Apuradas > 0) p.NovaPagina();
        p.Titulo("Custos por obra", 14);
        if (d.Apuradas == 0) p.Aviso("Nenhuma obra do recorte possui apuração financeira. Ausência de apuração não significa custo zero.");
        foreach (var o in d.Obras.Where(o => o.Apuracao is not null))
        {
            p.GarantirEspaco(90);
            p.Paragrafo($"Obra #{o.Id} • {o.Cliente}", negrito: true, cor: Institucional);
            p.Tabela(["Item", "Descrição do custo", "Valor"],
                [new[] { "1", "Mão de obra", Moeda(o.Apuracao!.MaoObra) }, new[] { "2", "Insumos", Moeda(o.Apuracao.Insumos) }], [40, 608, 106], [2]);
        }
    });

    public static byte[] Cronograma(DocumentoCronograma d) => Gerar("Cronograma de instalações", d.Contexto, false, p =>
    {
        p.Faixa("Período do recorte: " + Periodo(d.Contexto));
        p.Paragrafo("Programações com interseção no período. Datas de início e término inclusivas.", cor: Secundario);
        p.Titulo("Programações");
        p.Tabela(["Programação", "Obra", "Início", "Fim", "Prioridade", "Previstas", "Vinculadas"],
            d.Programacoes.Select(x => new[] { x.Id.ToString(), x.ObraId.ToString(), Data(x.Inicio), Data(x.Fim), x.Prioridade.ToString(), x.Previstas.ToString(), x.Integrantes.Count.ToString() }), [100, 65, 130, 130, 90, 110, 110]);
        if (d.Programacoes.Any(x => x.Integrantes.Count > 0))
        {
            p.Titulo("Integrantes e períodos de participação");
            p.Tabela(["Programação", "Obra", "Integrante", "Entrada", "Saída inclusiva"],
                d.Programacoes.SelectMany(x => x.Integrantes.Select(i => new[] { x.Id.ToString(), x.ObraId.ToString(), i.Nome, Data(i.Entrada), Data(i.Saida) })), [90, 60, 340, 125, 125]);
        }
        p.Paragrafo("Quantidade de vínculos não representa cobertura diária garantida.", 8, cor: Secundario);
    });

    public static byte[] Instalacao(DocumentoInstalacao d)
    {
        ConferirInstalacao(d);
        return Gerar("Dossiê técnico de instalação solar", d.Contexto, true, p =>
        {
            p.BannerInstalacao(d.ObraId, d.Contexto);
            p.Paragrafo("DOSSIÊ TÉCNICO DE INSTALAÇÃO SOLAR", 13, cor: Institucional, espacoDepois: 4);
            p.Paragrafo("Dossiê de instalação solar — ZL Engenharia", cor: Secundario);
            p.CartaoInstalacao(d);
            p.Titulo("Equipes e períodos");
            p.Tabela(["Programação", "Equipe", "Início", "Término inclusivo"],
                d.Programacoes.Select(x => new[] { x.Id.ToString(), $"{x.Integrantes.Count}/{x.Previstas} pessoas vinculadas", Data(x.Inicio), Data(x.Fim) }), [100, 155, 110, 130], suave: true);
            if (d.Programacoes.Any(x => x.Integrantes.Count > 0))
            {
                p.Titulo("Integrantes e participação");
                p.Tabela(["Programação", "Integrante", "Entrada", "Saída inclusiva"],
                    d.Programacoes.SelectMany(x => x.Integrantes.Select(i => new[] { x.Id.ToString(), i.Nome, Data(i.Entrada), Data(i.Saida) })), [75, 210, 100, 110], suave: true);
            }
            p.Titulo("Kit de materiais");
            p.Tabela(["Item", "Descrição técnica", "Quantidade", "Unidade"],
                d.Materiais.Select(m => new[] { $"#{m.Id}", DescricaoMaterial(m), m.Quantidade.ToString(), Texto(m.Unidade) }), [48, 279, 92, 76], [2], true);
            if (d.Materiais.Count > 0)
            {
                p.Titulo("Tipo e situação dos materiais");
                p.Tabela(["Item", "Tipo", "Situação logística"], d.Materiais.Select(m => new[] { $"#{m.Id}", Texto(m.Tipo), Situacao(m.Situacao) }), [48, 260, 187], suave: true);
            }
            var avisos = Faltantes(d);
            if (avisos.Count > 0) p.Aviso("Dados não informados ou inválidos\n" + string.Join("\n", avisos));
        });
    }

    static byte[] Gerar(string titulo, ContextoExportacao contexto, bool retrato, Action<PaginasPdf> desenhar)
    {
        try
        {
            using var paginas = new PaginasPdf(titulo, contexto, retrato);
            desenhar(paginas);
            return paginas.Concluir();
        }
        catch (FalhaExportacao) { throw; }
        catch (Exception ex) when (ex is not OutOfMemoryException) { throw FalhaExportacao.Geracao(ex); }
    }

    // As páginas são gravadas como comandos vetoriais (não imagens). A segunda passagem
    // acrescenta o total de páginas conhecido, sem reconsultar dados ou manter estado global.
    sealed class PaginasPdf : IDisposable
    {
        readonly string titulo;
        readonly ContextoExportacao contexto;
        readonly bool retrato;
        readonly SKTypeface normal, negrito;
        readonly List<SKPicture> paginas = [];
        readonly Dictionary<(float, bool), SKFont> fontes = [];
        readonly Dictionary<string, SKPaint> tintas = [];
        readonly Dictionary<(string, float, bool), float> medidas = [];
        SKPictureRecorder? gravador;
        SKCanvas canvas = null!;
        float y;
        float Largura => retrato ? 595.28f : 841.89f;
        float Altura => retrato ? 841.89f : 595.28f;
        float Margem => retrato ? 50 : 44;
        float Area => Largura - 2 * Margem;
        float Limite => Altura - (retrato ? 80 : 90);

        public PaginasPdf(string titulo, ContextoExportacao contexto, bool retrato)
        {
            this.titulo = titulo; this.contexto = contexto; this.retrato = retrato;
            using var fonteNormal = AbrirFonte(); using var fonteNegrito = AbrirFonte(true);
            normal = SKTypeface.FromStream(fonteNormal) ?? throw FalhaExportacao.Geracao();
            try { negrito = SKTypeface.FromStream(fonteNegrito) ?? throw FalhaExportacao.Geracao(); }
            catch { normal.Dispose(); throw; }
            NovaPagina();
        }

        SKFont Fonte(float tamanho, bool bold)
        {
            if (!fontes.TryGetValue((tamanho, bold), out var fonte))
            {
                fonte = new SKFont(bold ? negrito : normal, tamanho) { Subpixel = true };
                fontes.Add((tamanho, bold), fonte);
            }
            return fonte;
        }
        SKPaint Tinta(string cor)
        {
            if (!tintas.TryGetValue(cor, out var tinta)) { tinta = new SKPaint { Color = SKColor.Parse(cor), IsAntialias = true }; tintas.Add(cor, tinta); }
            return tinta;
        }
        float Medir(string texto, float tamanho, bool bold)
        {
            var chave = (texto, tamanho, bold);
            if (medidas.TryGetValue(chave, out var valor)) return valor;
            var fonte = Fonte(tamanho, bold);
            if (!fonte.ContainsGlyphs(texto)) throw FalhaExportacao.Texto();
            valor = fonte.MeasureText(texto);
            if (medidas.Count > 20000) medidas.Clear();
            medidas[chave] = valor;
            return valor;
        }
        void Escrever(string texto, float x, float top, float tamanho = 9, bool bold = false, string cor = IdentidadeExportacao.Texto, bool direita = false)
        {
            var largura = Medir(texto, tamanho, bold);
            var fonte = Fonte(tamanho, bold);
            canvas.DrawText(texto, direita ? x - largura : x, top - fonte.Metrics.Ascent, SKTextAlign.Left, fonte, Tinta(cor));
        }
        void Retangulo(float x, float top, float w, float h, string cor) => canvas.DrawRect(x, top, w, h, Tinta(cor));
        void Linha(float x, float top, float w, string cor = Borda, float altura = 0.5f) => Retangulo(x, top, w, altura, cor);

        List<string> Quebrar(string valor, float largura, float tamanho = 9, bool bold = false)
        {
            var texto = Texto(valor).Replace("\t", "    ");
            var linhas = new List<string>();
            foreach (var paragrafo in texto.Split('\n'))
            {
                string linha = "";
                foreach (var palavra in paragrafo.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                {
                    var candidata = linha.Length == 0 ? palavra : linha + " " + palavra;
                    if (Medir(candidata, tamanho, bold) <= largura) { linha = candidata; continue; }
                    if (linha.Length > 0) { linhas.Add(linha); linha = ""; }
                    if (Medir(palavra, tamanho, bold) <= largura) { linha = palavra; continue; }
                    // Não dividir pares UTF-16 nem marcas de um mesmo grafema.
                    var elementos = StringInfo.GetTextElementEnumerator(palavra);
                    while (elementos.MoveNext())
                    {
                        var elemento = elementos.GetTextElement();
                        if (Medir(elemento, tamanho, bold) > largura) throw FalhaExportacao.Texto();
                        if (linha.Length > 0 && Medir(linha + elemento, tamanho, bold) > largura) { linhas.Add(linha); linha = ""; }
                        linha += elemento;
                    }
                }
                linhas.Add(linha);
            }
            return linhas;
        }

        public void NovaPagina()
        {
            FinalizarPagina();
            gravador = new SKPictureRecorder(); canvas = gravador.BeginRecording(SKRect.Create(Largura, Altura));
            Retangulo(0, 0, Largura, Altura, Branco);
            y = retrato ? 36 : 26;
            if (!retrato || paginas.Count > 0)
            {
                Escrever(titulo, Margem, y, retrato ? 12 : 19, true, Institucional);
                Escrever("ZL Engenharia", Largura - Margem, y + 2, 10, true, Institucional, true);
                Escrever("Emissão: " + Emissao(contexto), Margem, y + 29, 8, cor: Secundario);
                y += 54;
            }
        }
        void FinalizarPagina()
        {
            if (gravador is null) return;
            paginas.Add(gravador.EndRecording()); gravador.Dispose(); gravador = null;
        }
        public void GarantirEspaco(float altura) { if (y + altura > Limite) NovaPagina(); }
        public void Paragrafo(string texto, float tamanho = 9, bool negrito = false, string cor = IdentidadeExportacao.Texto, float espacoDepois = 8)
        {
            var passo = tamanho * 1.45f;
            foreach (var linha in Quebrar(texto, Area, tamanho, negrito))
            {
                GarantirEspaco(passo); Escrever(linha, Margem, y, tamanho, negrito, cor); y += passo;
            }
            y += espacoDepois;
        }
        public void Titulo(string texto, float tamanho = 11) { GarantirEspaco(100); y += 5; Paragrafo(texto, tamanho, true, Institucional); }

        public void QuadroPeriodo(ContextoExportacao c)
        {
            GarantirEspaco(55);
            Retangulo(Margem, y, Area, 46, Cabecalho); Retangulo(Margem, y, 3, 46, Institucional);
            Escrever("Período do recorte", Margem + 12, y + 10, bold: true);
            Escrever(Periodo(c), Margem + 12, y + 24);
            Escrever("Cliente", Margem + Area / 2 + 12, y + 10, bold: true);
            Escrever("Todos os clientes", Margem + Area / 2 + 12, y + 24);
            y += 54;
        }
        public void Indicadores(decimal? receita, decimal? custo, decimal? resultado)
        {
            GarantirEspaco(60); y += 8;
            var valores = new[] { receita, custo, resultado }; var rotulos = new[] { "Receita", "Custo", "Resultado" };
            for (var i = 0; i < 3; i++)
            {
                var x = Margem + Area * i / 3;
                var texto = Moeda(valores[i]);
                var tamanho = valores[i] is null ? 13f : 18f;
                // A soma de mil valores válidos pode ultrapassar a coluna a 18 pt.
                // Medir novamente após reduzir: hinting pode tornar a largura não proporcional.
                while (Medir(texto, tamanho, true) > Area / 3 - 12) tamanho -= 0.25f;
                Escrever(rotulos[i], x, y, cor: Secundario);
                Escrever(texto, x, y + 18, tamanho, true, valores[i] < 0 ? Negativo : Institucional);
            }
            y += 56;
        }
        public void Faixa(string texto) => CaixaTexto(texto, Cabecalho, Institucional, true);
        public void Aviso(string texto) => CaixaTexto(texto, AlertaFundo, Alerta, false);
        void CaixaTexto(string texto, string fundo, string cor, bool bold)
        {
            var linhas = Quebrar(texto, Area - 24, 9, bold); var offset = 0;
            while (offset < linhas.Count)
            {
                GarantirEspaco(40);
                var quantidade = Math.Min(linhas.Count - offset, Math.Max(1, (int)((Limite - y - 24) / 14)));
                Retangulo(Margem, y, Area, quantidade * 14 + 24, fundo);
                for (var i = 0; i < quantidade; i++) Escrever(linhas[offset + i], Margem + 12, y + 12 + i * 14, 9, bold, cor);
                y += quantidade * 14 + 32; offset += quantidade;
                if (offset < linhas.Count) NovaPagina();
            }
        }

        public void BannerInstalacao(int id, ContextoExportacao c)
        {
            Retangulo(Margem, y, Area, 46, Institucional);
            Escrever("ZL ENGENHARIA", Margem + 12, y + 9, 11, cor: Branco);
            Escrever("Sistema de Gestão de Obras", Margem + 12, y + 25, 8, cor: Branco);
            Escrever("Emissão: " + Emissao(c), Largura - Margem - 12, y + 10, 8, cor: Branco, direita: true);
            Escrever($"OBRA #{id}", Largura - Margem - 12, y + 25, 9, cor: Branco, direita: true);
            y += 54;
        }
        sealed record LinhaCartao(string Rotulo, string Valor, bool Campo = false, bool Separador = false)
        {
            public float Altura => Separador ? 28 : 14;
        }
        public void CartaoInstalacao(DocumentoInstalacao d)
        {
            var linhas = new List<LinhaCartao>();
            foreach (var campo in new[] { ("Obra", $"#{d.ObraId} — {d.Cliente}"), ("Cliente", d.Cliente), ("Endereço", Texto(d.Endereco)), ("Situação", Situacao(d.Status)), ("Projeto", Texto(d.Projeto)) })
            {
                var partes = Quebrar(campo.Item2, Area - 116, 8.5f);
                linhas.AddRange(partes.Select((parte, i) => new LinhaCartao(i == 0 ? campo.Item1 : "", parte, true)));
            }
            foreach (var campo in new[] { ("Observações técnicas", d.Descricao), ("Instruções de instalação", d.Instrucoes) })
            {
                linhas.Add(new("", campo.Item1, Separador: true));
                linhas.AddRange(Quebrar(Texto(campo.Item2), Area - 32, 8.5f).Select(parte => new LinhaCartao("", parte)));
            }
            var offset = 0;
            while (offset < linhas.Count)
            {
                GarantirEspaco(85);
                var quantidade = 0; float altura = 44;
                while (offset + quantidade < linhas.Count && y + altura + linhas[offset + quantidade].Altura <= Limite)
                    altura += linhas[offset + quantidade++].Altura;
                if (quantidade == 0) { NovaPagina(); continue; }
                Retangulo(Margem, y, Area, altura, Superficie); Linha(Margem, y, Area); Linha(Margem, y + altura, Area);
                Retangulo(Margem, y, 3.5f, altura, Institucional);
                Escrever("Identificação da obra" + (offset > 0 ? " — continuação" : ""), Margem + 16, y + 16, 9, true);
                var top = y + 39;
                foreach (var linha in linhas.Skip(offset).Take(quantidade))
                {
                    if (linha.Separador) { Linha(Margem + 16, top, Area - 32); Escrever(linha.Valor, Margem + 16, top + 8, 8, cor: Secundario); }
                    else if (linha.Campo) { Escrever(linha.Rotulo, Margem + 16, top, 8.5f, cor: Secundario); Escrever(linha.Valor, Margem + 84, top, 8.5f); }
                    else Escrever(linha.Valor, Margem + 16, top, 8.5f);
                    top += linha.Altura;
                }
                offset += quantidade; y += altura + 8;
                if (offset < linhas.Count) NovaPagina();
            }
        }

        public void Tabela(string[] titulos, IEnumerable<string[]> registros, float[] larguras, int[]? direita = null, bool suave = false)
        {
            var escala = Area / larguras.Sum(); var colunas = larguras.Select(w => w * escala).ToArray();
            var cabecalho = titulos.Select((t, i) => Quebrar(t, colunas[i] - 10, 8, true)).ToArray();
            var alturaCabecalho = Math.Max(25, cabecalho.Max(l => l.Count) * 11.6f + 14);
            void CabecalhoTabela()
            {
                GarantirEspaco(alturaCabecalho + 28); Retangulo(Margem, y, Area, alturaCabecalho, suave ? Cabecalho : Institucional);
                var x = Margem;
                for (var i = 0; i < cabecalho.Length; i++)
                {
                    for (var j = 0; j < cabecalho[i].Count; j++) Escrever(cabecalho[i][j], x + 5, y + 7 + j * 11.6f, 8, true, suave ? IdentidadeExportacao.Texto : Branco);
                    x += colunas[i];
                }
                y += alturaCabecalho;
            }
            CabecalhoTabela(); var indice = 0;
            foreach (var registro in registros)
            {
                var celulas = registro.Select((t, i) => Quebrar(t, colunas[i] - 16)).ToArray();
                var total = celulas.Max(l => l.Count); var offset = 0;
                while (offset < total)
                {
                    var capacidade = (int)((Limite - y - 14) / 13);
                    if (capacidade < 1) { NovaPagina(); CabecalhoTabela(); capacidade = (int)((Limite - y - 14) / 13); }
                    var quantidade = Math.Min(total - offset, capacidade); var altura = Math.Max(27, quantidade * 13 + 14);
                    Retangulo(Margem, y, Area, altura, indice % 2 == 0 ? Branco : Superficie);
                    var x = Margem;
                    for (var i = 0; i < celulas.Length; i++)
                    {
                        var alinharDireita = direita?.Contains(i) == true;
                        for (var j = offset; j < Math.Min(celulas[i].Count, offset + quantidade); j++)
                        {
                            var texto = celulas[i][j];
                            Escrever(texto, alinharDireita ? x + colunas[i] - 8 : x + 8, y + 7 + (j - offset) * 13,
                                cor: texto.StartsWith("-R$") ? Negativo : IdentidadeExportacao.Texto, direita: alinharDireita);
                        }
                        x += colunas[i];
                    }
                    Linha(Margem, y + altura, Area, altura: 0.4f); y += altura; offset += quantidade;
                    if (offset < total) { NovaPagina(); CabecalhoTabela(); }
                }
                indice++;
            }
            if (indice == 0) { GarantirEspaco(27); Escrever("Nenhum registro", Margem + 8, y + 7, cor: Secundario); y += 27; }
            y += 8;
        }

        public byte[] Concluir()
        {
            FinalizarPagina();
            using var saida = new MemoryStream();
            using var documento = SKDocument.CreatePdf(saida, new SKDocumentPdfMetadata { Title = titulo, Author = "ZL Engenharia", Creator = "ZL Engenharia", Creation = contexto.Emissao.UtcDateTime, Modified = contexto.Emissao.UtcDateTime }) ?? throw FalhaExportacao.Geracao();
            for (var i = 0; i < paginas.Count; i++)
            {
                canvas = documento.BeginPage(Largura, Altura); canvas.DrawPicture(paginas[i]);
                var top = Altura - (retrato ? 61 : 74);
                Linha(Margem, top, Area, altura: 0.6f);
                Escrever("ZL Engenharia • Sistema de Gestão de Obras", Margem, top + 10, 7.5f, cor: Secundario);
                Escrever($"Página {i + 1} de {paginas.Count}", Largura - Margem, top + 10, 8, cor: Secundario, direita: true);
                documento.EndPage();
            }
            documento.Close(); return saida.ToArray();
        }
        public void Dispose()
        {
            gravador?.Dispose();
            foreach (var p in paginas) p.Dispose();
            foreach (var f in fontes.Values) f.Dispose();
            foreach (var t in tintas.Values) t.Dispose();
            normal.Dispose(); negrito.Dispose();
        }
    }
}
