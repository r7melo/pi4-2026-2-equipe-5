using System.Diagnostics;
using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Backend.Api;
using Backend.Api.Exportacoes;
using ClosedXML.Excel;
using Npgsql;
using UglyToad.PdfPig;

var conexao = Environment.GetEnvironmentVariable("EXPORTACAO_TEST_CONNECTION") ?? throw new Exception("Banco de testes não configurado.");
var url = Environment.GetEnvironmentVariable("EXPORTACAO_TEST_URL") ?? throw new Exception("API de testes não configurada.");
var saida = Environment.GetEnvironmentVariable("EXPORTACAO_TEST_OUTPUT") ?? "/output";
Directory.CreateDirectory(saida);
var banco = new BancoDados(conexao);
var contexto = new ContextoExportacao(new(2026, 12, 1), new(2026, 12, 31), DateTimeOffset.Parse("2026-12-15T12:00:00Z"));
var resultados = new List<string>();
var leituras = new Dictionary<string, object>();
var senha = "Exportacao138!Teste"; // Somente contas sintéticas do banco descartável.

if (args.Contains("--limites"))
{
    var lista=Enumerable.Range(1,10000).Select(id=>new IntegranteExportacao(id,"Instalador "+id,new(2026,12,1),new(2026,12,4))).ToArray();
    var p=new ProgramacaoExportacao(1,1,new(2026,12,1),new(2026,12,4),1,1,lista);
    PrepararExportacao.ConferirProgramacoes([p]);
    Falha(()=>PrepararExportacao.ConferirProgramacoes([p with{Integrantes=lista.Append(lista[0]).ToArray()}]),400);
    PrepararExportacao.ConferirProgramacoes(Enumerable.Repeat(p with{Integrantes=[]},1000).ToArray());
    Falha(()=>PrepararExportacao.ConferirProgramacoes(Enumerable.Repeat(p with{Integrantes=[]},1001).ToArray()),400);
    var longo=string.Concat(Enumerable.Repeat("a😀 ",1500))+"FIM_UNICODE";
    var d=new DocumentoInstalacao(contexto,1,"Cliente",null,"EmAndamento",longo,null,null,[],[]);
    using(var w=new XLWorkbook(new MemoryStream(ExportacaoXlsx.Instalacao(d))))
        Check(w.Worksheet("Instalação").Cell("B7").GetString()==longo,"Texto Unicode cortado.");
    var limite=PrepararExportacao.Financeiro(contexto,[new(1,new string('a',32767),"EmAndamento",null,null,null,null,null,null)]);
    using(var w=new XLWorkbook(new MemoryStream(ExportacaoXlsx.Financeiro(limite))))
        Check(w.Worksheet("Obras").Cell("B2").GetString().Length==32767,"Limite XLSX não preservado.");
    var clienteExtenso=string.Join(" ",Enumerable.Repeat("Cliente técnico",900))+" FIM_LINHA";
    var linhaExtensa=PrepararExportacao.Financeiro(contexto,[new(1,clienteExtenso,"EmAndamento",1,null,null,null,null,null)]);
    var pdfExtenso=ExportacaoPdf.Financeiro(linhaExtensa);
    using(var pdf=PdfDocument.Open(pdfExtenso))
    {
        var texto=string.Concat(pdf.GetPages().Select(p=>p.Text));
        Check(pdf.NumberOfPages>1&&texto.Contains("FIM_LINHA")&&System.Text.RegularExpressions.Regex.Matches(texto,"técnico").Count==900,"Linha longa PDF perdeu conteúdo.");
        Check(pdf.GetPages().All(p=>p.Text.Contains($"Página {p.Number} de {pdf.NumberOfPages}")&&p.Letters.All(l=>l.BoundingBox.Bottom>=25&&l.BoundingBox.Top<=p.Height-20)),"Linha longa invadiu rodapé/margem.");
    }
    await File.WriteAllBytesAsync(Path.Combine(saida,"financeiro-linha-longa.pdf"),pdfExtenso);
    foreach(var negativo in new[]{false,true})
    {
        var linhasMaximas=Enumerable.Range(1,1000).Select(id=>new LinhaFinanceira(id,"Cliente de auditoria","Concluido",24,null,
            negativo?0m:9999999999.99m,negativo?9999999999.99m:0m,0m,negativo?9999999999.99m:0m)).ToArray();
        var financeiroMaximo=PrepararExportacao.Financeiro(contexto,linhasMaximas);
        var bytesMaximos=ExportacaoPdf.Financeiro(financeiroMaximo);
        using var pdf=PdfDocument.Open(bytesMaximos);
        Check(pdf.GetPages().All(p=>p.Letters.All(l=>l.BoundingBox.Left>=43&&l.BoundingBox.Right<=p.Width-43&&l.BoundingBox.Bottom>=25&&l.BoundingBox.Top<=p.Height-20)),"Totais máximos ultrapassam margens.");
        // Só os três valores dos indicadores usam 14–18 pt; o título usa 19 pt.
        var valores=pdf.GetPage(1).Letters.Where(l=>l.FontSize>=14&&l.FontSize<=18).ToArray();
        var texto=string.Concat(valores.Select(l=>l.Value));
        Check(texto.Contains(IdentidadeExportacao.Moeda(financeiroMaximo.Resultado)),"Total máximo perdeu valor/sinal.");
        for(var i=1;i<valores.Length;i++)
            Check(valores[i].BoundingBox.Left>=valores[i-1].BoundingBox.Right-0.6,"Indicadores máximos sobrepostos.");
        await File.WriteAllBytesAsync(Path.Combine(saida,negativo?"total-negativo.pdf":"total-maximo.pdf"),bytesMaximos);
    }
    await File.WriteAllTextAsync(Path.Combine(saida,"limites.json"),JsonSerializer.Serialize(new{fronteiras=true,unicodeXlsx=true,celula32767=true,linhaPdf900=true,totaisMaximosPositivosNegativos=true,margensIndicadores=true}));
    Console.WriteLine("PASSOU: fronteiras 1.000/1.001 e 10.000/10.001; célula 32.767 e continuação Unicode.");
    Console.WriteLine("PASSOU: linha de tabela PDF atravessa páginas com 900 ocorrências preservadas, cabeçalho e rodapés.");
    Console.WriteLine("PASSOU: totais máximos positivos/negativos sem ultrapassar margens ou sobrepor indicadores.");
    return;
}

