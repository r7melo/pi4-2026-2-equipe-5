import { useState } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent, type KeyboardCoordinateGetter } from "@dnd-kit/core";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Button } from "@/shared/components/ui/Button";
import { SearchInput } from "@/shared/components/ui/SearchInput";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import type { AtualizarCustosPayload, CardFinanceiro, TagFinanceira } from "@/shared/types/relatorios";
import { useAtualizarCardFinanceiro, useQuadroFinanceiro, useQuadroFinanceiroEmAtualizacao } from "../hooks/useCustosObra";
import { agruparCardsPorColuna, COLUNAS_FINANCEIRO, filtrarCardsFinanceiro, TAGS_FINANCEIRO } from "../lib/quadroFinanceiro";
import { ConteudoCardFinanceiro } from "./CardObraFinanceiro";
import { ColunaFinanceira } from "./ColunaFinanceira";
import { ModalEditarCardFinanceiro } from "./ModalEditarCardFinanceiro";

// Uma seta percorre uma coluna inteira, inclusive no layout empilhado do celular.
const coordenadasColunas: KeyboardCoordinateGetter = (evento, { context, currentCoordinates }) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(evento.code)) return;
  evento.preventDefault();
  const indice = COLUNAS_FINANCEIRO.findIndex(coluna => coluna.id === context.over?.id);
  const direcao = ["ArrowRight", "ArrowDown"].includes(evento.code) ? 1 : -1;
  const destino = indice >= 0 ? COLUNAS_FINANCEIRO[indice + direcao] : undefined;
  const retangulo = destino && context.droppableRects.get(destino.id);
  const origem = context.collisionRect;
  if (!retangulo || !origem) return;
  return {
    x: currentCoordinates.x + retangulo.left - origem.left + (retangulo.width - origem.width) / 2,
    y: currentCoordinates.y + retangulo.top - origem.top + 60,
  };
};

export function QuadroFinanceiro({ perfil, onAbrirDre }: { perfil?: string; onAbrirDre: (obraId: number) => void }) {
  const consulta = useQuadroFinanceiro();
  const atualizacao = useAtualizarCardFinanceiro();
  const emAtualizacao = useQuadroFinanceiroEmAtualizacao();
  const bloqueado = atualizacao.isPending || emAtualizacao;
  const [busca, setBusca] = useState("");
  const [tag, setTag] = useState<TagFinanceira | "Todas">("Todas");
  const [edicao, setEdicao] = useState<CardFinanceiro | null>(null);
  const [arrastando, setArrastando] = useState<CardFinanceiro | null>(null);
  const podeEditar = perfil === "Financeiro";
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: coordenadasColunas }));
  const cards = consulta.data ?? [];
  const grupos = agruparCardsPorColuna(filtrarCardsFinanceiro(cards, busca, tag === "Todas" ? undefined : tag));

  function mover({ active, over }: DragEndEvent) {
    setArrastando(null);
    if (!podeEditar || bloqueado || !over) return;
    const coluna = COLUNAS_FINANCEIRO.find(item => item.id === over.id);
    const card = cards.find(item => item.obraId === active.id);
    if (coluna && card && card.colunaFinanceira !== coluna.id) {
      atualizacao.mutate({ obraId: card.obraId, payload: { colunaFinanceira: coluna.id } });
    }
  }

  function salvar(payload: AtualizarCustosPayload) {
    if (!podeEditar || !edicao || bloqueado) return;
    atualizacao.mutate({ obraId: edicao.obraId, payload }, { onSuccess: () => setEdicao(null) });
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <SearchInput valor={busca} onChange={setBusca} placeholder="Buscar cliente ou #obra" ariaLabel="Buscar no fluxo financeiro" className="w-full sm:max-w-sm" />
        <SelectCampo valor={tag} onChange={setTag} ariaLabel="Filtrar por tag de status" tamanho="md" className="w-full sm:w-64"
          opcoes={[{ valor: "Todas", rotulo: "Todas" }, ...TAGS_FINANCEIRO.map(item => ({ valor: item.id, rotulo: item.rotulo }))]} />
      </div>
      {!podeEditar && <AlertBanner>Modo somente leitura. O perfil Financeiro pode editar o fluxo e as tags.</AlertBanner>}
      {consulta.isLoading ? <FeedbackLoading mensagem="Carregando fluxo financeiro..." /> : consulta.isError ? (
        <AlertBanner variante="destructive" titulo="Não foi possível carregar o fluxo financeiro">
          <Button size="sm" variant="outline" onClick={() => void consulta.refetch()} className="mt-2">Tentar novamente</Button>
        </AlertBanner>
      ) : (
        <DndContext sensors={sensores} onDragStart={({ active }) => setArrastando(cards.find(card => card.obraId === active.id) ?? null)} onDragCancel={() => setArrastando(null)} onDragEnd={mover}
          accessibility={{
            screenReaderInstructions: { draggable: "Para mover uma obra, pressione espaço. Use as setas para escolher a coluna. Pressione espaço novamente para soltar ou Escape para cancelar." },
            announcements: {
              onDragStart: ({ active }) => `Obra #${active.id} selecionada para mover.`,
              onDragOver: ({ over }) => over ? `Coluna: ${COLUNAS_FINANCEIRO.find(coluna => coluna.id === over.id)?.titulo ?? "fora do quadro"}.` : "Fora das colunas.",
              onDragEnd: ({ active, over }) => over ? `Obra #${active.id} solta na coluna ${COLUNAS_FINANCEIRO.find(coluna => coluna.id === over.id)?.titulo ?? ""}.` : "Movimento cancelado.",
              onDragCancel: () => "Movimento cancelado.",
            },
          }}>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
            {COLUNAS_FINANCEIRO.map(coluna => <ColunaFinanceira key={coluna.id} coluna={coluna} cards={grupos[coluna.id]} podeEditar={podeEditar}
              bloqueado={bloqueado} onEditar={card => { atualizacao.reset(); setEdicao(card); }} onAbrirDre={onAbrirDre} />)}
          </div>
          <DragOverlay>{arrastando && <ConteudoCardFinanceiro card={arrastando} />}</DragOverlay>
        </DndContext>
      )}
      {edicao && podeEditar && <ModalEditarCardFinanceiro key={edicao.obraId} card={edicao} salvando={bloqueado} erro={atualizacao.isError} onClose={() => setEdicao(null)} onSalvar={salvar} />}
    </div>
  );
}
