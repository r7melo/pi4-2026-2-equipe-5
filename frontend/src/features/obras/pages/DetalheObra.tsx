import { useCallback, useState, useSyncExternalStore } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { Edit3, Trash2, FileQuestion } from "lucide-react";
import { useObraDetalhe, useHistoricoObra } from "../hooks/useObraDetalhe";
import { useComentariosObra } from "../hooks/useComentariosObra";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { assinarSessaoOperacional, capturarSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { Button } from "@/shared/components/ui/Button";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { COLUNAS_KANBAN } from "@/shared/constants/kanbanStatus";
import { ModalEditarObra } from "../components/ModalEditarObra";
import { ExportarDetalhesInstalacao } from "../components/ExportarDetalhesInstalacao";
import { DadosContratoObra } from "../components/DadosContratoObra";
import { TimelineObra } from "../components/TimelineObra";
import { ConfirmarExclusaoObra } from "../components/ConfirmarExclusaoObra";

export default function DetalheObra() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const obraId = Number(id);

  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeEditarObra = perfil === "Administrador" || perfil === "Engenharia";
  const podeExportarInstalacao = perfil === "Administrador";
  const podeGerenciarComentarios = perfil === "Administrador";
  const podeVerFaturamento = perfil === "Administrador" || perfil === "Financeiro";

  const stateFrom = location.state as { from?: string; selectedObraId?: number } | null;
  const paginaOrigem = stateFrom?.from ?? "/kanban";
  const backState = paginaOrigem === "/financeiro" ? { selectedObraId: obraId } : undefined;

  const { data: obra, isLoading: loadingObra, isError: errorObra, error, refetch } = useObraDetalhe(obraId);
  const { data: historico, isLoading: loadingHist } = useHistoricoObra(obraId);
  const { data: comentarios, isLoading: loadingComent } = useComentariosObra(obraId);
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [confirmExcluirObraAberto, setConfirmExcluirObraAberto] = useState(false);
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional, capturarSessaoOperacional);
  const contextoExportacaoValido = useCallback(() => sessaoOperacionalVigente(sessao), [sessao]);

  const clienteNome = obra?.cliente?.nome || "Cliente sem identificação";
  const obraEmAndamento = obra?.status === "EmAndamento";
  const rotuloStatus = obra
    ? COLUNAS_KANBAN.find((c) => c.id === obra.status)?.label ?? obra.status
    : "";
  const tituloHeader = !loadingObra && !errorObra && obra ? `Obra: ${clienteNome}` : "Detalhes da Obra";
  const subtituloHeader = loadingObra
    ? "Consultando informações no servidor..."
    : errorObra
      ? "Falha de conexão"
      : !obra
        ? "Obra não encontrada"
        : `${obra.categoria || "Categoria não informada"} · ${obra.cliente?.cidade || "Cidade não informada"} · ${rotuloStatus}`;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background-app">
      <PageHeader
        title={tituloHeader}
        subtitle={subtituloHeader}
        backTo={paginaOrigem}
        backState={backState}
      >
        {!loadingObra && !errorObra && obra ? (
          <div className="flex items-center gap-1.5">
            {podeExportarInstalacao && (
              <ExportarDetalhesInstalacao
                obraId={obra.id}
                contextoValido={contextoExportacaoValido}
              />
            )}

            {podeEditarObra && (
              <>
                <TooltipTexto
                  texto={
                    obraEmAndamento
                      ? "Obras em execução não podem ser excluídas"
                      : "Excluir obra"
                  }
                >
                  <span className="inline-flex">
                    <Button
                      variant="danger"
                      disabled={obraEmAndamento}
                      onClick={() => setConfirmExcluirObraAberto(true)}
                      aria-label="Excluir obra"
                      className="controle-compacto h-7 px-2.5 text-xs font-medium flex items-center gap-1.5 border border-border-subtle"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Excluir</span>
                    </Button>
                  </span>
                </TooltipTexto>
                <Button
                  variant="primary"
                  onClick={() => setModalEditarAberto(true)}
                  className="controle-compacto h-7 px-2.5 text-xs font-medium flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Editar Obra</span>
                </Button>
              </>
            )}
          </div>
        ) : null}
      </PageHeader>

      {loadingObra ? (
        <FeedbackLoading mensagem="Carregando dados da obra e cliente no banco de dados..." />
      ) : errorObra ? (
        <FeedbackErro
          titulo="Falha ao carregar detalhes da obra"
          mensagem={error instanceof Error ? error.message : "Não foi possível buscar as informações da obra. Verifique se o servidor está ativo."}
          onTentarNovamente={() => { void refetch(); }}
        />
      ) : !obra ? (
        <EmptyState
          icone={FileQuestion}
          titulo="Obra não encontrada"
          descricao="Não encontramos nenhum registro de obra para o endereço solicitado no sistema."
          acao={{
            label: "Voltar para o Funil Kanban",
            onClick: () => { void navigate("/kanban"); },
          }}
        />
      ) : (
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
          <DadosContratoObra obra={obra} podeVerFaturamento={podeVerFaturamento}
            onAbrirMateriais={() => void navigate(`/obras/${obra.id}/materiais`, {
              state: { from: paginaOrigem, selectedObraId: obraId },
            })} />
          <TimelineObra key={obraId} obraId={obraId} historico={historico} comentarios={comentarios}
            carregando={loadingHist || loadingComent} podeGerenciarComentarios={podeGerenciarComentarios} />
        </div>
      </div>
      )}
      {obra && (
        <>
          <ModalEditarObra
            isOpen={modalEditarAberto}
            onClose={() => setModalEditarAberto(false)}
            obra={obra}
          />

          {confirmExcluirObraAberto && <ConfirmarExclusaoObra key={obra.id} obra={obra}
            onClose={() => setConfirmExcluirObraAberto(false)}
            onExcluida={() => { setConfirmExcluirObraAberto(false); void navigate("/kanban", { replace: true }); }} />}

        </>
      )}

    </div>
  );
}
