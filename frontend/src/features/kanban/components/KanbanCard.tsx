import { useLayoutEffect, useMemo, useRef, memo } from "react";
import { Menu } from "@base-ui/react/menu";
import { useDraggable } from "@dnd-kit/core";
import { MoreVertical, Lock } from "lucide-react";
import type { ObraKanbanCard } from "../types/kanban";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import { COLUNAS_QUADRO_KANBAN, resolverColunaKanban } from "@/shared/constants/kanbanStatus";
import { cn } from "@/shared/lib/utils";
import { calcularStatusGargalo } from "./kanbanUtils";
import { KanbanCardVisual } from "./KanbanCardVisual";

export interface ContextoCardKanban {
  perfil?: string;
  hojeCivil: string;
  epochRender: number;
  podeInteragir: (epoch?: number) => boolean;
  menuHandle: ReturnType<typeof Menu.createHandle<ObraKanbanCard>>;
  onMenuCard: (card: ObraKanbanCard) => void;
}
interface KanbanCardProps extends ContextoCardKanban {
  card: ObraKanbanCard;
  onSelect?: (card: ObraKanbanCard) => void;
  materiaisObra?: Material[];
  statusMaterial?: StatusLogistico;
  somenteLeitura?: boolean;
}
export default memo(function KanbanCard(props: KanbanCardProps) {
  const { card, perfil, somenteLeitura = false } = props;
  const canDrag = !somenteLeitura && (perfil === 'Administrador' || perfil === 'Engenharia');
  const colunaAtual = resolverColunaKanban(card);
  const data = useMemo(() => ({ type: 'item', card, containerId: colunaAtual }), [card, colunaAtual]);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: String(card.id), disabled: !canDrag, data });
  return <KanbanCardConteudo {...props} attributes={attributes} listeners={listeners} setNodeRef={setNodeRef} isDragging={isDragging} />;
});

type ConteudoCardProps = KanbanCardProps & Pick<ReturnType<typeof useDraggable>, 'attributes' | 'listeners' | 'setNodeRef' | 'isDragging'>;

// O contexto do arraste muda ao mover o ponteiro; o conteúdo dos outros cards permanece igual.
const KanbanCardConteudo = memo(function KanbanCardConteudo({ card, onSelect, materiaisObra, statusMaterial, somenteLeitura = false, perfil, hojeCivil, epochRender, podeInteragir, menuHandle, onMenuCard, attributes, listeners, setNodeRef, isDragging }: ConteudoCardProps) {
  const montadoRef = useRef(false);
  const perfilRef = useRef(perfil);
  useLayoutEffect(() => { perfilRef.current = perfil; }, [perfil]);
  useLayoutEffect(() => { montadoRef.current = true; return () => { montadoRef.current = false; }; }, []);
  const podeAbrir = () => montadoRef.current && !somenteLeitura && podeInteragir(epochRender);
  const canDrag = !somenteLeitura && (perfil === 'Administrador' || perfil === 'Engenharia');
  const colunaAtual = resolverColunaKanban(card);
  const rotulo = COLUNAS_QUADRO_KANBAN.find(c => c.id === colunaAtual)?.label ?? colunaAtual;
  const ativavel = !somenteLeitura && podeInteragir(epochRender);
  const abrir = (e: React.MouseEvent) => { e.stopPropagation(); if (podeAbrir()) onSelect?.(card); };
  return <div ref={setNodeRef} style={{ opacity: isDragging ? .25 : 1 }} data-status={colunaAtual} data-card-id={card.id}
    {...(canDrag ? attributes : {})} {...(canDrag ? listeners : {})} tabIndex={ativavel ? -1 : undefined}
    role={ativavel ? 'group' : undefined} onClick={abrir}
    onKeyDown={e => {
      if (canDrag && (e.target === e.currentTarget || e.target === e.currentTarget.querySelector('button'))) listeners?.onKeyDown?.(e);
      if (!e.defaultPrevented && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (podeAbrir()) onSelect?.(card); }
    }}
    className={cn('bg-surface border border-border-subtle rounded-lg p-2.5 transition-colors duration-75 select-none group relative',
      ativavel ? 'cursor-pointer hover:border-border-strong' : 'cursor-default', canDrag && 'active:cursor-grabbing', isDragging && 'shadow-xl border-info ring-2 ring-info/20')}>
    {ativavel && <button type="button" aria-label={`Obra ${card.id}: ${card.clienteNome} - Etapa ${rotulo}`} onClick={abrir} className="absolute inset-0 z-0 rounded-lg cursor-pointer" />}
    <div className="relative pointer-events-none">
      <KanbanCardVisual card={card} hojeCivil={hojeCivil} tooltipPrazo={!somenteLeitura && !isDragging} statusMaterial={statusMaterial ?? calcularStatusGargalo(materiaisObra)} acaoDireita={
        <div className="relative z-10 pointer-events-auto flex items-center gap-0.5 shrink-0">
          {perfil === 'Financeiro' && <span className="p-0.5 text-subtle-foreground inline-flex" title="Somente leitura para o seu perfil"><Lock className="w-3.5 h-3.5" aria-hidden="true" /><span className="sr-only">Somente leitura para o seu perfil</span></span>}
          {canDrag && <Menu.Trigger handle={menuHandle} payload={card} id={`mover-obra-${card.id}`} aria-label="Mover para..." title="Mover para..."
            onPointerDown={e => e.stopPropagation()} onClick={e => {
              e.stopPropagation();
              if (!podeAbrir() || (perfilRef.current !== 'Administrador' && perfilRef.current !== 'Engenharia')) { e.preventDefault(); return; }
              onMenuCard(card);
            }} className="controle-compacto w-6 h-6 rounded text-muted-foreground hover:text-info hover:bg-info-light flex items-center justify-center transition-colors cursor-pointer">
            <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
          </Menu.Trigger>}
        </div>
      } />
    </div>
  </div>;
});
