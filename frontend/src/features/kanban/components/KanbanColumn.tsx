import { memo, useMemo, useLayoutEffect, useCallback, type RefObject } from "react";
import { useDroppable } from "@dnd-kit/core";
import type { ObraKanbanCard } from "../types/kanban";
import type { Material } from "@/shared/types/materiais";
import type { ColunaKanbanId } from "@/shared/constants/kanbanStatus";
import KanbanCard, { type ContextoCardKanban } from "./KanbanCard";
import { useVirtualizacaoColuna, type ViewportKanban } from "../hooks/useVirtualizacaoColuna";
import { cn } from "@/shared/lib/utils";

interface KanbanColumnProps extends ContextoCardKanban {
  viewport: ViewportKanban;
  scrollRef: RefObject<HTMLElement | null>;
  fixados: number[];
  focoId: number | null;
  focoUltimo: boolean;
  materiaisIncompletos?: boolean;
  onVisiveis: (coluna: ColunaKanbanId, ids: number[]) => void;
  onAjustarScroll: (coluna: ColunaKanbanId, delta: number) => void;
  onNavegar: (id: number, direcao: number) => boolean;
  id: ColunaKanbanId;
  title: string;
  badge?: string | null;
  cards: ObraKanbanCard[];
  onSelectCard?: (card: ObraKanbanCard) => void;
  headerAction?: React.ReactNode;
  isDestinoValido?: boolean;
  isDestinoInvalido?: boolean;
  mapaMateriais?: Map<number, Material[]>;
  resumoMateriais?: ReadonlyMap<number, import("../types/kanban").ResumoMaterialKanban>;
  alocacoesAtivasSet?: Set<number>;
  onExcluirCard?: (obraId: number) => Promise<void>;
  isVisivelMobile?: boolean;
  somenteLeitura?: boolean;
}

export default memo(function KanbanColumn({
  id,
  title,
  badge,
  cards,
  onSelectCard,
  headerAction,
  isDestinoValido,
  isDestinoInvalido,
  mapaMateriais, resumoMateriais,
  isVisivelMobile = true,
  somenteLeitura = false,
  viewport, scrollRef, fixados, focoId, focoUltimo, materiaisIncompletos, onVisiveis, onNavegar, onAjustarScroll, perfil, hojeCivil, epochRender, podeInteragir, menuHandle, onMenuCard,
}: KanbanColumnProps) {
  const visivel = viewport.width >= 768 || isVisivelMobile;
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !visivel });
  const ids = useMemo(() => cards.map(c => c.id), [cards]);
  const ajustarScroll = useCallback((delta: number) => onAjustarScroll(id, delta), [id, onAjustarScroll]);
  const { listaRef, offsets, indices, totalHeight } = useVirtualizacaoColuna(ids, viewport, visivel, `${perfil}/${somenteLeitura}`, fixados, focoId, focoUltimo, ajustarScroll, scrollRef);
  const chaveVisiveis = indices.map(i => ids[i]).join(',');
  useLayoutEffect(() => { onVisiveis(id, chaveVisiveis ? chaveVisiveis.split(',').map(Number) : []); }, [id, chaveVisiveis, onVisiveis]);

  return (
    <div
      ref={setNodeRef}
      data-column-id={id}
      className={cn(
        "flex flex-col bg-surface-subtle rounded-xl p-2 transition-colors border border-border-subtle w-full min-w-[254px]",
        !isVisivelMobile && "hidden md:flex",
        isDestinoValido && "border-success/80 bg-success-light/40 ring-1 ring-success-border",
        isDestinoInvalido && "opacity-45 grayscale-[20%]",
        isOver && isDestinoValido && "bg-success-light border-success ring-2 ring-success/50",
        isOver && isDestinoInvalido && "bg-destructive-light border-destructive ring-2 ring-destructive/40"
      )}
    >
      <div className="flex items-center justify-between gap-1.5 px-1 pb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span aria-hidden="true" className={cn(
            "w-2 h-2 rounded-full shrink-0",
            id === "Assistencia"
              ? "bg-warning"
              : id === "AssistenciaConcluida"
              ? "bg-success"
              : "bg-info"
          )} />
          <h3 className="font-semibold text-foreground-secondary text-xs tracking-tight truncate" title={title}>
            {title}
          </h3>
          {badge && (
            <span className={cn(
              "text-[9px] font-bold px-1.5 py-0.5 rounded-md border shrink-0",
              id === "AssistenciaConcluida"
                ? "bg-success-light text-success border-success-border"
                : "bg-warning-light text-warning border-warning-border"
            )}>
              {badge}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {headerAction}
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-surface text-muted-foreground border border-border-subtle tabular-nums shrink-0">
            {cards.length}
          </span>
        </div>
      </div>

      <div ref={listaRef} role="list" aria-label={title} className="relative min-h-[140px]" style={{ height: Math.max(140, totalHeight), overflowAnchor: "none" }}
        onKeyDownCapture={e => {
          if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
          const target = e.target as HTMLElement;
          const card = target.closest<HTMLElement>('[data-card-id]');
          if (!card) return;
          const controles = [...card.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')];
          const limite = e.shiftKey ? controles[0] : controles.at(-1);
          if (target === limite && onNavegar(Number(card.dataset.cardId), e.shiftKey ? -1 : 1)) e.preventDefault();
        }}>
        {indices.map((indice) => {
          const card = cards[indice];
          return <div key={card.id} role="listitem" aria-posinset={indice + 1} aria-setsize={cards.length} className="absolute inset-x-0 top-0" style={{ transform: `translateY(${offsets[indice]}px)` }}>
          <KanbanCard
            key={card.id}
            card={card}
            somenteLeitura={somenteLeitura}
            onSelect={onSelectCard}
            perfil={perfil} hojeCivil={hojeCivil} epochRender={epochRender} podeInteragir={podeInteragir} menuHandle={menuHandle} onMenuCard={onMenuCard}
            materiaisObra={mapaMateriais?.get(Number(card.id))}
            statusMaterial={resumoMateriais?.get(card.id)?.estado === "pronto" ? resumoMateriais.get(card.id)?.status : undefined}
          />
          </div>;
        })}

        {cards.length === 0 && (
          <div className="h-28 border border-dashed border-border-strong/80 rounded-lg flex items-center justify-center p-3 text-center">
            <p className="text-[11px] text-muted-foreground">{materiaisIncompletos ? "Materiais ainda não confirmados" : "Nenhuma obra nesta etapa"}</p>
          </div>
        )}
      </div>
    </div>
  );
});
