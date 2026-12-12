import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMutacaoSessao } from "@/shared/hooks/useMutacaoSessao";
import { exigirSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { contextoDemonstracao, contextoDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import type { AtualizarCustosPayload, CustosObra } from "@/shared/types/relatorios";
import { buscarDreObra, buscarCustosObra, buscarRelatorioCustoObra, atualizarCustosObra } from "../services/custosObra";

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
        const resultado = await atualizarCustosObra(obraId, payload);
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
      void queryClient.invalidateQueries({ queryKey: ["relatorio-custo", obraAlvo] });
      void queryClient.invalidateQueries({ queryKey: ["dre"] });
      void invalidarConsultasObras(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["obra", obraAlvo] });
      void queryClient.invalidateQueries({ queryKey: ["historico", obraAlvo] });
    },
  });
}

