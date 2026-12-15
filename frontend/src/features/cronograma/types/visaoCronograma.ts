import type { SetStateAction } from "react";
import type { SubStatusPosObra } from '@/shared/constants/kanbanStatus';
import type { GanttFiltrosAvancados, CategoriaObraGantt } from "@/features/cronograma/types/gantt";

export type { CategoriaObraGantt };

/**
 * Resumo estrutural mínimo de obra para o contexto do cronograma Gantt.
 * Recebe somente os campos efetivamente consumidos pela visualização e filtros,
 * evitando acoplamento físico com os DTOs completos de obras.
 */
export interface ObraGanttResumo {
  id: number | string;
  clienteNome?: string;
  categoria?: string | null;
  status?: string;
  subStatusPosObra?: SubStatusPosObra | null;
  atualizadoPor?: string;
  quantidadePaineis?: number | null;
  dataFimEstimada?: string | null;
}

/**
 * Parecer estrutural mínimo de homologação da obra.
 */
export interface HomologacaoGanttResumo {
  parecerAcesso?: string | null;
  artTrt?: string;
  prazoVistoria?: string;
}

/**
 * Mapa indexado de homologações por id da obra.
 */
export type MapaHomologacoesGantt = Record<number, HomologacaoGanttResumo | undefined>;

/**
 * Parâmetros de entrada do hook useGanttFiltros.
 */
export interface UseGanttFiltrosParams {
  podeUsarInterface?: () => boolean;
}

/**
 * Interface de retorno do hook useGanttFiltros.
 */
export interface UseGanttFiltrosRetorno {
  filtros: GanttFiltrosAvancados;
  setFiltros: (atualizacao: SetStateAction<GanttFiltrosAvancados>) => void;
  atualizarFiltros: (atualizacao: SetStateAction<GanttFiltrosAvancados>) => void;
}

export type OverlayCronograma =
  | { tipo: "nenhum" }
  | { tipo: "filtros" }
  | { tipo: "programar" }
  | { tipo: "compartilhar" }
  | { tipo: "conflitos" }
  | { tipo: "programacao"; id: number };

export interface EquipesOverlaysRetorno {
  ativo: OverlayCronograma;
  abrir: (destino: Exclude<OverlayCronograma, { tipo: "nenhum" }>) => void;
  fechar: () => void;
}