await Caso("Fixture sintética equivalente às referências", async () =>
{
    var hash = BCrypt.Net.BCrypt.HashPassword(senha, 4);
    await Sql("UPDATE usuario SET senha=@hash, ativo=true, tentativas_login=0, bloqueado_ate=NULL WHERE id IN(1,2,3,5)", ("hash", hash));
    await Sql("""
        UPDATE obra SET data_inicio_real=NULL, data_fim_real=NULL, data_inicio_estimada='2000-01-01', data_fim_estimada='2000-01-04';
        UPDATE cliente SET nome='Cliente Solar São José' WHERE id=7;
        UPDATE cliente SET nome='Granja de demonstração' WHERE id=8;
        UPDATE obra SET status='Concluido', quantidade_paineis=24, data_inicio_real='2026-12-01',
            endereco='Rua das Palmeiras, 120 — Campinas/SP', descricao='Telhado metálico. Acesso pela lateral.',
            instrucoes='Fixar estrutura antes dos painéis.', projeto_arquivo='projeto-sintetico.pdf' WHERE id=307;
        UPDATE obra SET status='EmAndamento', substatus_pos_conclusao=NULL, quantidade_paineis=48,
            data_inicio_estimada='2026-12-10', data_fim_estimada='2026-12-15' WHERE id=308;
        UPDATE relatorio_custo SET custo_mao_obra=10000,custo_insumos=4500,valor_obra=30000 WHERE id_obra=307;
        DELETE FROM material WHERE id_obra=307;
        UPDATE material SET id_obra=307, tipo='Painel solar 550W', quantidade=24 WHERE id=501;
        UPDATE produto SET nome='Painel solar 550W', tipo='Painel', unidade='un' WHERE id=(SELECT id_produto FROM material WHERE id=501);
        BEGIN;
        INSERT INTO programacao_obra(id,id_obra,data_inicio,data_fim,prioridade) VALUES(701,307,'2026-12-01','2026-12-04',1);
        INSERT INTO equipe_temporal(id_programacao,pessoas_previstas) VALUES(701,2);
        INSERT INTO equipe_integrante(id_equipe,id_usuario) SELECT id,5 FROM equipe_temporal WHERE id_programacao=701;
        INSERT INTO equipe_integrante(id_equipe,id_usuario) SELECT id,8 FROM equipe_temporal WHERE id_programacao=701;
        COMMIT;
        """);
});

