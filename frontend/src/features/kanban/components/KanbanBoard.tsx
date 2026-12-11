import { useHojeOperacional } from "@/shared/hooks/useHojeOperacional";
import { useState, useMemo, useDeferredValue, useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  rectIntersection,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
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
  ordenarObrasPorPrazo,
} from "./kanbanUtils";
import { useConclusoesKanban } from "../hooks/useConclusoesKanban";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { Menu } from "@base-ui/react/menu";
import { ArrowRight } from "lucide-react";
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuGroup } from "@/shared/components/shadcn/dropdown-menu";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useViewportKanban } from "../hooks/useVirtualizacaoColuna";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { cn } from "@/shared/lib/utils";
import { useKanbanFilterStore } from "@/features/kanban/stores/useKanbanFilterStore";

interface KanbanBoardProps {
  onIntencaoAbrirObra?: (id: number | null, imediata?: boolean) => void;
  scrollRef: RefObject<HTMLElement | null>;
  onObraIdsVisiveisChange?: (ids: number[]) => void;
  onCandidatosMateriaisChange?: (ids: number[] | null) => void;
  resumoMateriais?: ReadonlyMap<number, import("../types/kanban").ResumoMaterialKanban>;
  materiaisPendentes?: number;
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

// Opções estáveis evitam recriar os ativadores e redesenhar todos os cards ao abrir a gaveta.
const OPCOES_SENSOR_PONTEIRO = { activationConstraint: { distance: 6 } };
const coordenadasColunas: KeyboardCoordinateGetter = (event, { currentCoordinates, context }) => {
  if (event.code !== 'ArrowRight' && event.code !== 'ArrowLeft') return;
  const atual = context.collisionRect;
  if (!atual) return;
  event.preventDefault();
  const centro = atual.left + atual.width / 2;
  const direcao = event.code === 'ArrowRight' ? 1 : -1;
  const destinos = context.droppableContainers.getEnabled().map(c => context.droppableRects.get(c.id))
    .filter(r => r && (r.left + r.width / 2 - centro) * direcao > 1)
    .sort((a, b) => Math.abs(a!.left + a!.width / 2 - centro) - Math.abs(b!.left + b!.width / 2 - centro));
  const destino = destinos[0];
  if (!destino) return;
  const topo = Math.max(destino.top, Math.min(atual.top, destino.bottom - atual.height));
  return { x: currentCoordinates.x + destino.left + destino.width / 2 - centro, y: currentCoordinates.y + topo - atual.top };
};
const OPCOES_SENSOR_TECLADO = { coordinateGetter: coordenadasColunas };

const COLUNAS_TODAS: ColunaKanbanId[] = [...COLUNAS_QUADRO_KANBAN.map((c) => c.id)];
const colisoesEntreColunas: CollisionDetection = args => {
  const colunas = args.droppableContainers.filter(c => COLUNAS_TODAS.includes(c.id as ColunaKanbanId));
  const contexto = { ...args, droppableContainers: colunas };
  const pointer = pointerWithin(contexto);
  return pointer.length ? pointer : rectIntersection(contexto);
};

export default function KanbanBoard({
  onIntencaoAbrirObra,
  obras,
  scrollRef, onObraIdsVisiveisChange, onCandidatosMateriaisChange, resumoMateriais, materiaisPendentes = 0,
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
  const buscaAtual = useKanbanFilterStore((s) => s.busca);
  const busca = useDeferredValue(buscaAtual);
  const perfil = useAuthStore(s => s.usuario?.perfil?.nomePerfil);
  const viewport = useViewportKanban(scrollRef);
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
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a troca de epoch cancela a intenção anterior sem remontar o quadro
  useEffect(() => () => onIntencaoAbrirObra?.(null), [epochRender, onIntencaoAbrirObra]);
  const contextoMenu = useMemo(() => ({ epoch: epochRender, perfil, handle: Menu.createHandle<ObraKanbanCard>() }), [epochRender, perfil]);
  const menuHandle = contextoMenu.handle;
  useEffect(() => {
    const el = scrollRef.current;
    const fechar = () => menuHandle.close();
    el?.addEventListener('scroll', fechar, { passive: true });
    return () => el?.removeEventListener('scroll', fechar);
  }, [scrollRef, menuHandle]);
  const [menuCard, setMenuCard] = useState<ObraKanbanCard | null>(null);
  const [focoCardId, setFocoCardId] = useState<number | null>(null);
  const [focoUltimo, setFocoUltimo] = useState(false);
  const [focoPedido, setFocoPedido] = useState<number | null>(null);
  const [visiveisPorColuna, setVisiveisPorColuna] = useState<Record<string, number[]>>({});
  const registrarVisiveis = useCallback((coluna: string, ids: number[]) => setVisiveisPorColuna(anterior =>
    anterior[coluna]?.join(',') === ids.join(',') ? anterior : { ...anterior, [coluna]: ids }), []);
  const visiveisChave = Object.values(visiveisPorColuna).flat().sort((a, b) => a - b).join(',');
  useEffect(() => {
    // O scroll não pode adiar a demanda até o usuário parar de mover o quadro.
    const frame = requestAnimationFrame(() => { if (lerEpoch() === epochRender) onObraIdsVisiveisChange?.(visiveisChave ? visiveisChave.split(',').map(Number) : []); });
    return () => cancelAnimationFrame(frame);
  }, [visiveisChave, onObraIdsVisiveisChange, epochRender, lerEpoch]);
  const [overridesOtimistas, setOverridesOtimistas] = useState(new Map<number, { card: ObraKanbanCard; token: symbol }>());
  // Mudar apenas a coluna preserva a ordem por prazo, sem validar e ordenar tudo de novo.
  const obrasOrdenadas = useMemo(() => ordenarObrasPorPrazo(obras), [obras]);
  const baseOrdenada = useMemo(() => {
    if (!overridesOtimistas.size) return obrasOrdenadas;
    let prazoAlterado = false;
    const projetadas = obrasOrdenadas.map(o => {
      const override = overridesOtimistas.get(o.id)?.card;
      if (override && override.dataFimEstimada !== o.dataFimEstimada) prazoAlterado = true;
      return override ?? o;
    });
    // Uma edição concorrente de prazo ainda exige a ordenação estável da fonte original.
    return prazoAlterado ? ordenarObrasPorPrazo(obras.map(o => overridesOtimistas.get(o.id)?.card ?? o)) : projetadas;
  }, [obras, obrasOrdenadas, overridesOtimistas]);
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
  const pendentesRef = useRef(new Set<number>());

  const sensors = useSensors(
    useSensor(PointerSensor, OPCOES_SENSOR_PONTEIRO),
    useSensor(KeyboardSensor, OPCOES_SENSOR_TECLADO)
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
      filtrarOrdenarObrasKanban(baseOrdenada, {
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
        resumoMateriais, baseOrdenada: true,
      }, hojeCivil, conclusoes),
    [
      baseOrdenada, resumoMateriais,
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

  const itensColunas = useMemo(() => agruparObrasPorStatus(obrasFiltradas), [obrasFiltradas]);
  const candidatosMateriais = useMemo(() => !somenteLeitura && materialFiltro && materialFiltro !== 'Todos' ? filtrarOrdenarObrasKanban(baseOrdenada, {
    busca, categoriaFiltro, statusFiltro, materialFiltro: '', alocacaoFiltro, alocacoesAtivasSet, apenasAtrasadas,
    dataFimDe, dataFimAte, mapaMateriais: MAPA_MATERIAIS_VAZIO, exibirArquivadas, somenteLeitura, baseOrdenada: true,
  }, hojeCivil, conclusoes).map(o => o.id) : null,
  [baseOrdenada, busca, categoriaFiltro, statusFiltro, materialFiltro, alocacaoFiltro, alocacoesAtivasSet, apenasAtrasadas, dataFimDe, dataFimAte, exibirArquivadas, somenteLeitura, hojeCivil, conclusoes]);
  useEffect(() => { onCandidatosMateriaisChange?.(candidatosMateriais); }, [candidatosMateriais, onCandidatosMateriaisChange]);
  const isDroppingRef = useRef(false);
  const ultimoEpochRef = useRef(epochRender);
  useLayoutEffect(() => {
    if (ultimoEpochRef.current === epochRender) return;
    ultimoEpochRef.current = epochRender;
    dragEpochRef.current = null; isDroppingRef.current = false;
    setActiveCard(null); setInitialContainer(null); setDrawerObraId(null); setConclusaoPendente(null);
    setOverridesOtimistas(new Map()); setMenuCard(null); setFocoCardId(null); setFocoPedido(null);
  }, [epochRender]);
  const ordemLogica = useMemo(() => COLUNAS_TODAS.filter(id => viewport.width >= 768 || id === colunaMobileAtiva).flatMap(id => itensColunas[id].map(c => c.id)), [itensColunas, viewport.width, colunaMobileAtiva]);
  const colunaAncora = useMemo(() => COLUNAS_TODAS.filter(id => viewport.width >= 768 || id === colunaMobileAtiva)
    .reduce((maior, id) => itensColunas[id].length > itensColunas[maior].length ? id : maior, viewport.width >= 768 ? COLUNAS_TODAS[0] : colunaMobileAtiva),
  [itensColunas, viewport.width, colunaMobileAtiva]);
  const ajusteScrollRef = useRef<{ frame: number; delta: number; coluna: ColunaKanbanId; epoch: number } | null>(null);
  const ajustarScroll = useCallback((coluna: ColunaKanbanId, delta: number) => {
    if (coluna !== colunaAncora || !montadoRef.current) return;
    const anterior = ajusteScrollRef.current;
    if (anterior && anterior.coluna === coluna && anterior.epoch === epochRender) { anterior.delta += delta; return; }
    if (anterior) cancelAnimationFrame(anterior.frame);
    const ajuste = { frame: 0, delta, coluna, epoch: epochRender };
    ajuste.frame = requestAnimationFrame(() => {
      if (ajusteScrollRef.current !== ajuste) return;
      ajusteScrollRef.current = null;
      if (montadoRef.current && lerEpoch() === ajuste.epoch && scrollRef.current) scrollRef.current.scrollTop += ajuste.delta;
    });
    ajusteScrollRef.current = ajuste;
  }, [colunaAncora, epochRender, lerEpoch, scrollRef]);
  useLayoutEffect(() => () => {
    const ajuste = ajusteScrollRef.current;
    if (ajuste?.coluna === colunaAncora && ajuste.epoch === epochRender) { cancelAnimationFrame(ajuste.frame); ajusteScrollRef.current = null; }
  }, [colunaAncora, epochRender]);
  const navegar = useCallback((id: number, direcao: number) => {
    const indice = ordemLogica.indexOf(id), proximo = ordemLogica[indice + direcao];
    if (indice < 0 || proximo == null) return false;
    setFocoUltimo(direcao < 0); setFocoPedido(proximo); return true;
  }, [ordemLogica]);
  useEffect(() => {
    const focar = (evento: Event) => {
      const id = (evento as CustomEvent<number>).detail;
      if (!somenteLeitura && podeInteragir(epochRender) && ordemLogica.includes(id)) { setFocoUltimo(false); setFocoPedido(id); }
    };
    window.addEventListener('kanban:focarobra', focar);
    return () => window.removeEventListener('kanban:focarobra', focar);
  }, [ordemLogica, somenteLeitura, podeInteragir, epochRender]);
  useLayoutEffect(() => {
    // Foco precisa sair de um card removido antes da próxima pintura.
    // oxlint-disable-next-line react/set-state-in-effect
    if (focoCardId != null && !ordemLogica.includes(focoCardId)) { quadroRef.current?.focus({ preventScroll: true }); setFocoCardId(null); }
    // oxlint-disable-next-line react/set-state-in-effect -- sincroniza o menu com a remoção do seu acionador
    if (menuCard && !ordemLogica.includes(menuCard.id)) { menuHandle.close(); setMenuCard(null); }
  }, [focoCardId, ordemLogica, menuCard, menuHandle]);
  const fixados = useMemo(() => [...new Set([focoCardId, focoPedido, menuCard?.id, activeCard?.id].filter((id): id is number => id != null))], [focoCardId, focoPedido, menuCard, activeCard]);
  const headerArquivadas = useMemo(() => !somenteLeitura && totalArquivadasConcluidas > 0 && !busca.trim() ? (
    <TooltipTexto texto="Alternar exibição de obras concluídas há mais de 30 dias"><button type="button" onClick={() => {
      if (montadoRef.current && podeInteragir(epochRender)) setExibirArquivadas(!exibirArquivadas);
    }} className="text-[10px] font-semibold text-success bg-success-light hover:bg-success-border/40 px-1.5 py-0.5 rounded-full border border-success-border transition-colors cursor-pointer">
      {exibirArquivadas ? 'Ocultar arquivadas' : `+${totalArquivadasConcluidas} arquivadas`}
    </button></TooltipTexto>
  ) : undefined, [somenteLeitura, totalArquivadasConcluidas, busca, podeInteragir, epochRender, setExibirArquivadas, exibirArquivadas]);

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
    onIntencaoAbrirObra?.(null);
    if (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender)) return;
    const card = event.active.data.current?.card as ObraKanbanCard | undefined;
    if (card && String(card.id) === String(event.active.id)) {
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
      if (pendentesRef.current.has(card.id)) return;
      pendentesRef.current.add(card.id);
      const token = Symbol();
      setOverridesOtimistas(prev => { const next = new Map(prev); next.set(card.id, { card: cardAtualizado, token }); return next; });
      isDroppingRef.current = true;
      void moverCardMutation.mutateAsync({ cardId: card.id, novoStatus, subStatusPosObra, epochInicio: epochRender })
        .catch(() => { /* O hook apresenta o erro e executa o rollback. */ })
        .finally(() => {
          pendentesRef.current.delete(card.id);
          if (!montadoRef.current) return;
          setOverridesOtimistas(prev => {
            if (prev.get(card.id)?.token !== token) return prev;
            const next = new Map(prev); next.delete(card.id); return next;
          });
          if (podeInteragir(epochRender)) isDroppingRef.current = false;
        });
    },
    [moverCardMutation, somenteLeitura, podeInteragir, epochRender]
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
  }, [podeInteragir, epochRender]);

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
        return;
    }

