import { useState, useLayoutEffect } from "react";
import { ExternalLink, Package, Trash2, FileText, History, MessageSquare, AlertCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { deveExibirErroLocal } from "@/shared/lib/sessaoOperacao";
import { isoParaDataBR } from "@/shared/lib/datas/br";
import { Button } from "@/shared/components/ui/Button";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { Drawer } from "@/shared/components/ui/Drawer";
import { SelectCampo } from "@/shared/components/ui/SelectCampo";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/shadcn/tabs";
import { COLUNAS_QUADRO_KANBAN, resolverColunaKanban, type ColunaKanbanId } from "@/shared/constants/kanbanStatus";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { getCategoriaBadgeStyle } from "./kanbanUtils";
import ModalExcluirObra from "./ModalExcluirObra";
import { AbaDadosObra } from "./drawer/AbaDadosObra";
import { AbaHistoricoObra } from "./drawer/AbaHistoricoObra";
import { AbaComentariosObra } from "./drawer/AbaComentariosObra";
import type { KanbanTaskDrawerProps, AbaDrawerKanban, HistoricoItemKanban, ComentarioItemKanban } from "../types/gavetaKanban";

export type { KanbanTaskDrawerProps } from "../types/gavetaKanban";
import { cn } from "@/shared/lib/utils";
import { obterMetaStatusLogistico } from "@/shared/constants/statusLogistico";

const HISTORICO_VAZIO: HistoricoItemKanban[] = [];
const COMENTARIOS_VAZIOS: ComentarioItemKanban[] = [];
const ROTULOS_COMPACTOS: Partial<Record<ColunaKanbanId, string>> = {
  MaterialComprado: "Comprado",
  Separado: "Separado",
  Assistencia: "Assistência",
  AssistenciaConcluida: "Assist. Concluída",
};

const ABAS_DRAWER: { id: AbaDrawerKanban; label: string }[] = [
  { id: "dados", label: "Dados" },
  { id: "materiais", label: "Materiais" },
  { id: "historico", label: "Linha do tempo" },
  { id: "comentarios", label: "Comentários" },
];

export default function KanbanTaskDrawer({
  card, isOpen, onClose, onMoverCard, renderizarAcoesObra, detalheObra,
  carregandoDetalhe = false, erroDetalhe = false, equipeAlocada = null, temAlocacaoAtiva = false,
  historico = HISTORICO_VAZIO, carregandoHistorico = false,
  comentarios = COMENTARIOS_VAZIOS, carregandoComentarios = false,
  onSalvarObra, isSalvandoObra = false, onExcluirObra, isExcluindoObra = false,
  onAdicionarComentario, isEnviandoComentario = false, focoRetorno,
  onEditarComentario, onExcluirComentario, erroComentarios, onRecarregarComentarios,
  totalMateriais = 0, statusMaterial, renderAbaMateriais, renderSecaoEquipe,
}: KanbanTaskDrawerProps) {
  const navigate = useNavigate();
  const [abaAtiva, setAbaAtiva] = useState<AbaDrawerKanban>("dados");
  const [modalExcluirAberto, setModalExcluirAberto] = useState(false);
  const [modalFilhoAberto, setModalFilhoAberto] = useState(false);

  const obraId = card?.id ? Number(card.id) : 0;
  const chaveSessao = `${isOpen}-${obraId}`;
  const [chaveAnterior, setChaveAnterior] = useState(chaveSessao);
  if (chaveAnterior !== chaveSessao) {
    setChaveAnterior(chaveSessao);
    if (isOpen) {
      setAbaAtiva("dados");
      setModalExcluirAberto(false);
    }
  }

  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const canEdit = perfil === "Administrador" || perfil === "Engenharia";
  const canDelete = canEdit && Boolean(onExcluirObra);

  useLayoutEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const checarModais = () => {
      const dialogs = document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]');
      setModalFilhoAberto(dialogs.length > 1);
    };
    const interceptarFocoModalFilho = (e: FocusEvent) => {
      if (!(e.target instanceof Element)) return;
      const dialogAlvo = e.target.closest('dialog[open], [role="dialog"][aria-modal="true"]');
      const dialogs = document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]');
      if (dialogAlvo && dialogs.length > 1 && dialogAlvo !== dialogs[0]) {
        e.stopImmediatePropagation();
        setModalFilhoAberto(true);
      }
    };
    const controller = new AbortController();
    const observer = new MutationObserver(checarModais);
    observer.observe(document.body, { childList: true });
    window.addEventListener("focusin", interceptarFocoModalFilho, { capture: true, signal: controller.signal });
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [isOpen]);

  const handleConfirmarExclusao = async () => {
    if (!card || !onExcluirObra) return;
    try {
      await onExcluirObra(card.id);
      toast.success("Obra excluída com sucesso.");
      setModalExcluirAberto(false);
      onClose();
    } catch (err: unknown) {
      if (!deveExibirErroLocal(err)) return;
      let msg = "Não foi possível excluir a obra.";
      if (axios.isAxiosError<{ error?: { message?: string } }>(err)) {
        msg = err.response?.data?.error?.message || err.message;
      } else if (err instanceof Error) {
        msg = err.message;
      }
      toast.error(msg);
    }
  };

  if (!card) return null;

  const statusAtual = detalheObra?.status ?? card.status;
  const subStatusAtual = detalheObra?.subStatusPosObra !== undefined
    ? detalheObra.subStatusPosObra
    : card.subStatusPosObra ?? null;
  const categoriaAtual = detalheObra?.categoria !== undefined ? detalheObra.categoria : card.categoria;
  const colunaAtual = resolverColunaKanban({ status: statusAtual, subStatusPosObra: subStatusAtual });
  const isObraConcluida = statusAtual === "Concluido";
  const metaMaterial = statusMaterial ? obterMetaStatusLogistico(statusMaterial) : null;
  const qtdPaineis = detalheObra ? detalheObra.quantidadePaineis : card.quantidadePaineis;
  const qtdInversores = detalheObra?.quantidadeInversores;
  const inversoresResumo =
    typeof qtdInversores === "number"
      ? `${qtdInversores} ${qtdInversores === 1 ? "inversor" : "inversores"}`
      : "";
  const inicioCurto = isoParaDataBR(detalheObra?.dataInicioEstimada).slice(0, 5);
  const fimCurto = isoParaDataBR(detalheObra?.dataFimEstimada ?? card.dataFimEstimada).slice(0, 5);
  const janelaResumo =
    inicioCurto && fimCurto ? `${inicioCurto} – ${fimCurto}` : fimCurto || inicioCurto;
  const subtituloResumo = [card.cidade, qtdPaineis == null ? 'Painéis não informados' : `${qtdPaineis} painéis`, inversoresResumo, janelaResumo]
    .filter(Boolean)
    .join(" · ");
  const contadores: Partial<Record<AbaDrawerKanban, number>> = {
    materiais: totalMateriais, historico: historico.length, comentarios: comentarios.length,
  };

  const headerGaveta = (
    <div className="min-w-0 space-y-1.5">
      <h2 title={card.clienteNome} className="text-base font-semibold text-foreground truncate">{card.clienteNome}</h2>
      <div className="flex items-center gap-1.5 flex-wrap" aria-label="Classificação da obra">
      <span className={cn("px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0", getCategoriaBadgeStyle(categoriaAtual))}>
        {categoriaAtual ?? 'Categoria não informada'}
      </span>
      {isObraConcluida && (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 bg-success-light text-success border-success-border">
          Concluída
        </span>
      )}
      {metaMaterial && (
        <span title={`Materiais: ${metaMaterial.rotulo}`} className={cn("px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0", metaMaterial.badgeClasse)}>
          {metaMaterial.rotulo}
        </span>
      )}
      </div>
    </div>
  );

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        headerCustomizado={headerGaveta}
        ariaLabel={card.clienteNome}
        labelFechar="Fechar gaveta"
        acoesHeader={renderizarAcoesObra ? renderizarAcoesObra(card.id) : undefined}
        tamanho="lg"
        focoSuspenso={modalExcluirAberto || (isOpen && modalFilhoAberto)}
        focoRetorno={focoRetorno}
      >
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-5 pt-2.5 pb-1 bg-surface-subtle grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 shrink-0">
            <p title={subtituloResumo} className="text-xs text-muted-foreground min-w-0 h-8 leading-4 line-clamp-2 wrap-anywhere tabular-nums">
              {subtituloResumo}
            </p>

            <SelectCampo
              ariaLabel="Etapa da obra"
              title={COLUNAS_QUADRO_KANBAN.find(col => col.id === colunaAtual)?.label}
              rotuloSelecionado={ROTULOS_COMPACTOS[colunaAtual]}
              valor={colunaAtual}
              disabled={!canEdit || !onMoverCard}
              onChange={(novaColuna) => {
                if (novaColuna !== colunaAtual && onMoverCard) {
                  onMoverCard(card, novaColuna);
                }
              }}
              opcoes={COLUNAS_QUADRO_KANBAN.map((col) => ({
                valor: col.id,
                rotulo: col.label,
              }))}
              align="end"
              className="h-7 w-auto rounded-full font-semibold border-border-strong bg-surface shrink-0"
            />
          </div>

          <Tabs
            value={abaAtiva}
            onValueChange={(valor) => setAbaAtiva(valor as AbaDrawerKanban)}
            className="flex-1 min-h-0"
          >
            <TabsList
              variant="line"
              aria-label="Abas da obra"
              className="px-4 sm:px-5 overflow-x-auto text-xs font-medium shrink-0 bg-surface-subtle"
            >
              {ABAS_DRAWER.map((aba) => (
                <TabsTrigger
                  key={aba.id}
                  value={aba.id}
                  className="controle-compacto h-9 py-2 px-0.5 shrink-0"
                >
                  {aba.id === "dados" && <FileText className="w-3.5 h-3.5" aria-hidden="true" />}
                  {aba.id === "materiais" && <Package className="w-3.5 h-3.5" aria-hidden="true" />}
                  {aba.id === "historico" && <History className="w-3.5 h-3.5" aria-hidden="true" />}
                  {aba.id === "comentarios" && <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{aba.label}</span>
                  {aba.id !== "dados" && (
                    <span aria-hidden={!contadores[aba.id] || undefined} title={String(contadores[aba.id] ?? 0)} className={cn("text-[10px] w-6 h-4 leading-4 text-center truncate shrink-0 rounded-full bg-muted text-foreground-secondary font-bold tabular-nums", !contadores[aba.id] && "invisible")}>
                      {contadores[aba.id] ?? 0}
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] p-5 custom-scrollbar">
              <TabsContent value={abaAtiva}>
              {abaAtiva === "dados" && (
                <>
                  {erroDetalhe && (
                    <AlertBanner
                      variante="warning"
                      icone={<AlertCircle className="w-4 h-4" />}
                      className="p-2.5 mb-3"
                    >
                      Não foi possível carregar os detalhes complementares da obra.
                    </AlertBanner>
                  )}
                  <AbaDadosObra
                    key={`${card.id}-${isOpen}`}
                    card={card} detalhe={detalheObra} canEdit={canEdit} equipeAlocada={equipeAlocada}
                    loadingDetalhe={carregandoDetalhe} onSalvar={onSalvarObra} isSalvando={isSalvandoObra}
                    renderSecaoEquipe={renderSecaoEquipe}
                  />
                </>
              )}
              {abaAtiva === "materiais" && (renderAbaMateriais ? renderAbaMateriais(obraId) : null)}
              {abaAtiva === "historico" && <AbaHistoricoObra historico={historico} carregandoHistorico={carregandoHistorico} />}
              {abaAtiva === "comentarios" && (
                <AbaComentariosObra
                  key={`${obraId}-${isOpen}`} obraId={obraId} comentarios={comentarios}
                  carregandoComentarios={carregandoComentarios}
                  onAdicionarComentario={onAdicionarComentario} isEnviandoComentario={isEnviandoComentario}
                  onEditarComentario={onEditarComentario} onExcluirComentario={onExcluirComentario}
                  erroComentarios={erroComentarios} onRecarregarComentarios={onRecarregarComentarios}
                />
              )}
              </TabsContent>
            </div>
          </Tabs>

          <div className="px-5 py-3 border-t border-border-subtle bg-surface-subtle flex items-center justify-between gap-2 shrink-0">
            {canDelete ? (
              <TooltipTexto
                texto={temAlocacaoAtiva ? "Obra com alocação ativa na equipe não pode ser excluída" : "Excluir obra"}
              >
                <span className="inline-flex">
                  <Button
                    variant="outline" size="sm" onClick={() => setModalExcluirAberto(true)} disabled={temAlocacaoAtiva}
                    className="h-7 px-2.5 controle-compacto border-destructive-border bg-surface text-destructive hover:bg-destructive-light flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Excluir Obra</span>
                  </Button>
                </span>
              </TooltipTexto>
            ) : <div />}

            <Button variant="outline" size="sm" onClick={() => void navigate(`/obras/${card.id}`)} className="h-7 px-3 controle-compacto border-border-strong bg-surface hover:bg-muted text-foreground flex items-center gap-1.5">
              <span>Página da Obra</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Drawer>

      <ModalExcluirObra
        obra={card} isOpen={modalExcluirAberto} onClose={() => setModalExcluirAberto(false)}
        onConfirm={handleConfirmarExclusao} isLoading={isExcluindoObra} temAlocacaoAtiva={temAlocacaoAtiva}
      />
    </>
  );
}
