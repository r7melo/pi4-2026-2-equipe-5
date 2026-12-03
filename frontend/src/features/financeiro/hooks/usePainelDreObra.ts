import { useCustosObra, useDreObra, useRelatorioCustoObra } from "./useCustosObra";
import { apurarDrePainel, bannerParcialDre } from "../lib/apuracaoDre";
import { extrairMensagemErroApi, statusHttpErro } from "../lib/errosFinanceiro";
import { MENSAGEM_ERRO_CONSULTA_DRE } from "../lib/errosFinanceiro";

export function usePainelDreObra(obraId: number, statusObra: string) {
  const dre = useDreObra(obraId, statusObra);
  const custos = useCustosObra(obraId);
  const relatorio = useRelatorioCustoObra(obraId, statusObra);
  const statusErroDre = statusHttpErro(dre.error);
  const erroFatal = custos.isError || (dre.isError && statusErroDre !== 400);
  const falha = custos.isError ? custos.error : dre.error;
  const apuracao = apurarDrePainel(obraId, statusObra, dre.isError ? undefined : dre.data, custos.data);
  function recarregar() {
    void custos.refetch();
    if (statusObra === "Concluido") { void dre.refetch(); void relatorio.refetch(); }
  }
  return {
    carregando: dre.isLoading || custos.isLoading,
    erroFatal,
    mensagemErro: extrairMensagemErroApi(falha, MENSAGEM_ERRO_CONSULTA_DRE),
    recarregar,
    apuracao,
    bannerParcial: bannerParcialDre(
      apuracao.obraConcluida, apuracao.precificacaoCompleta, dre.isError,
      statusErroDre === 400 ? extrairMensagemErroApi(dre.error, "Não foi possível apurar o DRE desta obra.") : undefined,
    ),
    custos: custos.data,
    balanco: {
      itens: relatorio.data?.balancoMateriais ?? [],
      carregando: relatorio.isLoading,
      erro: relatorio.isError && statusHttpErro(relatorio.error) !== 400,
      disponivel: statusObra === "Concluido" && !relatorio.isError,
      recarregar: () => { void relatorio.refetch(); },
    },
  };
}