await Caso("Apuração decimal, ausência, zero e prejuízo", () =>
{
    var doc = PrepararExportacao.Financeiro(contexto,
    [new(1,"A","Concluido",24,null,0.50m,0.10m,0.20m,0.30m), new(2,"B","EmAndamento",null,null,100m,10m,20m,30m),
     new(3,"C","Concluido",null,null,100m,null,20m,null), new(4,"D","Concluido",null,null,0m,0m,0m,0m),
     new(5,"E","Concluido",null,null,10m,50m,50m,100m)]);
    Check(doc.Apuradas == 3 && doc.Resultado == -89.8m && doc.Obras[1].Apuracao is null && doc.Obras[2].Apuracao is null, "Apuração indevida ou precisão perdida.");
    Check(PrepararExportacao.Financeiro(contexto, []).Receita is null, "Vazio virou zero.");
    Falha(() => PrepararExportacao.Financeiro(contexto,[new(1,"A","Concluido",1,null,1,1,1,9)]),500);
    return Task.CompletedTask;
});

await Caso("Consultas reais, filtros inclusivos, ausência e obra excluída", async () =>
{
    var d = banco.ExportarFinanceiro(contexto);
    Check(d.Obras.Count == 2 && d.Apuradas == 1 && d.Resultado == 15500m, "Recorte ou apuração SQL incorreto.");
    Check(banco.ExportarFinanceiro(contexto with { Inicio=new(2026,12,1), Fim=new(2026,12,1) }).Obras.Single().Id == 307,"Borda financeira incorreta.");
    Check(banco.ExportarCronograma(contexto with { Inicio=new(2026,12,4), Fim=new(2026,12,4) }).Programacoes.Single().Id == 701,"Sobreposição não inclusiva.");
    var instalacao=banco.ExportarInstalacao(307, contexto)!;
    Check(instalacao.Descricao!.Contains("Telhado") && instalacao.Instrucoes!.Contains("Fixar") && instalacao.Materiais.Single().Id==501,"Dossiê não preserva campos ou mistura materiais.");
    Check(instalacao.Programacoes.Single().Integrantes.Count==2,"Equipe incorreta.");
    await Sql("UPDATE produto SET nome='Produto renomeado no catálogo' WHERE id=(SELECT id_produto FROM material WHERE id=501)");
    var renomeado=PrepararExportacao.DescricaoMaterial(banco.ExportarInstalacao(307,contexto)!.Materiais.Single());
    Check(renomeado.Contains("Painel solar 550W")&&renomeado.Contains("Catálogo atual: Produto renomeado"),"Descrição histórica ou catálogo atual perdido.");
    await Sql("UPDATE produto SET nome='Painel solar 550W' WHERE id=(SELECT id_produto FROM material WHERE id=501)");
    Check(banco.ExportarInstalacao(999999, contexto) is null,"Obra inexistente exportada.");
    await Sql("UPDATE obra SET excluida_em=now() WHERE id=308");
    Check(banco.ExportarInstalacao(308,contexto) is null && banco.ExportarFinanceiro(contexto).Obras.Count==1,"Obra excluída exposta.");
    await Sql("UPDATE obra SET excluida_em=NULL WHERE id=308");
});

