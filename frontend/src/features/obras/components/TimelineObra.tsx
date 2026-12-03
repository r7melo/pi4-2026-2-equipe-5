import { Clock, MessageSquare, Pencil, Trash2, Check, X, Send } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Badge } from "@/shared/components/ui/Badge";
import { AvatarIniciais } from "@/shared/components/ui/AvatarIniciais";
import { IconActionButton } from "@/shared/components/ui/IconActionButton";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import type { ComentarioObra, HistoricoObra } from "@/shared/types/obras";
import { descreverEventoHistorico, montarTimelineCronologica } from "../lib/timelineObra";
import { useGestaoComentariosObra } from "../hooks/useComentariosObra";

function formatarDataHoraEvento(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  const data = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
  return `${data} às ${hora}`;
}

interface TimelineObraProps {
  obraId: number; historico?: HistoricoObra[]; comentarios?: ComentarioObra[];
  carregando: boolean; podeGerenciarComentarios: boolean;
}
export function TimelineObra({ obraId, historico, comentarios, carregando, podeGerenciarComentarios }: TimelineObraProps) {
  const {
    novoComentario, setNovoComentario, comentarioEmEdicaoId, textoEdicaoComentario,
    setTextoEdicaoComentario, comentarioParaExcluir, setComentarioParaExcluir,
    addComentario, editarComentarioMutation, excluirComentarioMutation,
    handleComentar, iniciarEdicaoComentario, salvarEdicaoComentario,
    cancelarEdicaoComentario, confirmarExclusaoComentario,
  } = useGestaoComentariosObra(obraId);
  const eventosTimeline = montarTimelineCronologica(comentarios, historico);
  return <>
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-surface rounded-xl border border-border-subtle flex flex-col h-[620px]">
              <div className="p-4 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-foreground-muted" />
                  <h2 className="text-xs font-bold text-foreground-muted uppercase tracking-wider">
                    Linha do Tempo e Comentários
                  </h2>
                </div>
                <Badge variante="neutral" tamanho="sm" className="font-mono tabular-nums">
                  {(historico?.length || 0) + (comentarios?.length || 0)} eventos
                </Badge>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
                {carregando ? (
                  <FeedbackLoading mensagem="Atualizando eventos da obra..." />
                ) : eventosTimeline.length === 0 ? (
                  <EmptyState
                    icone={MessageSquare}
                    titulo="Nenhum evento registrado"
                    descricao="Ainda não existem comentários ou alterações gravadas para esta obra."
                  />
                ) : (
                  eventosTimeline.map((item) => {
                    if (item.tipo === "comentario") {
                      const c = item.comentario;
                      const editandoEste = comentarioEmEdicaoId === c.id;
                      return (
                        <div key={item.id} className="flex gap-3">
                          <AvatarIniciais nome={c.usuario?.nome || "Colaborador"} size="md" tone="primary" />
                          <div className="flex-1 min-w-0 bg-surface-subtle p-3.5 rounded-xl border border-border-subtle">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold text-foreground truncate">
                                  {c.usuario?.nome || "Colaborador"}
                                </span>
                                <Badge
                                  variante={c.tipo === "Timeline" ? "accent" : "info"}
                                  tamanho="xs"
                                >
                                  {c.tipo === "Timeline" ? "Financeiro / Timeline" : "Comentário"}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                                  {formatarDataHoraEvento(c.dataRegistro)}
                                </span>
                                {podeGerenciarComentarios && !editandoEste && (
                                  <div className="inline-flex items-center gap-1">
                                    <IconActionButton
                                      size="sm"
                                      onClick={() => iniciarEdicaoComentario(c)}
                                      title="Editar comentário"
                                      label={`Editar comentário de ${c.usuario?.nome || "Colaborador"}`}
                                      className="hover:bg-surface"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </IconActionButton>
                                    <IconActionButton
                                      size="sm"
                                      tone="destructive"
                                      onClick={() => setComentarioParaExcluir(c)}
                                      title="Excluir comentário"
                                      label={`Excluir comentário de ${c.usuario?.nome || "Colaborador"}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </IconActionButton>
                                  </div>
                                )}
                              </div>
                            </div>

                            {editandoEste ? (
                              <div className="flex items-center gap-2 mt-1.5">
                                <input
                                  type="text"
                                  aria-label="Editar texto do comentário"
                                  value={textoEdicaoComentario}
                                  disabled={editarComentarioMutation.isPending}
                                  onChange={(e) => setTextoEdicaoComentario(e.target.value)}
                                  className="flex-1 bg-surface border border-border-strong rounded-lg px-3 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25"
                                />
                                <TooltipTexto texto="Salvar comentário">
                                  <button
                                    type="button"
                                    disabled={
                                      !textoEdicaoComentario.trim() ||
                                      editarComentarioMutation.isPending
                                    }
                                    onClick={() => void salvarEdicaoComentario(c.id)}
                                    aria-label="Salvar comentário"
                                    className="p-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                </TooltipTexto>
                                <TooltipTexto texto="Cancelar edição">
                                  <button
                                    type="button"
                                    disabled={editarComentarioMutation.isPending}
                                    onClick={cancelarEdicaoComentario}
                                    aria-label="Cancelar edição"
                                    className="p-1.5 rounded-md border border-border-subtle bg-surface text-muted-foreground hover:text-foreground cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </TooltipTexto>
                              </div>
                            ) : (
                              <p className="text-sm text-foreground-secondary leading-relaxed">
                                {c.descricao}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const h = item.historico;
                    const infoEvento = descreverEventoHistorico(h);
                    return (
                      <div key={item.id} className="flex gap-3">
                        <div className="w-8 h-8 rounded-full bg-muted text-subtle-foreground flex items-center justify-center shrink-0 border border-border-subtle">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0 bg-surface-subtle/60 p-3.5 rounded-xl border border-border-subtle">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-foreground-muted">
                                {h.usuario?.nome || "Sistema"}
                              </span>
                              <Badge variante="neutral" tamanho="xs">
                                Avanço automático
                              </Badge>
                            </div>
                            <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                              {formatarDataHoraEvento(h.dataAlteracao)}
                            </span>
                          </div>
                          <p className="text-xs text-foreground-secondary">
                            {infoEvento.titulo}{" "}
                            {infoEvento.destaque ? (
                              <span className="font-semibold text-info">
                                {infoEvento.destaque}
                              </span>
                            ) : null}
                          </p>
                          {h.observacao && (
                            <p className="text-xs text-muted-foreground mt-1.5 italic bg-surface/60 p-2 rounded-lg border border-border-subtle">
                              "{h.observacao}"
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="p-4 border-t border-border-subtle bg-surface-subtle/50 shrink-0 rounded-b-xl">
                <form onSubmit={handleComentar} className="flex gap-2">
                  <input
                    type="text"
                    value={novoComentario}
                    onChange={(e) => setNovoComentario(e.target.value)}
                    aria-label="Comentário sobre a obra"
                    placeholder="Adicionar um comentário ou observação na obra..."
                    className="flex-1 h-10 bg-surface border border-border-strong rounded-lg px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:border-info focus-visible:ring-2 focus-visible:ring-info/25 transition-colors"
                    disabled={addComentario.isPending}
                  />
                  <Button
                    type="submit"
                    disabled={!novoComentario.trim() || addComentario.isPending}
                    className="h-10 px-4"
                  >
                    {addComentario.isPending ? "Enviando..." : <Send className="w-4 h-4" />}
                  </Button>
                </form>
              </div>
            </div>
          </div>
      <ConfirmDialog
        isOpen={Boolean(comentarioParaExcluir)}
        onClose={() => setComentarioParaExcluir(null)}
        onConfirm={() => void confirmarExclusaoComentario()}
        isLoading={excluirComentarioMutation.isPending}
        variant="danger"
        titulo="Excluir comentário?"
        descricao="Tem certeza que deseja remover este comentário da linha do tempo da obra?"
        labelConfirmar="Excluir comentário"
      />
  </>;
}
