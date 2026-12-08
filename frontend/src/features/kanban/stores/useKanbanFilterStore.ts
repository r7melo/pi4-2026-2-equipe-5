import { MOCK_ATIVO } from "@/shared/lib/modoApi";
import type { ColunaKanbanId } from "@/shared/constants/kanbanStatus";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type AlocacaoFiltroKanban = "todas" | "alocada" | "sem_equipe";

export interface KanbanFilterState {
  busca: string;
  categoriaFiltro: string;
  statusFiltro: "" | ColunaKanbanId;
  materialFiltro: string;
  alocacaoFiltro: AlocacaoFiltroKanban;
  apenasAtrasadas: boolean;
  exibirArquivadas: boolean;
  dataFimDe: string;
  dataFimAte: string;
  setBusca: (busca: string) => void;
  setCategoriaFiltro: (categoria: string) => void;
  setStatusFiltro: (status: "" | ColunaKanbanId) => void;
  setMaterialFiltro: (material: string) => void;
  setAlocacaoFiltro: (alocacao: AlocacaoFiltroKanban) => void;
  setApenasAtrasadas: (apenasAtrasadas: boolean) => void;
  setExibirArquivadas: (exibir: boolean) => void;
  setDataFimDe: (data: string) => void;
  setDataFimAte: (data: string) => void;
  limparFiltros: () => void;
}

export const useKanbanFilterStore = create<KanbanFilterState>()(
  persist(
    (set) => ({
      busca: "",
      categoriaFiltro: "",
      statusFiltro: "",
      materialFiltro: "",
      alocacaoFiltro: "todas",
      apenasAtrasadas: false,
      exibirArquivadas: false,
      dataFimDe: "",
      dataFimAte: "",
      setBusca: (busca) => set({ busca }),
      setCategoriaFiltro: (categoriaFiltro) => set({ categoriaFiltro }),
      setStatusFiltro: (statusFiltro) => set({ statusFiltro }),
      setMaterialFiltro: (materialFiltro) => set({ materialFiltro }),
      setAlocacaoFiltro: (alocacaoFiltro) => set({ alocacaoFiltro }),
      setApenasAtrasadas: (apenasAtrasadas) => set({ apenasAtrasadas }),
      setExibirArquivadas: (exibirArquivadas) => set({ exibirArquivadas }),
      setDataFimDe: (dataFimDe) => set({ dataFimDe }),
      setDataFimAte: (dataFimAte) => set({ dataFimAte }),
      limparFiltros: () =>
        set({
          busca: "",
          categoriaFiltro: "",
          statusFiltro: "",
          materialFiltro: "",
          alocacaoFiltro: "todas",
          apenasAtrasadas: false,
          exibirArquivadas: false,
          dataFimDe: "",
          dataFimAte: "",
        }),
    }),
    {
      name: MOCK_ATIVO ? "mock_kanban_filter_v1" : "kanban-filter-storage",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        busca: state.busca,
        categoriaFiltro: state.categoriaFiltro,
        statusFiltro: state.statusFiltro,
        materialFiltro: state.materialFiltro,
        alocacaoFiltro: state.alocacaoFiltro,
        apenasAtrasadas: state.apenasAtrasadas,
        exibirArquivadas: state.exibirArquivadas,
        dataFimDe: state.dataFimDe,
        dataFimAte: state.dataFimAte,
      }),
    }
  )
);