await Caso("PDF/XLSX tipados e paridade com o modelo comum", async () =>
{
    var documentos = new Dictionary<string,object> { ["financeiro"] = banco.ExportarFinanceiro(contexto),
        ["cronograma"]=banco.ExportarCronograma(contexto), ["instalacao"]=banco.ExportarInstalacao(307,contexto)! };
    foreach(var (nome,doc) in documentos) foreach(var formato in new[]{"pdf","xlsx"})
    {
        var bytes=Exportacao.Gerar(doc,formato);
        await File.WriteAllBytesAsync(Path.Combine(saida,nome+"-modelo."+formato),bytes);
        if(formato=="pdf")
        {
            using var pdf=PdfDocument.Open(bytes);
            var texto=string.Join("\n",pdf.GetPages().Select(p=>p.Text));
            Check(!texto.Contains("fictíci") && !texto.Contains("Demonstração"),"Rótulo fictício no PDF real.");
            Check(pdf.GetPages().All(p=>p.Letters.All(l=>l.BoundingBox.Left>=43 && l.BoundingBox.Right<=p.Width-43 && l.BoundingBox.Bottom>=25 && l.BoundingBox.Top<=p.Height-20)),"Conteúdo fora da página.");
            Check(pdf.GetPages().All(p=>p.Text.Contains($"Página {p.Number} de {pdf.NumberOfPages}")),"Rodapé ou total de páginas incorreto.");
            if(nome=="financeiro") Check(texto.Contains("15.500,00") && texto.Contains("Mão de obra"),"Valores/detalhes ausentes no PDF.");
            if(nome=="instalacao") Check(!texto.Contains("30.000") && texto.Contains("Fixar estrutura"),"Dossiê com valores ou instruções perdidas.");
            leituras[nome+"-pdf"]=new{paginas=pdf.NumberOfPages,texto};
        }
        else
        {
            using var xlsx=new XLWorkbook(new MemoryStream(bytes));
            Check(xlsx.Worksheets.All(s=>s.CellsUsed().All(c=>!c.HasFormula)),"Texto virou fórmula.");
            if(nome=="financeiro")
            {
                Check(xlsx.Worksheets.Select(s=>s.Name).SequenceEqual(new[]{"Resumo","Obras","Custos"}),"Abas financeiras divergentes.");
                Check(xlsx.Worksheet("Obras").Cell("G2").GetValue<decimal>()==30000 && xlsx.Worksheet("Obras").Cell("E2").DataType==XLDataType.DateTime,"Moeda/data não tipadas.");
                Check(xlsx.Worksheet("Obras").Cell("G3").GetString()=="Não informado","Obra não apurada tem receita.");
            }
            if(nome=="instalacao") Check(xlsx.Worksheets.Select(s=>s.Name).SequenceEqual(new[]{"Instalação","Materiais","Programações"}),"Abas dossiê divergentes.");
            using var zip=new ZipArchive(new MemoryStream(bytes));
            var xml=string.Join("\n",zip.Entries.Where(e=>e.FullName.EndsWith(".xml")).Select(e=>{using var r=new StreamReader(e.Open());return r.ReadToEnd();}));
            if(nome=="instalacao") Check(!System.Text.RegularExpressions.Regex.IsMatch(xml,@">(30000|14500)(\.0*)?<"),"Dados financeiros no ZIP.");
            leituras[nome+"-xlsx"]=new{abas=xlsx.Worksheets.Select(s=>new{s.Name,linhas=s.LastRowUsed()?.RowNumber()}).ToArray()};
        }
    }
});

await Caso("Textos, fórmulas literais, datas antigas e PDF sem configuração especial", () =>
{
    var antigo=PrepararExportacao.Financeiro(contexto,[new(1,"=1+1","Concluido",1,new(1899,12,31),1,0,0,0)]);
    var bytes=ExportacaoXlsx.Financeiro(antigo);
    using(var w=new XLWorkbook(new MemoryStream(bytes)))
    {
        Check(!w.Worksheet("Obras").Cell("B2").HasFormula && w.Worksheet("Obras").Cell("B2").GetString()=="=1+1","Injeção de fórmula.");
        Check(w.Worksheet("Obras").Cell("E2").GetString()=="1899-12-31","Data antiga perdida.");
    }
    foreach(var prefixo in new[]{"+","-","@"})
    {
        var doc=PrepararExportacao.Financeiro(contexto,[new(1,prefixo+"texto","Concluido",null,null,1,0,0,0)]);
        using var w=new XLWorkbook(new MemoryStream(ExportacaoXlsx.Financeiro(doc)));
        Check(w.Worksheet("Obras").Cell("B2").GetString()==prefixo+"texto"&&!w.Worksheet("Obras").Cell("B2").HasFormula,"Texto não literal.");
    }
    Check(PrepararExportacao.Texto(new string('a',32767)).Length==32767,"Limite válido rejeitado.");
    Falha(()=>PrepararExportacao.Texto(new string('a',32768)),422);
    Falha(()=>PrepararExportacao.Texto("a"+string.Concat(Enumerable.Repeat("\nb",254))),422);
    Falha(()=>PrepararExportacao.Texto("a\u0001b"),422);
    Check(ExportacaoPdf.Financeiro(antigo).AsSpan().StartsWith("%PDF"u8),"PDF exige configuração externa.");
    var glifo=PrepararExportacao.Financeiro(contexto,[new(1,"漢字","EmAndamento",1,null,null,null,null,null)]);
    Falha(()=>ExportacaoPdf.Financeiro(glifo),422);
    return Task.CompletedTask;
});

