import type { ReactNode } from "react";
import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { formatarDataBR } from "@/shared/lib/datas/br";
import { rotuloStatusObra, varianteStatusObra } from "@/shared/lib/statusObra";
import { formatarMoeda } from "@/shared/lib/moeda";
import type { CardFinanceiro } from "@/shared/types/relatorios";
import { TAGS_FINANCEIRO } from "../lib/quadroFinanceiro";

export function ConteudoCardFinanceiro({ card, arrastador, acoes }: {
  card: CardFinanceiro;
  arrastador?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <article aria-label={`Obra #${card.obraId} — ${card.clienteNome}`} className="bg-card border border-border-subtle rounded-xl p-3.5 space-y-3 shadow-sm min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground tabular-nums">#{card.obraId}</p>
          <h3 className="text-sm font-semibold text-foreground break-words mt-0.5">{card.clienteNome}</h3>
        </div>
        {arrastador}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge variante={varianteStatusObra(card.status)} comBorda>{rotuloStatusObra(card.status)}</Badge>
        {card.subStatusPosObra && <Badge comBorda>{card.subStatusPosObra === "AssistenciaConcluida" ? "Assistência concluída" : rotuloStatusObra(card.subStatusPosObra)}</Badge>}
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold tabular-nums">{card.valorObra === null ? "Valor não definido" : formatarMoeda(card.valorObra)}</p>
        {card.dataConfirmacaoPagamento && <p className="text-xs text-muted-foreground">Pagamento confirmado em {formatarDataBR(card.dataConfirmacaoPagamento)}</p>}
        <p className={`text-xs font-medium ${card.liberadaParaObra ? "text-success" : "text-muted-foreground"}`}>
          {card.liberadaParaObra ? "Liberada para obra" : "Não liberada"}
        </p>
      </div>
      <div aria-label="Tags de status" className="flex flex-wrap gap-1.5">
        {card.tags.length === 0 ? <span className="text-xs text-muted-foreground">Sem tags</span> : TAGS_FINANCEIRO.filter(tag => card.tags.includes(tag.id)).map(tag => (
          <Badge key={tag.id} variante={tag.variante} comBorda className="whitespace-normal break-words shrink max-w-full">{tag.rotulo}</Badge>
        ))}
      </div>
      {acoes && <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border-subtle">{acoes}</div>}
    </article>
  );
}

interface Props {
  card: CardFinanceiro;
  podeEditar: boolean;
  bloqueado?: boolean;
  onEditar: (card: CardFinanceiro) => void;
  onAbrirDre: (obraId: number) => void;
}

export function CardObraFinanceiro({ card, podeEditar, bloqueado = false, onEditar, onAbrirDre }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: card.obraId, disabled: !podeEditar || bloqueado,
  });
  return (
    <div ref={setNodeRef} className={isDragging ? "opacity-40" : undefined}>
      <ConteudoCardFinanceiro card={card}
        arrastador={podeEditar && <Button ref={setActivatorNodeRef} variant="ghost" size="icon" disabled={bloqueado}
          {...attributes} {...listeners} aria-label={`Mover obra #${card.obraId} entre colunas`} className="touch-none cursor-grab active:cursor-grabbing shrink-0">
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </Button>}
        acoes={<>
          {podeEditar && <Button variant="outline" size="sm" disabled={bloqueado} onClick={() => onEditar(card)}>Editar fluxo / tags</Button>}
          <Button variant="ghost" size="sm" onClick={() => onAbrirDre(card.obraId)}>Custos / DRE</Button>
        </>}
      />
    </div>
  );
}
