import { useRelogioTemporal } from "@/shared/hooks/useHojeOperacional";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { baixarArquivoBlob } from "@/shared/lib/arquivoBlob";
import { capturarSessaoOperacional, deveExibirErroLocal, exigirSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { contextoDemonstracao, contextoDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import { periodoCivilValido } from "@/shared/lib/datas/civil";
import { hojeCivilOperacional } from "@/shared/lib/datas/instantes";
import { useMutacaoSessao } from "@/shared/hooks/useMutacaoSessao";
import { ApiErro } from "@/shared/api/api";
import { exportarRelatorio } from "../services/relatorios";
import type { FiltrosExportacaoRelatorio, FormatoRelatorio, PedidoExportacaoRelatorio } from "../types/relatorios";

export function useExportacaoRelatorios(filtros: FiltrosExportacaoRelatorio) {
  const relogio = useRelogioTemporal();
  const [formatoAtivo, setFormatoAtivo] = useState<FormatoRelatorio | null>(null);
  const montado = useRef(false);
  const ocupado = useRef(false);
  const disparo = useRef(0);
  const download = useRef<(() => void) | null>(null);
  const mutacao = useMutacaoSessao<Blob, PedidoExportacaoRelatorio>({
    retry: false,
    mutationFn: async (pedido, sessao) => {
      const blob = await exportarRelatorio(pedido.formato, pedido.filtros, sessao);
      exigirSessaoOperacional(sessao);
      return blob;
    },
  });
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; disparo.current += 1; download.current?.(); download.current = null; };
  }, []);

  async function exportar(formato: FormatoRelatorio) {
    if (ocupado.current) return;
    if (!periodoCivilValido(filtros.periodoInicio, filtros.periodoFim)) {
      toast.error("Informe início e fim válidos, com o fim igual ou posterior ao início.");
      return;
    }
    let dataNome: string;
    try { dataNome = hojeCivilOperacional(relogio.agoraMs(), relogio.politica); }
    catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não foi possível obter a data do relatório."); return; }
    ocupado.current = true;
    const id = ++disparo.current;
    const origem = contextoDemonstracao();
    const sessao = capturarSessaoOperacional();
    const vigente = () => montado.current && disparo.current === id && contextoDemonstracaoVigente(origem) && sessaoOperacionalVigente(sessao);
    download.current?.();
    download.current = null;
    setFormatoAtivo(formato);
    try {
      const blob = await mutacao.mutateAsync({ formato, filtros }, undefined, sessao);
      if (!vigente()) return;
      download.current = baixarArquivoBlob(blob, `relatorio-zl-${dataNome}.${formato === "pdf" ? "pdf" : "xlsx"}`);
      toast.success(`Relatório exportado em ${formato.toUpperCase()}`);
    } catch (erro) {
      if (vigente() && deveExibirErroLocal(erro)) toast.error(erro instanceof ApiErro ? erro.message : "Erro ao exportar relatório");
    } finally {
      if (disparo.current === id) {
        ocupado.current = false;
        if (montado.current) setFormatoAtivo(null);
      }
    }
  }
  return { exportando: formatoAtivo !== null, formatoAtivo, exportar: (formato: FormatoRelatorio) => { void exportar(formato); } };
}
