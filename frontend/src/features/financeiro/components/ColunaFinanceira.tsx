import { useId } from "react";
import { useDroppable } from "@dnd-kit/core";
import { Badge } from "@/shared/components/ui/Badge";
import { cn } from "@/shared/lib/utils";
import type { CardFinanceiro } from "@/shared/types/relatorios";
import { COLUNAS_FINANCEIRO } from "../lib/quadroFinanceiro";
import { CardObraFinanceiro } from "./CardObraFinanceiro";

interface Props {
  coluna: typeof COLUNAS_FINANCEIRO[number];
  cards: CardFinanceiro[];
  podeEditar: boolean;
  bloqueado: boolean;
  onEditar: (card: CardFinanceiro) => void;
  onAbrirDre: (obraId: number) => void;
}

export function ColunaFinanceira({ coluna, cards, podeEditar, bloqueado, onEditar, onAbrirDre }: Props) {
  const tituloId = useId();
  const { setNodeRef, isOver } = useDroppable({ id: coluna.id, disabled: !podeEditar || bloqueado });
  return (
    <section ref={setNodeRef} aria-labelledby={tituloId} className={cn(
      "min-w-0 rounded-xl border border-border-subtle border-t-4 bg-surface-subtle p-3 transition-colors",
      coluna.corDestaque, isOver && "ring-2 ring-primary bg-primary/5",
    )}>
      <div className="flex items-start justify-between gap-2 mb-4 min-h-10">
        <h2 id={tituloId} className="text-sm font-semibold leading-snug">{coluna.titulo}</h2>
        <Badge title={`${cards.length} obras`}>{cards.length}</Badge>
      </div>
      <div className="space-y-3">
        {cards.map(card => <CardObraFinanceiro key={card.obraId} card={card} podeEditar={podeEditar} bloqueado={bloqueado} onEditar={onEditar} onAbrirDre={onAbrirDre} />)}
        {cards.length === 0 && <p className="rounded-lg border border-dashed border-border-strong p-6 text-center text-xs text-muted-foreground">Nenhuma obra nesta coluna</p>}
      </div>
    </section>
  );
}
