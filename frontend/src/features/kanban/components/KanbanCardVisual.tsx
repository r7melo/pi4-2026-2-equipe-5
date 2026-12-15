import { memo } from "react";
import { Sun, Calendar } from "lucide-react";
import type { StatusLogistico } from "@/shared/types/materiais";
import { obterMetaStatusLogistico } from "@/shared/constants/statusLogistico";
import type { ObraKanbanCard } from "../types/kanban";
import { cn } from "@/shared/lib/utils";
import { getIniciaisNome, calcularDiasRestantes } from "./kanbanUtils";
import { PrazoContratualTooltip } from "./PrazoContratualTooltip";

function getCategoriaCardBadgeStyle(categoria: string | null): string {
  switch (categoria?.toLowerCase()) {
    case "residencial":
      return "bg-muted text-foreground-muted";
    case "comercial":
      return "bg-accent-light text-accent";
    default:
      return "bg-muted text-foreground-muted";
  }
}

export interface KanbanCardVisualProps {
  card: ObraKanbanCard;
  hojeCivil: string;
  statusMaterial?: StatusLogistico;
  acaoDireita?: React.ReactNode;
  tooltipPrazo?: boolean;
}

export const KanbanCardVisual = memo(function KanbanCardVisual({ card, statusMaterial, acaoDireita, hojeCivil, tooltipPrazo = true }: KanbanCardVisualProps) {
  const prazoRestante = calcularDiasRestantes(card.dataFimEstimada, card.status, hojeCivil);
  const iniciaisAutor = getIniciaisNome(card.atualizadoPor || "Carlos Administrador");
  const metaStatusMaterial = statusMaterial ? obterMetaStatusLogistico(statusMaterial) : null;
  const isObraConcluida = card.status === "Concluido";

  return (
    <>
      <div className="flex items-center justify-between gap-1.5 mb-1.5">
        <div className="flex items-center gap-1 min-w-0 flex-nowrap">
          <span
            className={cn(
              "px-1.5 py-0.5 rounded text-xs font-medium whitespace-nowrap shrink-0",
              getCategoriaCardBadgeStyle(card.categoria)
            )}
          >
            {card.categoria ?? 'Não informada'}
          </span>
          {isObraConcluida && (
            <span className="px-1.5 py-0.5 rounded text-xs font-medium whitespace-nowrap shrink-0 bg-success-light text-success">
              Concluída
            </span>
          )}
          {metaStatusMaterial && !isObraConcluida && (
            <span
              className={cn(
                "px-1.5 py-0.5 rounded text-xs font-medium whitespace-nowrap truncate",
                metaStatusMaterial.badgeClasse
              )}
            >
              {metaStatusMaterial.rotulo}
            </span>
          )}
        </div>
        {acaoDireita}
      </div>

      <h4
        className="text-[13px] font-semibold text-foreground leading-tight truncate mb-1.5"
        title={card.clienteNome}
      >
        {card.clienteNome}
      </h4>

      <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-border-subtle text-xs text-muted-foreground tabular-nums">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex items-center gap-1 whitespace-nowrap"
            title={card.quantidadePaineis == null ? 'Quantidade de painéis não informada' : `${card.quantidadePaineis} painéis`}
          >
            <Sun className="w-3 h-3 text-subtle-foreground shrink-0" aria-hidden="true" />
            {card.quantidadePaineis ?? '—'}
          </span>
          <PrazoContratualTooltip obraId={card.id} prazo={card.prazoContratualDias} disabled={!tooltipPrazo}>
            <span
              tabIndex={tooltipPrazo ? 0 : undefined}
              aria-label={`Prazo da obra ${card.id}: ${prazoRestante.texto}`}
              className={cn(
                "inline-flex items-center gap-1 whitespace-nowrap rounded focus-visible:outline-2 focus-visible:outline-ring",
                tooltipPrazo && "pointer-events-auto",
                prazoRestante.concluido
                  ? "text-muted-foreground"
                  : prazoRestante.urgente
                  ? "text-destructive font-semibold"
                  : "text-muted-foreground"
              )}
            >
              <Calendar className="w-3 h-3 text-subtle-foreground shrink-0" aria-hidden="true" />
              {prazoRestante.texto}
            </span>
          </PrazoContratualTooltip>
        </div>

        <span
          title={`Última alteração por: ${card.atualizadoPor || "Carlos Administrador"}`}
          className="font-semibold text-foreground-muted shrink-0"
        >
          {iniciaisAutor}
        </span>
      </div>
    </>
  );
});

export default KanbanCardVisual;
