import { validarAssinaturaArquivo } from "@/shared/lib/arquivoBlob";
import { normalizarErroExportacao } from "../lib/erroExportacao";
import { api } from "@/shared/api/api";
import type { FiltrosExportacaoRelatorio, FormatoRelatorio } from "../types/relatorios";

export function montarParametrosExportacao(formato: FormatoRelatorio, filtros: FiltrosExportacaoRelatorio): Record<string, string> {
  return { formato: formato === "excel" ? "xlsx" : "pdf", tipo: filtros.tipo, dataInicio: filtros.periodoInicio, dataFim: filtros.periodoFim };
}
export async function exportarRelatorio(formato: FormatoRelatorio, filtros: FiltrosExportacaoRelatorio, sessao: number): Promise<Blob> {
  try {
    const { data } = await api.get<Blob>("/relatorios/export", {
      params: montarParametrosExportacao(formato, filtros), responseType: "blob", sessao403: sessao, politica401: "sessao",
    });
    if (!(await validarAssinaturaArquivo(data, formato === "pdf" ? "pdf" : "xlsx"))) throw new Error("Resposta de exportação inválida. Tente novamente.");
    return data;
  } catch (erro) { throw await normalizarErroExportacao(erro); }
}