await Caso("Continuação de textos e linhas maiores que uma página", async () =>
{
    var d=banco.ExportarInstalacao(307,contexto)!;
    var longo=string.Join(" ",Enumerable.Repeat("Texto técnico extenso com acentuação e integridade",140))+" FIM_INTEGRAL";
    var doc=d with{Descricao=longo};
    var pdf=ExportacaoPdf.Instalacao(doc);
    using(var p=PdfDocument.Open(pdf)) Check(p.NumberOfPages>1&&string.Concat(p.GetPages().Select(p=>p.Text)).Contains("FIM_INTEGRAL"),"Texto PDF cortado.");
    var xlsx=ExportacaoXlsx.Instalacao(doc);
    using(var w=new XLWorkbook(new MemoryStream(xlsx))) Check(w.Worksheet("Instalação").Cell("B7").GetString()==longo&&w.Worksheet("Instalação").LastRowUsed()!.RowNumber()>20,"Texto XLSX cortado/sem leitura completa.");
    await File.WriteAllBytesAsync(Path.Combine(saida,"instalacao-texto-longo.pdf"),pdf);
    await File.WriteAllBytesAsync(Path.Combine(saida,"instalacao-texto-longo.xlsx"),xlsx);
});

using var cliente=new HttpClient{BaseAddress=new(url),Timeout=TimeSpan.FromSeconds(60)};
var tokens=new Dictionary<string,string>();
await Caso("Login real e matriz de autorização HTTP", async()=>
{
    foreach(var (perfil,email) in new[]{("admin","admin@admin.com"),("financeiro","financeiro@zl.com.br"),("engenharia","engenharia@zlengenharia.com"),("instalador","instalador@zl.com.br")})
    {
        var resposta=await cliente.PostAsJsonAsync("/api/auth/login",new{email,senha});
        Check(resposta.IsSuccessStatusCode,"Login sintético falhou: "+perfil);
        using var json=JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());tokens[perfil]=json.RootElement.GetProperty("token").GetString()!;
    }
    foreach(var perfil in new[]{"admin","financeiro","engenharia","instalador","ausente"})
    {
        var rel=await Pedir("/api/relatorios/export?tipo=financeiro&formato=xlsx",perfil);
        Check((int)rel.StatusCode==(perfil is "admin" or "financeiro"?200:perfil=="ausente"?401:403),"Perfil incorreto relatório: "+perfil);
        var ins=await Pedir("/api/obras/307/instalacao/export?formato=xlsx",perfil);
        Check((int)ins.StatusCode==(perfil=="admin"?200:perfil=="ausente"?401:403),"Perfil incorreto instalação: "+perfil);
    }
    await Sql("UPDATE usuario SET versao_credencial=versao_credencial+1 WHERE id=2");
    Check((await Pedir("/api/relatorios/export?formato=xlsx","engenharia")).StatusCode==HttpStatusCode.Unauthorized,"Token revogado aceito.");
});

