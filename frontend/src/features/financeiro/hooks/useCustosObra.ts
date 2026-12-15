import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { useIsMutating, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMutacaoSessao } from "@/shared/hooks/useMutacaoSessao";
import { exigirSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { contextoDemonstracao, contextoDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import type { AtualizarCustosPayload, CardFinanceiro, CustosObra } from "@/shared/types/relatorios";
import { buscarDreObra, buscarCustosObra, buscarRelatorioCustoObra, atualizarCustosObra, listarQuadroFinanceiro } from "../services/custosObra";
import { toast } from "sonner";
import { extrairMensagemErroApi, statusHttpErro } from "../lib/errosFinanceiro";

const CHAVE_QUADRO = ["financeiro", "quadro"] as const;
const CHAVE_MUTACAO_QUADRO = ["financeiro", "quadro", "atualizar"] as const;

export function useQuadroFinanceiroEmAtualizacao() {
  return useIsMutating({ mutationKey: CHAVE_MUTACAO_QUADRO }) > 0;
}

export function useQuadroFinanceiro() {
  return useQuery({
    queryKey: CHAVE_QUADRO,
    queryFn: ({ signal }) => listarQuadroFinanceiro(signal),
    staleTime: 15_000,
  });
}

interface AtualizacaoCard {
  obraId: number;
  payload: AtualizarCustosPayload;
}
interface ContextoCard {
  sessao: number;
  origem: string;
  anterior?: CardFinanceiro;
}

export function useAtualizarCardFinanceiro() {
  const queryClient = useQueryClient();
  const vigente = (contexto?: ContextoCard) => contexto && sessaoOperacionalVigente(contexto.sessao) && contextoDemonstracaoVigente(contexto.origem);
  return useMutacaoSessao<CustosObra, AtualizacaoCard, ContextoCard>({
    mutationKey: CHAVE_MUTACAO_QUADRO,
    scope: { id: "atualizar-quadro-financeiro" },
    onMutate: async ({ obraId, payload }, _contexto, sessao) => {
      const origem = contextoDemonstracao();
      await queryClient.cancelQueries({ queryKey: CHAVE_QUADRO });
      exigirSessaoOperacional(sessao);
      if (!contextoDemonstracaoVigente(origem)) exigirSessaoOperacional(-1);
      const anterior = queryClient.getQueryData<CardFinanceiro[]>(CHAVE_QUADRO)?.find(card => card.obraId === obraId);
      queryClient.setQueryData<CardFinanceiro[]>(CHAVE_QUADRO, cards => cards?.map(card => card.obraId !== obraId ? card : {
        ...card,
        colunaFinanceira: payload.colunaFinanceira ?? card.colunaFinanceira,
        liberadaParaObra: payload.liberadaParaObra ?? card.liberadaParaObra,
        tags: payload.tags ?? card.tags,
        valorObra: payload.valorObra ?? card.valorObra,
        dataConfirmacaoPagamento: payload.dataConfirmacaoPagamento ?? card.dataConfirmacaoPagamento,
      }));
      return { anterior, sessao, origem };
    },
    mutationFn: async ({ obraId, payload }, sessao) => {
      const origem = contextoDemonstracao();
      try {
        const resultado = await atualizarCustosObra(obraId, payload, sessao);
        exigirSessaoOperacional(sessao);
        if (!contextoDemonstracaoVigente(origem)) exigirSessaoOperacional(-1);
        return resultado;
      } catch (erro) {
        exigirSessaoOperacional(sessao);
        if (!contextoDemonstracaoVigente(origem)) exigirSessaoOperacional(-1);
        throw erro;
      }
    },
    onError: (erro, { obraId }, contexto) => {
      if (!vigente(contexto)) return;
      if (contexto?.anterior) {
        const anterior = contexto.anterior;
        queryClient.setQueryData<CardFinanceiro[]>(CHAVE_QUADRO, cards => cards?.map(card => card.obraId === obraId ? anterior : card));
      }
      // O interceptor da API já apresenta o toast de proibição de escrita.
      if (statusHttpErro(erro) !== 403) toast.error(extrairMensagemErroApi(erro, "Não foi possível atualizar o fluxo financeiro. Tente novamente."));
    },
    onSettled: async (_resultado, _erro, { obraId }, contexto) => {
      if (!vigente(contexto)) return;
      const mutacoesRestantes = queryClient.isMutating({ mutationKey: CHAVE_MUTACAO_QUADRO });
      await Promise.all([
        mutacoesRestantes <= 1 ? queryClient.invalidateQueries({ queryKey: CHAVE_QUADRO }) : Promise.resolve(),
        queryClient.invalidateQueries({ queryKey: ["custos", obraId] }),
        queryClient.invalidateQueries({ queryKey: ["obra", obraId] }),
        queryClient.invalidateQueries({ queryKey: ["historico", obraId] }),
        queryClient.invalidateQueries({ queryKey: ["dre"] }),
        queryClient.invalidateQueries({ queryKey: ["relatorio-custo", obraId] }),
      ]);
    },
  });
}

export function useDreObra(obraId: number | null, statusObra: string) {
  return useQuery({
    queryKey: ["dre", obraId, statusObra],
    queryFn: () => (obraId ? buscarDreObra(obraId) : Promise.reject(new Error("ID de obra inválido"))),
    staleTime: 1000 * 15,
    enabled: !!obraId && statusObra === "Concluido",
    retry: false,
  });
}

export function useCustosObra(obraId: number | null) {
  return useQuery({
    queryKey: ["custos", obraId],
    queryFn: () => (obraId ? buscarCustosObra(obraId) : Promise.reject(new Error("ID de obra inválido"))),
    staleTime: 1000 * 15,
    enabled: !!obraId,
  });
}

export function useRelatorioCustoObra(obraId: number | null, statusObra: string) {
  return useQuery({
    queryKey: ["relatorio-custo", obraId, statusObra],
    queryFn: () =>
      obraId ? buscarRelatorioCustoObra(obraId) : Promise.reject(new Error("ID de obra inválido")),
    staleTime: 1000 * 15,
    enabled: !!obraId && statusObra === "Concluido",
    retry: false,
  });
}

export function useAtualizarCustosObra(obraId: number) {
  const queryClient = useQueryClient();
  return useMutacaoSessao<CustosObra, AtualizarCustosPayload, { sessao: number; origem: string; obraId: number }>({
    onMutate: (_dados, _contexto, sessao) => ({
      sessao,
      origem: contextoDemonstracao(),
      obraId,
    }),
    mutationFn: async (payload, sessao) => {
      exigirSessaoOperacional(sessao);
      const origem = contextoDemonstracao();
      try {
        const resultado = await atualizarCustosObra(obraId, payload, sessao);
        if (!contextoDemonstracaoVigente(origem)) exigirSessaoOperacional(-1);
        exigirSessaoOperacional(sessao);
        return resultado;
      } catch (erro) {
        if (!contextoDemonstracaoVigente(origem)) exigirSessaoOperacional(-1);
        exigirSessaoOperacional(sessao);
        throw erro;
      }
    },
    onSuccess: (resultado, _payload, contexto) => {
      if (!contexto || !sessaoOperacionalVigente(contexto.sessao) || !contextoDemonstracaoVigente(contexto.origem)) {
        return;
      }
      const obraAlvo = resultado?.obraId ?? contexto.obraId;
      if (resultado && typeof resultado === "object") {
        queryClient.setQueryData(["custos", obraAlvo], resultado);
      }
      void queryClient.invalidateQueries({ queryKey: ["custos", obraAlvo] });
      void queryClient.invalidateQueries({ queryKey: CHAVE_QUADRO });
      void queryClient.invalidateQueries({ queryKey: ["relatorio-custo", obraAlvo] });
      void queryClient.invalidateQueries({ queryKey: ["dre"] });
      void invalidarConsultasObras(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["obra", obraAlvo] });
      void queryClient.invalidateQueries({ queryKey: ["historico", obraAlvo] });
    },
  });
}

