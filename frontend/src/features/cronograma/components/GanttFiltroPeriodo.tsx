import { DateRangePickerBR } from "@/shared/components/ui/DateRangePickerBR";

export interface GanttFiltroPeriodoProps {
  dataInicial?: string;
  onDataInicialChange: (valor: string) => void;
  dataFinal?: string;
  onDataFinalChange: (valor: string) => void;
  onLimpar?: () => void;
  variante?: "toolbar" | "kpi";
}

export function GanttFiltroPeriodo({
  dataInicial = "",
  onDataInicialChange,
  dataFinal = "",
  onDataFinalChange,
  onLimpar,
  variante = "toolbar",
}: GanttFiltroPeriodoProps) {
  return (
    <DateRangePickerBR
      dataInicial={dataInicial}
      dataFinal={dataFinal}
      onChange={(inicio, fim) => {
        if (inicio !== dataInicial) onDataInicialChange(inicio);
        if (fim !== dataFinal) onDataFinalChange(fim);
      }}
      onLimpar={onLimpar}
      variante={variante}
      ariaLabel="Filtro de período"
      labelLimpar="Limpar filtro de período"
    />
  );
}
