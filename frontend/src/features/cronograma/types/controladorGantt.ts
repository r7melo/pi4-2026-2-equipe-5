import type { GanttTask, NivelZoom } from "./gantt";
import type { JanelaDatasGantt } from "../lib/janelaProgramacoes";
import type { EstadoVisualGantt } from "../lib/estadoVisualGantt";

export interface PropriedadesGantt {
  tarefas: GanttTask[];
  canDrag: boolean;
  janelaDatas?: JanelaDatasGantt;
  epochInteracao?: number;
  nivelZoom: NivelZoom;
  hojeCivil?: string;
  focarData?: Date | null;
  focarTarefa?: { readonly id: number; readonly token: number } | null;
  mostrarGrade?: boolean;
  onReorder?: (id: number, novaData: string) => void;
  onSelectTask?: (id: number) => void;
  modo?: "operacao" | "publico" | "apresentacao";
  obterEstadoVisual?: () => EstadoVisualGantt;
  salvarEstadoVisual?: (estado: EstadoVisualGantt) => void;
}