await Caso("Seis downloads HTTP reais e erros sem arquivo", async()=>
{
    foreach(var tipo in new[]{"financeiro","cronograma","instalacao"})foreach(var formato in new[]{"pdf","xlsx"})
    {
        var caminho=tipo=="instalacao"?$"/api/obras/307/instalacao/export?formato={formato}":$"/api/relatorios/export?tipo={tipo}&formato={formato}&dataInicio=2026-12-01&dataFim=2026-12-31";
        using var r=await Pedir(caminho,"admin"); var bytes=await r.Content.ReadAsByteArrayAsync();
        Check(r.IsSuccessStatusCode,$"Falha {tipo}/{formato}: {Encoding.UTF8.GetString(bytes.Take(300).ToArray())}");
        Check(r.Headers.CacheControl?.NoStore==true&&r.Content.Headers.ContentDisposition?.FileName is not null,"Cabeçalhos download ausentes.");
        Check(formato=="pdf"?bytes.AsSpan().StartsWith("%PDF"u8):bytes.AsSpan().StartsWith("PK"u8),"Assinatura inválida.");
        await File.WriteAllBytesAsync(Path.Combine(saida,tipo+"-http."+formato),bytes);
    }
    foreach(var (caminho,status) in new[]{("/api/relatorios/export?formato=zip",400),("/api/relatorios/export?formato=pdf&dataInicio=abc",400),("/api/relatorios/export?formato=pdf&dataInicio=2026-12-31&dataFim=2026-12-01",400),("/api/obras/999999/instalacao/export?formato=pdf",404)})
    {
        using var r=await Pedir(caminho,"admin");Check((int)r.StatusCode==status&&r.Content.Headers.ContentType?.MediaType=="application/json","Erro baixado como arquivo.");
    }
});

await Caso("Concorrência entre recortes",async()=>
{
    var a=await Task.WhenAll(Enumerable.Range(0,8).Select(async i=>
    {
        using var r=await Pedir($"/api/relatorios/export?tipo=financeiro&formato=xlsx&dataInicio=2026-12-{(i%2==0?"01":"10")}&dataFim=2026-12-{(i%2==0?"01":"10")}","admin");
        using var w=new XLWorkbook(new MemoryStream(await r.Content.ReadAsByteArrayAsync()));
        return w.Worksheet("Obras").Cell("A2").GetValue<int>();
    }));
    Check(a.Select((id,i)=>id==(i%2==0?307:308)).All(x=>x),"Documentos concorrentes misturados.");
    await Task.WhenAll(Enumerable.Range(0,8).Select(async i=>
    {
        using var r=await Pedir($"/api/relatorios/export?tipo=financeiro&formato=pdf&dataInicio=2026-12-{(i%2==0?"01":"10")}&dataFim=2026-12-{(i%2==0?"01":"10")}","admin");
        Check(r.IsSuccessStatusCode,"PDF concorrente falhou.");
        using var pdf=PdfDocument.Open(await r.Content.ReadAsByteArrayAsync());
        var texto=string.Concat(pdf.GetPages().Select(p=>p.Text));
        Check(texto.Contains(i%2==0?"307":"308")&&!texto.Contains(i%2==0?"308":"307"),"PDFs concorrentes misturados.");
    }));
});