    const overContainer = findContainer(over.id);
    if (!overContainer || overContainer === containerOrigem) {
        return;
    }

    aplicarMovimentacaoColuna(card, overContainer, false);
  };


  return (
    <DndContext
      key={epochRender}
      sensors={sensors}
      collisionDetection={colisoesEntreColunas}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="w-full space-y-4" aria-busy={busca !== buscaAtual}
        onPointerOverCapture={e => {
          if (e.pointerType !== 'mouse' || e.buttons || activeCard || somenteLeitura || !podeInteragir(epochRender)) return;
          const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card-id]');
          if (!card || e.relatedTarget instanceof Node && card.contains(e.relatedTarget)) return;
          onIntencaoAbrirObra?.(Number(card.dataset.cardId));
        }}
        onPointerOutCapture={e => {
          const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card-id]');
          if (card && !(e.relatedTarget instanceof Node && card.contains(e.relatedTarget)) && !card.contains(document.activeElement)) onIntencaoAbrirObra?.(null);
        }}
        onFocusCapture={e => {
        const id = Number((e.target as HTMLElement).closest<HTMLElement>('[data-card-id]')?.dataset.cardId);
        if (!id) onIntencaoAbrirObra?.(null);
        else if (!somenteLeitura && podeInteragir(epochRender) && (e.target as HTMLElement).matches(':focus-visible')) onIntencaoAbrirObra?.(id, true);
        setFocoCardId(id || null); if (id) setFocoPedido(null);
      }} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) { setFocoCardId(null); onIntencaoAbrirObra?.(null); } }}>
        {materiaisPendentes > 0 && materialFiltro && <FeedbackLoading mensagem={`Verificando materiais de ${materiaisPendentes} obras. Resultados parciais.`} />}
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
          {/* Repete a trilha da main (6 colunas em pelo menos 1536px), acrescentando a sétima. */}
          <div className="grid grid-cols-1 md:grid-cols-7 gap-3 min-w-0 md:w-[calc(max(100%,1536px)*7/6+2px)] items-start">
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
                  materiaisIncompletos={Boolean(materialFiltro) && (materiaisPendentes > 0 || erroMateriais)}
                  viewport={viewport} scrollRef={scrollRef} fixados={fixados} focoId={focoPedido} focoUltimo={focoUltimo} onVisiveis={registrarVisiveis} onNavegar={navegar} onAjustarScroll={ajustarScroll}
                  perfil={perfil} hojeCivil={hojeCivil} epochRender={epochRender} podeInteragir={podeInteragir} menuHandle={menuHandle} onMenuCard={setMenuCard}
                  title={col.label}
                  badge={col.badge}
                  cards={cardsDaColuna}
                  somenteLeitura={somenteLeitura}
                  onSelectCard={handleSelectCard}
                  isDestinoValido={isDestinoValido}
                  isDestinoInvalido={isDestinoInvalido}
                  mapaMateriais={mapaMateriais} resumoMateriais={resumoMateriais}
                  alocacoesAtivasSet={alocacoesAtivasSet}
                  onExcluirCard={onExcluirObra}
                  isVisivelMobile={colunaMobileAtiva === col.id}
                  headerAction={col.id === 'Concluido' ? headerArquivadas : undefined}
                />
              );
            })}
          </div>
        </div>
      </div>

      <Menu.Root key={`${epochRender}/${perfil}`} handle={menuHandle} onOpenChange={(open, details) => {
        if (open && (!montadoRef.current || somenteLeitura || !podeInteragir(epochRender) || (perfil !== 'Administrador' && perfil !== 'Engenharia'))) { details.cancel(); return; }
        if (!open) setMenuCard(null);
      }}>
        {({ payload: card }) => card ? <DropdownMenuContent align="end" className="min-w-44 w-max" onClick={e => e.stopPropagation()}>
          <DropdownMenuGroup><DropdownMenuLabel className="border-b border-border-subtle mb-1">Mover para</DropdownMenuLabel>
          {obterDestinosLivres(resolverColunaKanban(card)).map(destino => <DropdownMenuItem key={destino} onClick={() => {
            if (montadoRef.current && podeInteragir(epochRender) && (perfil === 'Administrador' || perfil === 'Engenharia')) handleMoverCard(card, destino);
          }} className="data-highlighted:bg-info-light data-highlighted:text-info">
            <span>{COLUNAS_QUADRO_KANBAN.find(c => c.id === destino)?.label}</span><ArrowRight className="w-3 h-3 text-subtle-foreground" aria-hidden="true" />
          </DropdownMenuItem>)}
          </DropdownMenuGroup></DropdownMenuContent> : null}
      </Menu.Root>
      <DragOverlay dropAnimation={null}>
        {!somenteLeitura && activeCard ? <KanbanCardOverlay card={activeCard} hojeCivil={hojeCivil} /> : null}
      </DragOverlay>

      {!somenteLeitura && (
        <>
          {renderDrawer && drawerCard ? renderDrawer({
            card: drawerCard,
            isOpen: Boolean(drawerCard),
            onClose: handleFecharDrawer,
            onMoverCard: handleMoverCardNaGaveta,
            renderizarAcoesObra,
          }) : null}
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
