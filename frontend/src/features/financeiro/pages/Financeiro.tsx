import { useState, useSyncExternalStore } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import FeedbackLoading from "@/shared/components/feedback/FeedbackLoading";
import FeedbackErro from "@/shared/components/feedback/FeedbackErro";
import { EmptyState } from "@/shared/components/feedback/EmptyState";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { DollarSign, FileText } from "lucide-react";
import { useCatalogoObras } from "@/shared/hooks/useCatalogoObras";
import { PainelDRE } from "../components/PainelDreObra";
import { SeletorObraFinanceiro } from "../components/SeletorObraFinanceiro";
import { SegmentedControl } from "@/shared/components/ui/SegmentedControl";
import { QuadroFinanceiro } from "../components/QuadroFinanceiro";
export default function Financeiro() {
  const navigate = useNavigate();
  const location = useLocation();
  const perfil = useAuthStore((s) => s.usuario?.perfil?.nomePerfil);
  const podeCadastrarObra = perfil === "Administrador";
  const sessaoAtual = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const {
    data: listaObras,
    isLoading: loadingObras,
    isError: erroObras,
    refetch: refetchObras,
  } = useCatalogoObras();

  const stateObraId = (location.state as { selectedObraId?: number } | null)?.selectedObraId ?? null;
  const [aba, setAba] = useState<"quadro" | "dre">(stateObraId !== null ? "dre" : "quadro");
  const [obraIdSelecionadaState, setObraIdSelecionada] = useState<number | null>(stateObraId);
  const primeiroObraId = listaObras?.itens?.[0]?.id ?? null;
  const obraIdSelecionada = obraIdSelecionadaState ?? primeiroObraId;

  const obraAtual = listaObras?.itens.find((o) => o.id === obraIdSelecionada);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background-app">
      <PageHeader title="Financeiro" />
      <div className="px-4 sm:px-6 py-3 border-b border-border-subtle shrink-0">
        <SegmentedControl valor={aba} onChange={setAba} ariaLabel="Visualização do financeiro" tamanho="sm"
          opcoes={[{ valor: "quadro", rotulo: "Fluxo Financeiro" }, { valor: "dre", rotulo: "Custos e DRE" }]} />
      </div>
      {aba === "quadro" ? <QuadroFinanceiro key={sessaoAtual} perfil={perfil} onAbrirDre={obraId => {
        setObraIdSelecionada(obraId);
        setAba("dre");
      }} /> : loadingObras ? (
        <FeedbackLoading mensagem="Carregando obras do módulo financeiro..." />
      ) : erroObras ? (
        <FeedbackErro
          titulo="Falha ao carregar obras financeiras"
          mensagem="Não foi possível buscar a lista de obras. Verifique se o servidor está ativo."
          onTentarNovamente={() => void refetchObras()}
        />
      ) : !listaObras || listaObras.itens.length === 0 ? (
        <EmptyState
          icone={DollarSign}
          titulo="Nenhuma obra cadastrada"
          descricao="Cadastre uma obra para iniciar os lançamentos de custos e acompanhamento do DRE."
          acao={
            podeCadastrarObra
              ? {
                  label: "Cadastrar Nova Obra",
                  onClick: () => void navigate("/cadastrarobra"),
                }
              : undefined
          }
        />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          <SeletorObraFinanceiro
            obras={listaObras.itens}
            obraIdSelecionada={obraIdSelecionada}
            onSelecionar={setObraIdSelecionada}
          />
          <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar p-4 sm:p-6">
            <div className="max-w-5xl mx-auto">
              {obraAtual ? (
                <PainelDRE
                  key={`${obraAtual.id}-${sessaoAtual}`}
                  obraId={obraAtual.id}
                  clienteNome={obraAtual.clienteNome}
                  categoria={obraAtual.categoria}
                  cidade={obraAtual.cidade}
                  statusObra={obraAtual.status}
                />
              ) : (
                <EmptyState
                  icone={FileText}
                  titulo="Selecione uma obra"
                  descricao="Escolha uma obra para visualizar sua demonstração de resultado."
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
