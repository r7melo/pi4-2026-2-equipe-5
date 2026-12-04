import { useState, useCallback, type SetStateAction } from "react";
import { useGanttStore } from "@/features/cronograma/stores/useGanttStore";
import type { GanttFiltrosAvancados } from "@/features/cronograma/types/gantt";
import type {
  UseGanttFiltrosParams,
  UseGanttFiltrosRetorno,
} from "@/features/cronograma/types/visaoCronograma";

/** Estado dos filtros, visão favorita e guarda de interação da tela interna. */
export function useGanttFiltros({
  podeUsarInterface,
}: UseGanttFiltrosParams = {}): UseGanttFiltrosRetorno {
  const filtrosSalvos = useGanttStore((s) => s.filtrosSalvos);

  const [prevFiltrosSalvos, setPrevFiltrosSalvos] = useState(filtrosSalvos);
  const [filtros, setFiltros] = useState<GanttFiltrosAvancados>(() => filtrosSalvos || {});

  if (filtrosSalvos !== prevFiltrosSalvos) {
    setPrevFiltrosSalvos(filtrosSalvos);
    if (filtrosSalvos) {
      setFiltros(filtrosSalvos);
    }
  }

  const atualizarFiltros = useCallback(
    (atualizacao: SetStateAction<GanttFiltrosAvancados>) => {
      if (podeUsarInterface && !podeUsarInterface()) return;
      setFiltros(atualizacao);
    },
    [podeUsarInterface]
  );

  return {
    filtros,
    setFiltros: atualizarFiltros,
    atualizarFiltros,
  };
}
