import { useState, type ReactNode } from "react";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { DateRangePickerBR } from "@/shared/components/ui/DateRangePickerBR";
import { dateLocalParaIso, hojeCivilSaoPaulo } from "@/shared/lib/datas/civil";
import { Loader2, Download, BarChart3, ChevronDown, TrendingUp, FileText } from "lucide-react";
import { varianteStatusObra, rotuloStatusObra } from "@/shared/lib/statusObra";
import { resumirObras } from "../lib/resumoObras";
import { useCatalogoObras } from "@/shared/hooks/useCatalogoObras";
import { useExportacaoRelatorios } from "../hooks/useExportacaoRelatorios";

export default function Relatorios({ acaoCompartilhar }: { acaoCompartilhar?: ReactNode }) {
  const { data: listaObras, isLoading: loadingObras, isError: erroObras, refetch: refetchObras } = useCatalogoObras();
  const [clienteSelecionado, setClienteSelecionado] = useState<string>("todos");
  const [obraSelecionada, setObraSelecionada] = useState<string>("todas");
  const [tipoRelatorio, setTipoRelatorio] = useState<"financeiro" | "cronograma">("financeiro");
  const [periodoInicio, setPeriodoInicio] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return dateLocalParaIso(d);
  });
  const [periodoFim, setPeriodoFim] = useState(() => hojeCivilSaoPaulo());

  const clientes = ["todos", ...new Set((listaObras?.itens ?? []).map(obra => obra.clienteNome))];
  const resumo = resumirObras(listaObras?.itens ?? [], clienteSelecionado, obraSelecionada);
  const obrasDoPeriodo = resumo.itens;
  const totalObras = resumo.totalObras;
  const obrasConcluidasCount = resumo.concluidas;
  const totalPaineis = resumo.totalPaineis;
  const exportacao = useExportacaoRelatorios({ periodoInicio, periodoFim, tipo: tipoRelatorio });
  const { exportando, formatoAtivo } = exportacao;
  const exportandoExcel = formatoAtivo === "excel";
  const exportandoPdf = formatoAtivo === "pdf";

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <PageHeader title="Relatórios e Exportação">
        <Button
          variant="outline"
          onClick={() => exportacao.exportar("excel")}
          disabled={exportando}
          className="controle-compacto h-7 px-2.5 text-xs font-medium border-border-strong text-foreground-secondary shadow-none"
        >
          {exportandoExcel ? <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> : <Download className="w-3.5 h-3.5 text-success" />}
          Exportar Excel
        </Button>
        <Button
          variant="outline"
          onClick={() => exportacao.exportar("pdf")}
          disabled={exportando}
          className="controle-compacto h-7 px-2.5 text-xs font-medium border-border-strong text-foreground-secondary shadow-none"
        >
          {exportandoPdf ? <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> : <Download className="w-3.5 h-3.5 text-destructive" />}
          Exportar PDF
        </Button>
        {acaoCompartilhar}
      </PageHeader>

      {erroObras && <div className="flex-1 overflow-y-auto p-6"><FeedbackErro mensagem="Não foi possível carregar os dados do relatório." onTentarNovamente={() => { void refetchObras(); }} /></div>}
      <div hidden={erroObras} className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 bg-background-app">
        <div className="max-w-5xl mx-auto space-y-5">
          <p className="text-xs text-muted-foreground">O arquivo usa o tipo e o período escolhidos. Cliente e obra filtram apenas o resumo geral abaixo.</p>
          <div className="bg-surface rounded-xl border border-border-subtle p-4 grid grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="col-span-2 lg:col-span-2 space-y-1">
              <label htmlFor="relatorio-periodo" className="block text-[11px] font-medium text-muted-foreground">
                Período da exportação
              </label>
              <DateRangePickerBR
                id="relatorio-periodo"
                variante="campo"
                align="start"
                className="w-full"
                dataInicial={periodoInicio}
                dataFinal={periodoFim}
                onChange={(inicio, fim) => {
                  setPeriodoInicio(inicio);
                  setPeriodoFim(fim);
                }}
                ariaLabel="Período do relatório"
              />
            </div>

            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label htmlFor="relatorio-cliente" className="block text-[11px] font-medium text-muted-foreground">
                Cliente
              </label>
              <div className="relative">
                <select
                  id="relatorio-cliente"
                  value={clienteSelecionado}
                  onChange={(e) => {
                    setClienteSelecionado(e.target.value);
                    setObraSelecionada("todas");
                  }}
                  disabled={loadingObras}
                  className="w-full appearance-none h-8 text-xs border border-border-strong rounded-lg pl-2.5 pr-7 focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 transition-colors bg-surface text-foreground cursor-pointer"
                >
                  {clientes.map((c) => (
                    <option key={c} value={c} className="bg-surface text-foreground">
                      {c === "todos" ? "Todos os clientes" : c}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label htmlFor="relatorio-obra" className="block text-[11px] font-medium text-muted-foreground">
                Obra
              </label>
              <div className="relative">
                <select
                  id="relatorio-obra"
                  value={obraSelecionada}
                  onChange={(e) => setObraSelecionada(e.target.value)}
                  disabled={loadingObras}
                  className="w-full appearance-none h-8 text-xs border border-border-strong rounded-lg pl-2.5 pr-7 focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 transition-colors bg-surface text-foreground cursor-pointer"
                >
                  <option value="todas">Todas as obras</option>
                  {(listaObras?.itens ?? []).filter(obra => clienteSelecionado === "todos" || obra.clienteNome === clienteSelecionado).map((o) => (
                    <option key={o.id} value={String(o.id)}>
                      {o.clienteNome}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 space-y-1">
              <label htmlFor="relatorio-tipo" className="block text-[11px] font-medium text-muted-foreground">
                Tipo
              </label>
              <div className="relative">
                <select
                  id="relatorio-tipo"
                  value={tipoRelatorio}
                  onChange={(e) =>
                    setTipoRelatorio(e.target.value as "financeiro" | "cronograma")
                  }
                  className="w-full appearance-none h-8 text-xs border border-border-strong rounded-lg pl-2.5 pr-7 focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 transition-colors bg-surface text-foreground cursor-pointer"
                >
                  <option value="financeiro">Financeiro e Custos</option>
                  <option value="cronograma">Cronograma e Execução</option>
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
              </div>
            </div>
          </div>
          {loadingObras ? (
            <div role="progressbar" aria-label="Carregando dados do relatório" className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 motion-safe:animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-surface rounded-xl p-5 border border-border-subtle">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-muted-foreground">Obras no resumo</p>
                  <FileText className="w-4 h-4 text-muted-foreground" />
                </div>
                <p className="text-2xl font-bold font-mono tracking-tight tabular-nums text-foreground">{totalObras}</p>
                <p className="text-xs text-muted-foreground mt-1">obras no filtro atual</p>
              </div>

              <div className="bg-surface rounded-xl p-5 border border-border-subtle">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-muted-foreground">Concluídas</p>
                  <TrendingUp className="w-4 h-4 text-success" />
                </div>
                <p className="text-2xl font-bold font-mono tracking-tight tabular-nums text-foreground">{obrasConcluidasCount}</p>
                <p className="text-xs text-muted-foreground tabular-nums mt-1">
                  {totalObras > 0 ? Math.round((obrasConcluidasCount / totalObras) * 100) : 0}% de conclusão
                </p>
              </div>

              <div className="bg-surface rounded-xl p-5 border border-border-subtle">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-muted-foreground">Total de Painéis</p>
                  <BarChart3 className="w-4 h-4 text-muted-foreground" />
                </div>
                <p className="text-2xl font-bold font-mono tracking-tight tabular-nums text-foreground">{totalPaineis.toLocaleString("pt-BR")}</p>
                <p className="text-xs text-muted-foreground mt-1">painéis instalados / previstos</p>
              </div>
            </div>
          )}
          <div className="bg-surface rounded-xl border border-border-subtle overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold text-foreground">Obras cadastradas</h3>
              </div>
              <span className="text-xs font-medium font-mono tabular-nums px-2.5 py-0.5 bg-surface-subtle text-foreground-secondary rounded-full border border-border-subtle">
                Resumo geral
              </span>
            </div>

            {loadingObras ? (
              <div className="flex justify-center py-16">
                <Loader2 className="w-6 h-6 motion-safe:animate-spin text-muted-foreground" />
              </div>
            ) : obrasDoPeriodo.length === 0 ? (
              <EmptyState
                icone={BarChart3}
                titulo="Nenhuma obra para os filtros selecionados"
                descricao="Ajuste os filtros de cliente ou obra para visualizar os registros."
              />
            ) : (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela com rolagem horizontal">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border-subtle text-xs font-semibold text-muted-foreground">
                      <th scope="col" className="py-3 px-6 text-left min-w-[240px]">Cliente / Obra</th>
                      <th scope="col" className="py-3 px-5 text-left w-36">Status</th>
                      <th scope="col" className="py-3 px-6 text-right w-36">Painéis</th>
                      <th scope="col" className="py-3 px-6 text-left min-w-[160px]">Cidade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {obrasDoPeriodo.map((obra) => {
                      const rotuloStatus =
                        rotuloStatusObra(obra.status);
                      return (
                        <tr key={obra.id} className="hover:bg-surface-subtle/50 transition-colors">
                          <td className="py-3.5 px-6">
                            <p className="font-semibold text-foreground text-sm leading-snug">
                              {obra.clienteNome}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {obra.categoria || "Residencial"}
                            </p>
                          </td>
                          <td className="py-3.5 px-5">
                            <Badge
                              variante={varianteStatusObra(obra.status)}
                              tamanho="sm"
                              comBorda
                              className="px-2.5 text-xs whitespace-nowrap"
                            >
                              {rotuloStatus}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-6 text-right font-mono text-sm font-bold tabular-nums text-foreground">
                            {obra.quantidadePaineis ? obra.quantidadePaineis.toLocaleString("pt-BR") : "—"}
                          </td>
                          <td className="py-3.5 px-6 text-left text-sm text-foreground-secondary">
                            {obra.cidade || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