if (!args.Contains("--sem-benchmark")) await Caso("Limites e benchmark HTTP de 1.000 obras/programações",async()=>
{
    await Sql("""
        BEGIN;
        INSERT INTO obra(id,id_cliente,status,quantidade_paineis,data_inicio_estimada,data_fim_estimada)
            SELECT n,7,'Concluido',24,'2090-01-02','2090-01-05' FROM generate_series(10000,10999)n;
        INSERT INTO relatorio_custo(id_obra,custo_mao_obra,custo_insumos,valor_obra) SELECT n,10000,4500,30000 FROM generate_series(10000,10999)n;
        INSERT INTO programacao_obra(id,id_obra,data_inicio,data_fim,prioridade) SELECT n,n,'2090-01-02','2090-01-05',1 FROM generate_series(10000,10999)n;
        INSERT INTO equipe_temporal(id_programacao,pessoas_previstas) SELECT n,4 FROM generate_series(10000,10999)n;
        INSERT INTO equipe_integrante(id_equipe,id_usuario) SELECT e.id,u.id FROM equipe_temporal e CROSS JOIN usuario u WHERE e.id_programacao BETWEEN 10000 AND 10999 AND u.id IN(5,8,9,11);
        COMMIT;
        """);
    var ctx=contexto with{Inicio=new(2090,1,1),Fim=new(2090,1,31)};
    Check(banco.ExportarFinanceiro(ctx).Obras.Count==1000&&banco.ExportarCronograma(ctx).Programacoes.Sum(p=>p.Integrantes.Count)==4000,"Massa de volume incorreta.");
    var medicoes=new List<object>();
    var dentroDaMeta=true;
    foreach(var tipo in new[]{"financeiro","cronograma"}) foreach(var formato in new[]{"pdf","xlsx"})
    {
        var caminho=$"/api/relatorios/export?tipo={tipo}&formato={formato}&dataInicio=2090-01-01&dataFim=2090-01-31";
        var tempos=new List<double>();double fria=0;int tamanho=0;
        for(var i=0;i<36;i++)
        {
            var sw=Stopwatch.StartNew();using var r=await Pedir(caminho,"admin");var bytes=await r.Content.ReadAsByteArrayAsync();sw.Stop();
            Check(r.IsSuccessStatusCode,"Exportação em volume falhou.");
            if(i==0)fria=sw.Elapsed.TotalMilliseconds;if(i>=6)tempos.Add(sw.Elapsed.TotalMilliseconds);tamanho=bytes.Length;
        }
        var p95=tempos.Order().ElementAt(28);
        dentroDaMeta &= p95 <= 5000;
        medicoes.Add(new{tipo,formato,primeiraVolumeMs=fria,p95Ms=p95,amostrasMs=tempos,bytes=tamanho});
        Console.WriteLine($"BENCH {tipo}/{formato}: P95={p95:F0}ms");
    }
    await File.WriteAllTextAsync(Path.Combine(saida,"benchmark.json"),JsonSerializer.Serialize(medicoes,new JsonSerializerOptions{WriteIndented=true}));
    Check(dentroDaMeta,"P95 acima de 5 segundos; evidência preservada em benchmark.json.");
    await Sql("INSERT INTO obra(id,id_cliente,data_inicio_estimada) VALUES(11000,7,'2090-01-03')");
    Falha(()=>banco.ExportarFinanceiro(ctx),400);
    using(var r=await Pedir("/api/relatorios/export?tipo=financeiro&formato=xlsx&dataInicio=2090-01-01&dataFim=2090-01-31","admin")) Check((int)r.StatusCode==400,"Excesso HTTP truncado.");
    await Sql("""
        BEGIN;
        INSERT INTO programacao_obra(id,id_obra,data_inicio,data_fim) VALUES(11000,11000,'2090-01-03','2090-01-04');
        INSERT INTO equipe_temporal(id_programacao,pessoas_previstas) VALUES(11000,1);
        COMMIT;
        """);
    Falha(()=>banco.ExportarCronograma(ctx),400);
    await Sql("INSERT INTO material(id_obra,id_produto,quantidade,tipo) SELECT 307,(SELECT id_produto FROM material WHERE id=501),1,'sintético' FROM generate_series(1,1000)");
    Falha(()=>banco.ExportarInstalacao(307,contexto),400);
    await Sql("DELETE FROM material WHERE id_obra=307 AND id<>501");
});

await File.WriteAllTextAsync(Path.Combine(saida,"leitura-arquivos.json"),JsonSerializer.Serialize(leituras,new JsonSerializerOptions{WriteIndented=true}));
await File.WriteAllTextAsync(Path.Combine(saida,"resultado.json"),JsonSerializer.Serialize(new{cenarios=resultados,ambiente=Environment.OSVersion.ToString(),cpu=Environment.ProcessorCount,memoria=GC.GetGCMemoryInfo().TotalAvailableMemoryBytes},new JsonSerializerOptions{WriteIndented=true}));
Console.WriteLine($"PASSOU: {resultados.Count} cenários de exportação. Evidências em {saida}.");

async Task Caso(string nome,Func<Task> executar){Console.WriteLine("CENÁRIO: "+nome);await executar();resultados.Add(nome);}
static void Check(bool condicao,string mensagem){if(!condicao)throw new Exception(mensagem);}
static void Falha(Action executar,int status){try{executar();}catch(FalhaExportacao ex){Check(ex.Status==status,$"Status {ex.Status}, esperado {status}. Causa: {ex.InnerException}");return;}throw new Exception("Era esperado erro de exportação.");}
async Task Sql(string sql,params (string Nome,object Valor)[] parametros){await using var c=new NpgsqlConnection(conexao);await c.OpenAsync();await using var cmd=new NpgsqlCommand(sql,c);foreach(var p in parametros)cmd.Parameters.AddWithValue(p.Nome,p.Valor);await cmd.ExecuteNonQueryAsync();}
async Task<HttpResponseMessage> Pedir(string caminho,string perfil){using var req=new HttpRequestMessage(HttpMethod.Get,caminho);if(tokens.TryGetValue(perfil,out var token))req.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);return await cliente.SendAsync(req);}
