import { useState } from "react";
import { Wrench } from "lucide-react";
import { AlertBanner } from "@/shared/components/ui/AlertBanner";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import EmptyState from "@/shared/components/feedback/EmptyState";
import { useManutencoesInstalador } from "../hooks/useInstalador";
import { extrairMensagemErroInstalador } from "../services/instalador";
import type { ComentarioManutencaoResposta, StatusManutencao } from "@/shared/types/instalador";
import { CartaoManutencao } from "./CartaoManutencao";
type FiltroStatusManutencao = "todas" | StatusManutencao;
const COMENTARIOS_VAZIOS: ComentarioManutencaoResposta[] = [];

export function PainelManutencoes() {
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatusManutencao>("todas");
  const [avisoManutencao, setAvisoManutencao] = useState<string | null>(null);
  const [comentariosPorManutencao, setComentariosPorManutencao] = useState<Record<number, ComentarioManutencaoResposta[]>>({});
  const { data: manutencoes = [], isLoading: loadingManutencoes, isError: erroManutencoes,
    error: erroManutencoesObj, refetch: refetchManutencoes } = useManutencoesInstalador(filtroStatus === "todas" ? undefined : filtroStatus);
  const registrarComentarioLocal = (manutencaoId: number, comentario: ComentarioManutencaoResposta) => {
    setComentariosPorManutencao(prev => ({ ...prev, [manutencaoId]: [...(prev[manutencaoId] ?? COMENTARIOS_VAZIOS), comentario] }));
    setAvisoManutencao("Comentário registrado no atendimento.");
  };
  return (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-4 sm:px-6 py-3 border-b border-border-subtle bg-surface flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                opcoes={[
                  { valor: "todas", rotulo: "Todas" },
                  { valor: "Pendente", rotulo: "Pendentes" },
                  { valor: "Concluida", rotulo: "Concluídas" },
                ]}
                valor={filtroStatus}
                onChange={setFiltroStatus}
                ariaLabel="Filtrar manutenções por status"
                tamanho="sm"
              />
              <span className="text-xs font-mono text-muted-foreground tabular-nums">
                {manutencoes.length}
              </span>
            </div>

            <div className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
              {avisoManutencao && (
                <AlertBanner variante="success" className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>{avisoManutencao}</span>
                    <button
                      type="button"
                      onClick={() => setAvisoManutencao(null)}
                      className="font-semibold underline cursor-pointer shrink-0"
                    >
                      Fechar
                    </button>
                  </div>
                </AlertBanner>
              )}

              {loadingManutencoes ? (
                <div className="min-h-[260px] flex">
                  <FeedbackLoading mensagem="Carregando manutenções da equipe..." />
                </div>
              ) : erroManutencoes ? (
                <div className="min-h-[260px] flex">
                  <FeedbackErro
                    titulo="Falha ao carregar manutenções"
                    mensagem={extrairMensagemErroInstalador(
                      erroManutencoesObj,
                      "Não foi possível consultar as manutenções da sua equipe."
                    )}
                    onTentarNovamente={() => void refetchManutencoes()}
                  />
                </div>
              ) : manutencoes.length === 0 ? (
                <div className="min-h-[260px] flex">
                  <EmptyState
                    icone={Wrench}
                    titulo="Nenhuma manutenção encontrada"
                    descricao={
                      filtroStatus === "todas"
                        ? "Sua equipe não possui manutenções registradas no momento."
                        : `Não há manutenções com status "${filtroStatus === "Concluida" ? "Concluída" : "Pendente"}".`
                    }
                    acao={
                      filtroStatus !== "todas"
                        ? {
                            label: "Ver todas",
                            onClick: () => setFiltroStatus("todas"),
                          }
                        : undefined
                    }
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4 items-start">
                  {manutencoes.map((manutencao) => (
                    <CartaoManutencao
                      key={manutencao.id}
                      manutencao={manutencao}
                      comentariosSessao={comentariosPorManutencao[manutencao.id] ?? COMENTARIOS_VAZIOS}
                      onComentarioRegistrado={registrarComentarioLocal}
                      onConcluidaSucesso={(msg) => setAvisoManutencao(msg)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        );
}
