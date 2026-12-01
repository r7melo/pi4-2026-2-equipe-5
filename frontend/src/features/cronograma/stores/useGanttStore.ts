import { MOCK_ATIVO } from "@/shared/lib/modoApi";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { GanttUIState } from "../types/gantt";

export const useGanttStore = create<GanttUIState>()(
  persist(
    (set) => ({
      nivelZoom: "day",
      setNivelZoom: (nivel) => set({ nivelZoom: nivel }),
      filtrosSalvos: null,
      salvarFiltros: (filtros) => set({ filtrosSalvos: filtros }),
      limparFiltrosSalvos: () => set({ filtrosSalvos: null }),
    }),
    {
      name: MOCK_ATIVO ? "mock_gantt_ui_v1" : "gantt-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        nivelZoom: state.nivelZoom,
        filtrosSalvos: state.filtrosSalvos,
      }),
    }
  )
);
