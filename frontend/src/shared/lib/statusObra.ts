import type { BadgeVariante } from "@/shared/components/ui/Badge";
import { COLUNAS_KANBAN, type StatusObra } from "@/shared/constants/kanbanStatus";

const VARIANTES: Record<StatusObra, BadgeVariante> = {
  MaterialComprado: "warning", NoDeposito: "neutral", Separado: "accent",
  EmAndamento: "info", Concluido: "success", Assistencia: "destructive",
};
export function rotuloStatusObra(status: string): string {
  return COLUNAS_KANBAN.find(coluna => coluna.id === status)?.label ?? status;
}
export function varianteStatusObra(status: string): BadgeVariante {
  return Object.hasOwn(VARIANTES, status) ? VARIANTES[status as StatusObra] : "neutral";
}
