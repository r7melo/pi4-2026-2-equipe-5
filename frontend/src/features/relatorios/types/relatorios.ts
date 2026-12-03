export type FormatoRelatorio = "pdf" | "excel";
export interface FiltrosExportacaoRelatorio {
  periodoInicio: string;
  periodoFim: string;
  tipo: "financeiro" | "cronograma";
}
export interface PedidoExportacaoRelatorio {
  formato: FormatoRelatorio;
  filtros: FiltrosExportacaoRelatorio;
}
