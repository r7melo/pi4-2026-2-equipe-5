import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { notifyManager, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useMutacaoSessao as useMutation } from "@/shared/hooks/useMutacaoSessao";
import { contextoDemonstracao, contextoDemonstracaoVigente } from "@/shared/lib/contextoDemonstracao";
import { assinarSessaoOperacional, capturarSessaoOperacional, exigirSessaoOperacional, erroDaSessaoAnterior, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";

import { listarObras, obterHomologacaoObra, criarObra } from "../services/obras";
import type { ListaObras, DadosHomologacao } from "../types/obras";
import type { CriarObraPayload, ObraCriadaResposta } from "../types/obrasCadastro";

export function useObras(params?: {
  status?: string;
  clienteNome?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery<ListaObras>({
    queryKey: params ? ["obras", params] : ["obras"],
    queryFn: () => listarObras(params ?? { pageSize: 200 }),
    staleTime: 1000 * 30,
  });
}

/** 
 * Hook em lote para prover status de homologação aos micro-ícones do Gantt.
 * Alimenta automaticamente o cache individual de cada obraId no React Query.
 */
export type CarregarHomologacoes = (contexto: { sessao: number; signal: AbortSignal }) => Promise<Record<number, DadosHomologacao>>;
export function opcoesConsultaHomologacoes(queryClient: QueryClient, sessao: number, obraIds: number[], carregarLote?: CarregarHomologacoes) {
  const idsChave = [...new Set(obraIds)].sort((a, b) => a - b).join(",");

  return {
    queryKey: ["homologacoes", idsChave, sessao],
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const conferir = () => { signal.throwIfAborted(); exigirSessaoOperacional(sessao); };
      const ids = idsChave.split(",").filter(Boolean).map(Number);
      const resultados: Record<number, DadosHomologacao> = {};
      const confirmados: DadosHomologacao[] = [];
      if (carregarLote) {
        conferir();
        const lote = await carregarLote({ sessao, signal });
        conferir();
        for (const id of ids) {
          resultados[id] = lote[id] ?? { obraId: id, parecerAcesso: "Pendente" };
          if (lote[id]) confirmados.push(lote[id]);
        }
      } else {
        let proximo = 0;
        await Promise.all(Array.from({ length: Math.min(4, ids.length) }, async () => {
          while (proximo < ids.length) {
            conferir();
            const id = ids[proximo++];
            try {
              // oxlint-disable-next-line no-await-in-loop
              resultados[id] = await obterHomologacaoObra(id, { sessao, signal });
              confirmados.push(resultados[id]);
            } catch (erro) {
              conferir();
              if (erroDaSessaoAnterior(erro)) throw erro;
              resultados[id] = { obraId: id, parecerAcesso: "Pendente" };
            }
          }
        }));
      }
      conferir();
      notifyManager.batch(() => {
        for (const h of confirmados) queryClient.setQueryData(["homologacao", h.obraId], h);
      });
      return resultados;
    },
    enabled: obraIds.length > 0,
    staleTime: 1000 * 60 * 5,
  };
}

export function useHomologacoesObras(obraIds: number[], carregarLote?: CarregarHomologacoes) {
  const queryClient = useQueryClient();
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  return useQuery(opcoesConsultaHomologacoes(queryClient, sessao, obraIds, carregarLote));
}

interface ContextoCriacaoObra {
  sessao: number;
  origemDemonstracao: string;
}

export function useCriarObra() {
  const queryClient = useQueryClient();
  return useMutation<ObraCriadaResposta, CriarObraPayload, ContextoCriacaoObra>({
    onMutate: (_payload, _contexto, sessao) => ({
      sessao,
      origemDemonstracao: contextoDemonstracao(),
    }),
    mutationFn: (payload, sessao) => criarObra(payload, sessao),
    onSuccess: (_novaObra, _payload, contexto) => {
      if (
        !contexto ||
        !sessaoOperacionalVigente(contexto.sessao) ||
        !contextoDemonstracaoVigente(contexto.origemDemonstracao)
      ) {
        return;
      }
      void invalidarConsultasObras(queryClient);
    },
  });
}
