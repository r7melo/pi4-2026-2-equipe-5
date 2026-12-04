import { useHojeOperacional } from "@/shared/hooks/useHojeOperacional";
import { useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { toast } from "sonner";
import type { Material } from "@/shared/types/materiais";
import type { ObraKanbanCard } from "../types/kanban";
import type { DrawerKanbanSlotProps } from "../types/gavetaKanban";
import {
  COLUNAS_KANBAN,
  TRANSICOES_VALIDAS,
  type StatusObra,
} from "@/shared/constants/kanbanStatus";
import KanbanColumn from "./KanbanColumn";
import KanbanCardOverlay from "./KanbanCardOverlay";
import ModalConfirmarConclusao from "./ModalConfirmarConclusao";
import { useMoverCard } from "@/features/kanban/hooks/useMoverCard";
import {
  agruparObrasPorStatus,
  filtrarOrdenarObrasKanban,
  isObraConcluidaArquivada,
  selecionarVisaoIntegral,
} from "./kanbanUtils";
import { useConclusoesKanban } from "../hooks/useConclusoesKanban";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { cn } from "@/shared/lib/utils";
import { useKanbanFilterStore } from "@/features/kanban/stores/useKanbanFilterStore";

interface KanbanBoardProps {
  obras: ObraKanbanCard[];
  somenteLeitura?: boolean;
  alocacoesAtivasSet?: Set<number>;
  onExcluirObra?: (obraId: number) => Promise<void>;
  renderDrawer?: (props: DrawerKanbanSlotProps) => ReactNode;
  renderizarAcoesObra?: (obraId: number) => ReactNode;
  mapaMateriais?: Map<number, Material[]>;
  erroMateriais?: boolean;
  onRecarregarMateriais?: () => void;
}

const MAPA_MATERIAIS_VAZIO = new Map<number, Material[]>();

const STATUS_TODOS: StatusObra[] = [...COLUNAS_KANBAN.map((c) => c.id)];

export default function KanbanBoard({
  obras,
  somenteLeitura = false,
  alocacoesAtivasSet,
  onExcluirObra,
  renderDrawer,
  renderizarAcoesObra,
  mapaMateriais = MAPA_MATERIAIS_VAZIO,
  erroMateriais = false,
  onRecarregarMateriais,
}: KanbanBoardProps) {
  const hojeCivil = useHojeOperacional();
  const { conclusoes, falhas: falhasConclusoes, tentarNovamente } = useConclusoesKanban(obras);
  const busca = useKanbanFilterStore((s) => s.busca);
  const categoriaFiltro = useKanbanFilterStore((s) => s.categoriaFiltro);
  const statusFiltro = useKanbanFilterStore((s) => s.statusFiltro);
  const materialFiltro = useKanbanFilterStore((s) => s.materialFiltro);
  const alocacaoFiltro = useKanbanFilterStore((s) => s.alocacaoFiltro);
  const apenasAtrasadas = useKanbanFilterStore((s) => s.apenasAtrasadas);
  const dataFimDe = useKanbanFilterStore((s) => s.dataFimDe);
  const dataFimAte = useKanbanFilterStore((s) => s.dataFimAte);
  const exibirArquivadas = useKanbanFilterStore((s) => s.exibirArquivadas);
  const setExibirArquivadas = useKanbanFilterStore((s) => s.setExibirArquivadas);

  const [activeCard, setActiveCard] = useState<ObraKanbanCard | null>(null);
  const [initialContainer, setInitialContainer] = useState<StatusObra | null>(null);
  const [drawerCard, setDrawerCard] = useState<ObraKanbanCard | null>(null);
  const [obraParaConcluir, setObraParaConcluir] = useState<ObraKanbanCard | null>(null);
  const [colunaMobileAtiva, setColunaMobileAtiva] = useState<StatusObra>("MaterialComprado");

  const { lerEpoch, podeInteragir } = useModoDisplay();
  const epochRender = lerEpoch();
  const montadoRef = useRef(true);
  const quadroRef = useRef<HTMLDivElement>(null);
  const dragEpochRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; dragEpochRef.current = null; };
  }, []);
  const handleSelectCard = useCallback((card: ObraKanbanCard) => {
    if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
    setDrawerCard(card);
  }, [somenteLeitura, podeInteragir, epochRender]);

  const moverCardMutation = useMoverCard();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Destinos válidos calculados dinamicamente durante o arraste (UX-07)
  const destinosValidos = useMemo(() => {
    if (!activeCard) return [];
    return TRANSICOES_VALIDAS[activeCard.status] || [];
  }, [activeCard]);

  const totalArquivadasConcluidas = useMemo(() => {
    return obras.filter((o) => {
      if (o.status !== "Concluido") return false;
      return isObraConcluidaArquivada(conclusoes.get(o.id), hojeCivil);
    }).length;
  }, [obras, hojeCivil, conclusoes]);

  const obrasFiltradas = useMemo(
    () =>
      filtrarOrdenarObrasKanban(obras, {
        busca,
        categoriaFiltro,
        statusFiltro,
        materialFiltro,
        alocacaoFiltro,
        alocacoesAtivasSet,
        apenasAtrasadas,
        dataFimDe,
        dataFimAte,
        mapaMateriais,
        exibirArquivadas,
        somenteLeitura,
      }, hojeCivil, conclusoes),
    [
      obras,
      busca,
      categoriaFiltro,
      statusFiltro,
      materialFiltro,
      alocacaoFiltro,
      alocacoesAtivasSet,
      apenasAtrasadas,
      dataFimDe,
      dataFimAte,
      mapaMateriais,
      exibirArquivadas,
      somenteLeitura,
      hojeCivil,
      conclusoes,
    ]
  );

  const [itensColunas, setItensColunas] = useState<Record<StatusObra, ObraKanbanCard[]>>(() =>
    agruparObrasPorStatus(obrasFiltradas)
  );

  const obrasAtuaisRef = useRef(obras);
  const selecaoAtualRef = useRef(obrasFiltradas);
  useLayoutEffect(() => {
    obrasAtuaisRef.current = obras;
    selecaoAtualRef.current = obrasFiltradas;
  }, [obras, obrasFiltradas]);

  // Função centralizada para restaurar itensColunas para o snapshot oficial
  const restaurarEstadoOficial = useCallback(() => {
    if (!montadoRef.current) return;
    const selecao = podeInteragir()
      ? selecaoAtualRef.current
      : selecionarVisaoIntegral(obrasAtuaisRef.current, hojeCivil, conclusoes);
    setItensColunas(agruparObrasPorStatus(selecao));
  }, [podeInteragir, hojeCivil, conclusoes]);

  // Flag anti-flicker: impede que activeCard === null reverta itensColunas antes do cache otimista resolver
  const isDroppingRef = useRef(false);
  const ultimoEpochRef = useRef(epochRender);
  const [epochAplicado, setEpochAplicado] = useState(epochRender);
  if (epochAplicado !== epochRender) {
    setEpochAplicado(epochRender);
    setActiveCard(null);
    setInitialContainer(null);
    setDrawerCard(null);
    setObraParaConcluir(null);
    setItensColunas(agruparObrasPorStatus(obrasFiltradas));
  }
  useLayoutEffect(() => {
    if (ultimoEpochRef.current === epochRender) return;
    ultimoEpochRef.current = epochRender;
    dragEpochRef.current = null;
    isDroppingRef.current = false;
  }, [epochRender]);

  useEffect(() => {
    if (activeCard || isDroppingRef.current) return;

    setItensColunas((prev) => {
      const mudou = STATUS_TODOS.some((status) => {
        const novosCards = obrasFiltradas.filter((o) => o.status === status);
        const cardsAtuais = prev[status] || [];
        if (novosCards.length !== cardsAtuais.length) return true;
        return novosCards.some((c, i) => {
          const atual = cardsAtuais[i];
          if (!atual || c.id !== atual.id) return true;
          return (
            c !== atual ||
            c.clienteNome !== atual.clienteNome ||
            c.valorTotal !== atual.valorTotal ||
            c.quantidadePaineis !== atual.quantidadePaineis ||
            c.categoria !== atual.categoria ||
            c.dataFimEstimada !== atual.dataFimEstimada ||
            c.endereco !== atual.endereco ||
            c.observacoes !== atual.observacoes
          );
        });
      });

      if (!mudou) return prev;

      return agruparObrasPorStatus(obrasFiltradas);
    });
  }, [obrasFiltradas, activeCard]);

  const findContainer = useCallback(
    (id: string | number): StatusObra | null => {
      const strId = String(id);
      if (STATUS_TODOS.includes(strId as StatusObra)) {
        return strId as StatusObra;
      }
      for (const status of STATUS_TODOS) {
        if (itensColunas[status]?.some((c) => String(c.id) === strId)) {
          return status;
        }
      }
      return null;
    },
    [itensColunas]
  );

  const handleDragStart = (event: DragStartEvent) => {
    if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
    const cardId = Number(event.active.id);
    const card = obras.find((o) => o.id === cardId);
    if (card) {
      dragEpochRef.current = epochRender;
      setActiveCard(card);
      setInitialContainer(card.status);
    }
  };

  const handleDragCancel = () => {
    if (!montadoRef.current || !podeInteragir(epochRender)) return;
    dragEpochRef.current = null;
    setActiveCard(null);
    setInitialContainer(null);
    isDroppingRef.current = false;
    restaurarEstadoOficial();
  };

  // Execução da movimentação de status na API e no estado otimista
  const executarMudancaStatus = useCallback(
    (card: ObraKanbanCard, novoStatus: StatusObra) => {
      if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
      setItensColunas((prev) => {
        const next = { ...prev };
        for (const status of Object.keys(next) as StatusObra[]) {
          next[status] = (next[status] || []).filter((c) => String(c.id) !== String(card.id));
        }
        next[novoStatus] = [...(next[novoStatus] || []), { ...card, status: novoStatus }];
        return next;
      });

      isDroppingRef.current = true;
      moverCardMutation.mutate(
        {
          cardId: card.id,
          novoStatus,
          epochInicio: epochRender,
        },
        {
          onError: () => {
            restaurarEstadoOficial();
          },
          onSettled: () => {
            if (montadoRef.current && podeInteragir(epochRender)) isDroppingRef.current = false;
          },
        }
      );
    },
    [moverCardMutation, restaurarEstadoOficial, somenteLeitura, podeInteragir, epochRender]
  );

  // Mover card acionado pela Gaveta da Obra (sem puxar o foco para o quadro atras do modal)
  const handleMoverCardNaGaveta = useCallback(
    (card: ObraKanbanCard, novoStatus: StatusObra) => {
      if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
      if (novoStatus === "Concluido") {
        setObraParaConcluir(card);
        return;
      }
      executarMudancaStatus(card, novoStatus);
    },
    [executarMudancaStatus, somenteLeitura, podeInteragir, epochRender]
  );

  // Mover card acionado via menu acessível "Mover para..." (UX-09)
  const handleMoverCard = useCallback(
    (card: ObraKanbanCard, novoStatus: StatusObra) => {
      if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
      if (novoStatus === "Concluido") {
        setObraParaConcluir(card);
        return;
      }
      // O cartao muda de coluna e seu acionador e desmontado; o quadro permanece estavel.
      quadroRef.current?.focus({ preventScroll: true });
      executarMudancaStatus(card, novoStatus);
    },
    [executarMudancaStatus, somenteLeitura, podeInteragir, epochRender]
  );

  // Confirmação no diálogo de conclusão (RF-13 / UX-11)
  const handleConfirmarConclusao = useCallback(() => {
    if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender) || !obraParaConcluir) return;
    const card = obraParaConcluir;
    setObraParaConcluir(null);
    executarMudancaStatus(card, "Concluido");
  }, [obraParaConcluir, executarMudancaStatus, somenteLeitura, podeInteragir, epochRender]);

  const handleCancelarConclusao = useCallback(() => {
    if (!montadoRef.current || !podeInteragir(epochRender)) return;
    setObraParaConcluir(null);
    restaurarEstadoOficial();
  }, [restaurarEstadoOficial, podeInteragir, epochRender]);

  const handleFecharDrawer = useCallback(() => {
    if (podeInteragir(epochRender)) setDrawerCard(null);
  }, [podeInteragir, epochRender]);

  const handleDragEnd = (event: DragEndEvent) => {
    const epochArraste = dragEpochRef.current;
    if (!montadoRef.current || somenteLeitura || epochArraste === null ||
        epochArraste !== epochRender || !podeInteragir(epochArraste)) return;
    dragEpochRef.current = null;
    const { over } = event;
    const card = activeCard;
    const containerOrigem = initialContainer;

    setActiveCard(null);
    setInitialContainer(null);

    if (!over || !card || !containerOrigem) {
      restaurarEstadoOficial();
      return;
    }

    const overContainer = findContainer(over.id);
    if (!overContainer || overContainer === containerOrigem) {
      restaurarEstadoOficial();
      return;
    }

    if (overContainer !== containerOrigem) {
      const transicoesPermitidas = TRANSICOES_VALIDAS[containerOrigem] || [];
      const transicaoValida = transicoesPermitidas.includes(overContainer);

      const getStatusLabel = (status: StatusObra) =>
        COLUNAS_KANBAN.find((c) => c.id === status)?.label || status;

      // Validação estrita sem bypass de Administrador (CT-03)
      if (!transicaoValida) {
        toast.warning(
          `Transição não permitida: de "${getStatusLabel(containerOrigem)}" para "${getStatusLabel(overContainer)}".`
        );
        restaurarEstadoOficial();
        return;
      }

      // Interceptação mandatória ao mover para Concluído (RF-13 / UX-11)
      if (overContainer === "Concluido") {
        setObraParaConcluir(card);
        return;
      }

      executarMudancaStatus(card, overContainer);
    }
  };

  const RenderDrawer = renderDrawer;

  return (
    <DndContext
      key={epochRender}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="w-full space-y-4">
        {falhasConclusoes && <FeedbackErro mensagem="Não foi possível confirmar a conclusão de algumas obras. Elas permanecem visíveis." onTentarNovamente={tentarNovamente} />}
        {erroMateriais && <FeedbackErro mensagem="Não foi possível carregar os materiais de algumas obras." onTentarNovamente={() => onRecarregarMateriais?.()} />}
        {/* Seletor de Colunas para Telas Mobile */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-2 custom-scrollbar">
          {COLUNAS_KANBAN.map((col) => {
            const ativo = colunaMobileAtiva === col.id;
            const totalColuna = (itensColunas[col.id] || []).length;
            return (
              <button
                key={col.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setColunaMobileAtiva(col.id)}
                className={cn(
                  "h-7 px-2.5 controle-compacto text-xs font-medium rounded-lg shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                  ativo
                    ? "bg-primary text-primary-foreground"
                    : "bg-surface text-foreground-muted border border-border-subtle hover:bg-muted"
                )}
              >
                <span>{col.label}</span>
                <span
                  className={cn(
                    "text-[10px] font-semibold px-1.5 rounded-full tabular-nums",
                    ativo ? "bg-surface/20 text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}
                >
                  {totalColuna}
                </span>
              </button>
            );
          })}
        </div>

        {/* As 6 Colunas Operacionais Verticais com Grid Responsivo */}
        <div ref={quadroRef} data-kanban-board role="region" aria-label="Quadro de obras" tabIndex={-1} className="overflow-x-auto pb-4 custom-scrollbar outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3 min-w-0 md:min-w-[1536px] items-start">
            {COLUNAS_KANBAN.map((col) => {
              const cardsDaColuna = itensColunas[col.id] || [];
              const isDestinoValido = activeCard ? destinosValidos.includes(col.id) : false;
              const isDestinoInvalido = Boolean(
                activeCard && !destinosValidos.includes(col.id) && col.id !== activeCard.status
              );

              return (
                <KanbanColumn
                  key={col.id}
                  id={col.id}
                  title={col.label}
                  badge={col.badge}
                  cards={cardsDaColuna}
                  somenteLeitura={somenteLeitura}
                  onSelectCard={handleSelectCard}
                  onMoverCard={handleMoverCard}
                  isDestinoValido={isDestinoValido}
                  isDestinoInvalido={isDestinoInvalido}
                  mapaMateriais={mapaMateriais}
                  alocacoesAtivasSet={alocacoesAtivasSet}
                  onExcluirCard={onExcluirObra}
                  isVisivelMobile={colunaMobileAtiva === col.id}
                  headerAction={
                    !somenteLeitura && col.id === "Concluido" && totalArquivadasConcluidas > 0 && !busca.trim() ? (
                      <TooltipTexto texto="Alternar exibição de obras concluídas há mais de 30 dias">
                        <button
                          type="button"
                          onClick={() => {
                            if (montadoRef.current && podeInteragir(epochRender)) setExibirArquivadas(!exibirArquivadas);
                          }}
                          className="text-[10px] font-semibold text-success bg-success-light hover:bg-success-border/40 px-1.5 py-0.5 rounded-full border border-success-border transition-colors cursor-pointer"
                        >
                          {exibirArquivadas ? "Ocultar arquivadas" : `+${totalArquivadasConcluidas} arquivadas`}
                        </button>
                      </TooltipTexto>
                    ) : undefined
                  }
                />
              );
            })}
          </div>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {!somenteLeitura && activeCard ? <KanbanCardOverlay card={activeCard} /> : null}
      </DragOverlay>

      {!somenteLeitura && (
        <>
          {RenderDrawer && drawerCard ? (
            <RenderDrawer
              card={drawerCard}
              isOpen={Boolean(drawerCard)}
              onClose={handleFecharDrawer}
              onMoverCard={handleMoverCardNaGaveta}
              renderizarAcoesObra={renderizarAcoesObra}
            />
          ) : null}
          <ModalConfirmarConclusao obra={obraParaConcluir} isOpen={Boolean(obraParaConcluir)}
            onClose={handleCancelarConclusao} onConfirmar={handleConfirmarConclusao}
            isLoading={moverCardMutation.isPending} />
        </>
      )}
    </DndContext>
  );
}
