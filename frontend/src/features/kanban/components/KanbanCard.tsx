import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/shared/components/shadcn/dropdown-menu";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { useState, useMemo, useLayoutEffect, useRef, memo } from "react";
import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import { useDraggable } from "@dnd-kit/core";
import { MoreVertical, ArrowRight, Lock } from "lucide-react";
import type { ObraKanbanCard } from "../types/kanban";
import type { Material } from "@/shared/types/materiais";
import {
  COLUNAS_QUADRO_KANBAN,
  obterDestinosLivres,
  resolverColunaKanban,
  type ColunaKanbanId,
} from "@/shared/constants/kanbanStatus";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { cn } from "@/shared/lib/utils";
import { calcularStatusGargalo } from "./kanbanUtils";
import { KanbanCardVisual } from "./KanbanCardVisual";

interface KanbanCardProps {
  card: ObraKanbanCard;
  onSelect?: (card: ObraKanbanCard) => void;
  onMover?: (card: ObraKanbanCard, colunaDestino: ColunaKanbanId) => void;
  materiaisObra?: Material[];
  somenteLeitura?: boolean;
}

export default memo(function KanbanCard({
  card,
  onSelect,
  onMover,
  materiaisObra,
  somenteLeitura = false,
}: KanbanCardProps) {
  const [menuMoverAberto, setMenuMoverAberto] = useState(false);

  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const { lerEpoch, podeInteragir } = useModoDisplay();
  const epochRender = lerEpoch();
  const montadoRef = useRef(true);
  const perfilRef = useRef(perfil);
  const [epochLocal, setEpochLocal] = useState(epochRender);
  if (epochLocal !== epochRender) {
    setEpochLocal(epochRender);
    setMenuMoverAberto(false);
  }
  useLayoutEffect(() => { perfilRef.current = perfil; }, [perfil]);
  useLayoutEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);
  const podeAbrirAgora = () => montadoRef.current && !somenteLeitura && podeInteragir(epochRender);
  const podeEditarAgora = () => podeAbrirAgora() &&
    (perfilRef.current === "Administrador" || perfilRef.current === "Engenharia");
  const isFinanceiro = perfil === "Financeiro";
  const canDrag = !somenteLeitura && !isFinanceiro && (perfil === "Administrador" || perfil === "Engenharia");

  const colunaAtual = resolverColunaKanban(card);
  const rotuloColunaAtual = COLUNAS_QUADRO_KANBAN.find((c) => c.id === colunaAtual)?.label ?? colunaAtual;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: String(card.id),
    disabled: !canDrag,
    data: {
      type: "item",
      card,
      containerId: colunaAtual,
    },
  });

  const style = {
    opacity: !somenteLeitura && isDragging ? 0.25 : 1,
  };

  const handleCardClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!podeAbrirAgora()) return;
    onSelect?.(card);
  };

  const statusMaterial = useMemo(() => {
    return calcularStatusGargalo(materiaisObra);
  }, [materiaisObra]);

  const proximosStatusValidos = useMemo(() => {
    return obterDestinosLivres(colunaAtual);
  }, [colunaAtual]);

  const cardAtivavel = !somenteLeitura && podeInteragir(epochRender);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onKeyDownCapture={e => { if (e.key === "Escape" && menuMoverAberto) { e.preventDefault(); e.stopPropagation(); setMenuMoverAberto(false); e.currentTarget.querySelector<HTMLButtonElement>('[aria-expanded]')?.focus(); } }}
      data-status={colunaAtual}
      data-card-id={card.id}
      {...(canDrag ? attributes : {})}
      {...(canDrag ? listeners : {})}
      tabIndex={cardAtivavel ? -1 : undefined}
      role={cardAtivavel ? "group" : undefined}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          if (podeAbrirAgora()) onSelect?.(card);
        }
      }}
      onClick={handleCardClick}
      className={cn(
        "bg-surface border border-border-subtle rounded-lg p-2.5 transition-colors duration-75 select-none group relative",
        canDrag
          ? "cursor-pointer hover:border-border-strong active:cursor-grabbing"
          : cardAtivavel
          ? "cursor-pointer hover:border-border-strong"
          : "cursor-default",
        !somenteLeitura && isDragging && "shadow-xl border-info ring-2 ring-info/20"
      )}
    >
      {cardAtivavel && <button type="button" aria-label={`Obra ${card.id}: ${card.clienteNome} - Etapa ${rotuloColunaAtual}`}
        onClick={handleCardClick} className="absolute inset-0 z-0 rounded-lg cursor-pointer" />}
      <div className="relative pointer-events-none">
      <KanbanCardVisual
        card={card}
        statusMaterial={statusMaterial}
        acaoDireita={
          <div className="relative z-10 pointer-events-auto flex items-center gap-0.5 shrink-0">
            {isFinanceiro && (
              <TooltipTexto texto="Somente leitura para o seu perfil">
                <span className="p-0.5 text-subtle-foreground inline-flex">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </TooltipTexto>
            )}

            {canDrag && proximosStatusValidos.length > 0 && (
              <DropdownMenu
                open={menuMoverAberto}
                onOpenChange={(proximo) => {
                  if (proximo && !podeEditarAgora()) return;
                  setMenuMoverAberto(proximo);
                }}
              >
                <TooltipTexto texto="Mover para...">
                  <DropdownMenuTrigger
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Mover para..."
                    className="controle-compacto w-6 h-6 rounded text-muted-foreground hover:text-info hover:bg-info-light flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                  </DropdownMenuTrigger>
                </TooltipTexto>

                <DropdownMenuContent
                  align="end"
                  className="min-w-44 w-max"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="border-b border-border-subtle mb-1">
                      Mover para
                    </DropdownMenuLabel>
                    {proximosStatusValidos.map((st) => {
                      const labelDest = COLUNAS_QUADRO_KANBAN.find((c) => c.id === st)?.label || st;
                      return (
                        <DropdownMenuItem
                          key={st}
                          onClick={() => {
                            if (!podeEditarAgora()) return;
                            setMenuMoverAberto(false);
                            onMover?.(card, st);
                          }}
                          className="data-highlighted:bg-info-light data-highlighted:text-info"
                        >
                          <span>{labelDest}</span>
                          <ArrowRight className="w-3 h-3 text-subtle-foreground" aria-hidden="true" />
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
      />
      </div>
    </div>
  );
});
