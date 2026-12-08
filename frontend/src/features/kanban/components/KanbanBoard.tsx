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
import type { Material } from "@/shared/types/materiais";
import type { ObraKanbanCard } from "../types/kanban";
import type { DrawerKanbanSlotProps } from "../types/gavetaKanban";
import {
  COLUNAS_QUADRO_KANBAN,
  obterDestinosLivres,
  resolverColunaKanban,
  resolverTransicaoColuna,
  type ColunaKanbanId,
  type StatusObra,
  type SubStatusPosObra,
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

interface ConclusaoPendente {
  card: ObraKanbanCard;
  destinoSubStatus: SubStatusPosObra | null;
}

const MAPA_MATERIAIS_VAZIO = new Map<number, Material[]>();

const COLUNAS_TODAS: ColunaKanbanId[] = [...COLUNAS_QUADRO_KANBAN.map((c) => c.id)];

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
  const [initialContainer, setInitialContainer] = useState<ColunaKanbanId | null>(null);
  const [drawerObraId, setDrawerObraId] = useState<number | null>(null);
  const [conclusaoPendente, setConclusaoPendente] = useState<ConclusaoPendente | null>(null);
  const [colunaMobileAtiva, setColunaMobileAtiva] = useState<ColunaKanbanId>("MaterialComprado");

  const drawerCard = useMemo(
    () => (drawerObraId == null ? null : obras.find((o) => o.id === drawerObraId) ?? null),
    [obras, drawerObraId]
  );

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
    setDrawerObraId(card.id);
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

  // Destinos livres calculados dinamicamente durante o arraste
  const destinosValidos = useMemo(() => {
    if (!activeCard) return [];
    return obterDestinosLivres(resolverColunaKanban(activeCard));
  }, [activeCard]);

  const totalArquivadasConcluidas = useMemo(() => {
    return obras.filter((o) => {
      if (o.status !== "Concluido" || o.subStatusPosObra != null) return false;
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

  const [itensColunas, setItensColunas] = useState<Record<ColunaKanbanId, ObraKanbanCard[]>>(() =>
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
    setDrawerObraId(null);
    setConclusaoPendente(null);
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
      const mudou = COLUNAS_TODAS.some((coluna) => {
        const novosCards = obrasFiltradas.filter((o) => resolverColunaKanban(o) === coluna);
        const cardsAtuais = prev[coluna] || [];
        if (novosCards.length !== cardsAtuais.length) return true;
        return novosCards.some((c, i) => {
          const atual = cardsAtuais[i];
          if (!atual || c.id !== atual.id) return true;
          return (
            c !== atual ||
            c.status !== atual.status ||
            c.subStatusPosObra !== atual.subStatusPosObra ||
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
    (id: string | number): ColunaKanbanId | null => {
      const strId = String(id);
      if (COLUNAS_TODAS.includes(strId as ColunaKanbanId)) {
        return strId as ColunaKanbanId;
      }
      for (const coluna of COLUNAS_TODAS) {
        if (itensColunas[coluna]?.some((c) => String(c.id) === strId)) {
          return coluna;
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
      setInitialContainer(resolverColunaKanban(card));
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

  // Execução da movimentação de status/sub-status na API e no estado otimista
  const executarMudancaStatus = useCallback(
    (card: ObraKanbanCard, novoStatus: StatusObra, subStatusPosObra: SubStatusPosObra | null) => {
      if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
      const cardAtualizado: ObraKanbanCard = {
        ...card,
        status: novoStatus,
        subStatusPosObra,
      };
      const colunaDestino = resolverColunaKanban(cardAtualizado);

      setItensColunas((prev) => {
        const next = { ...prev };
        for (const coluna of Object.keys(next) as ColunaKanbanId[]) {
          next[coluna] = (next[coluna] || []).filter((c) => String(c.id) !== String(card.id));
        }
        next[colunaDestino] = [...(next[colunaDestino] || []), cardAtualizado];
        return next;
      });

      isDroppingRef.current = true;
      moverCardMutation.mutate(
        {
          cardId: card.id,
          novoStatus,
          subStatusPosObra,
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

  const aplicarMovimentacaoColuna = useCallback(
    (card: ObraKanbanCard, colunaDestino: ColunaKanbanId, focarQuadro: boolean) => {
      if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
      const transicao = resolverTransicaoColuna(card.status, colunaDestino);
      if (transicao.exigirConfirmacaoConclusao) {
        setConclusaoPendente({ card, destinoSubStatus: transicao.subStatusPosObra });
        return;
      }
      if (focarQuadro) {
        quadroRef.current?.focus({ preventScroll: true });
      }
      executarMudancaStatus(card, transicao.statusNovo, transicao.subStatusPosObra);
    },
    [executarMudancaStatus, somenteLeitura, podeInteragir, epochRender]
  );

  // Mover card acionado pela Gaveta da Obra (sem puxar o foco para o quadro atras do modal)
  const handleMoverCardNaGaveta = useCallback(
    (card: ObraKanbanCard, colunaDestino: ColunaKanbanId) => {
      aplicarMovimentacaoColuna(card, colunaDestino, false);
    },
    [aplicarMovimentacaoColuna]
  );

  // Mover card acionado via menu acessível "Mover para..." (UX-09)
  const handleMoverCard = useCallback(
    (card: ObraKanbanCard, colunaDestino: ColunaKanbanId) => {
      aplicarMovimentacaoColuna(card, colunaDestino, true);
    },
    [aplicarMovimentacaoColuna]
  );

  // Confirmação no diálogo de conclusão (RF-13 / UX-11)
  const handleConfirmarConclusao = useCallback(() => {
    if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender) || !conclusaoPendente) return;
    const { card, destinoSubStatus } = conclusaoPendente;
    setConclusaoPendente(null);
    executarMudancaStatus(card, "Concluido", destinoSubStatus);
  }, [conclusaoPendente, executarMudancaStatus, somenteLeitura, podeInteragir, epochRender]);

  const handleCancelarConclusao = useCallback(() => {
    if (!montadoRef.current || !podeInteragir(epochRender)) return;
    setConclusaoPendente(null);
    restaurarEstadoOficial();
  }, [restaurarEstadoOficial, podeInteragir, epochRender]);

  const handleFecharDrawer = useCallback(() => {
    if (podeInteragir(epochRender)) setDrawerObraId(null);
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

    aplicarMovimentacaoColuna(card, overContainer, false);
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
          {COLUNAS_QUADRO_KANBAN.map((col) => {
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

        {/* As 7 Colunas Operacionais Verticais com Grid Responsivo */}
        <div ref={quadroRef} data-kanban-board role="region" aria-label="Quadro de obras" tabIndex={-1} className="overflow-x-auto pb-4 custom-scrollbar outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3 min-w-0 md:min-w-[1792px] items-start">
            {COLUNAS_QUADRO_KANBAN.map((col) => {
              const cardsDaColuna = itensColunas[col.id] || [];
              const colunaOrigem = activeCard ? resolverColunaKanban(activeCard) : null;
              const isDestinoValido = activeCard ? destinosValidos.includes(col.id) : false;
              const isDestinoInvalido = Boolean(
                activeCard && !destinosValidos.includes(col.id) && col.id !== colunaOrigem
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
          <ModalConfirmarConclusao
            obra={conclusaoPendente?.card ?? null}
            destinoSubStatus={conclusaoPendente?.destinoSubStatus ?? null}
            isOpen={Boolean(conclusaoPendente)}
            onClose={handleCancelarConclusao}
            onConfirmar={handleConfirmarConclusao}
            isLoading={moverCardMutation.isPending}
          />
        </>
      )}
    </DndContext>
  );
}
