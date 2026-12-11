import { useQueries } from "@tanstack/react-query";
import { useMemo, useSyncExternalStore } from "react";
import { listarMateriais } from "../services/materiais";
import type { Material } from "@/shared/types/materiais";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";

export function estabilizarMapaMateriais(anterior: Map<number, Material[]>, proximo: Map<number, Material[]>) {
  return anterior.size === proximo.size && [...proximo].every(([id, data]) => anterior.get(id) === data) ? anterior : proximo;
}

export function useMateriaisObras(obraIds: number[]) {
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const chaveIds = [...new Set(obraIds)].filter(id => id > 0).sort((a, b) => a - b).join(',');
  const ids = useMemo(() => chaveIds ? chaveIds.split(',').map(Number) : [], [chaveIds]);
  const combine = useMemo(() => criarCombine(ids), [ids]);
  return useQueries({
    queries: ids.map(id => ({ queryKey: ["materiais", id, sessao],
      queryFn: ({ signal }: { signal: AbortSignal }) => listarMateriais(id, sessao, signal), staleTime: 5 * 60_000, retry: false })),
    combine,
  });
}

export function criarCombine(ids: number[]) {
    let anterior = new Map<number, Material[]>();
    return (results: { data?: Material[]; isError: boolean; isLoading: boolean; refetch: () => Promise<unknown> }[]) => {
      const mapa = new Map<number, Material[]>();
      results.forEach((res, index) => { if (res.data && !res.isError) mapa.set(ids[index], res.data); });
      anterior = estabilizarMapaMateriais(anterior, mapa);
      return { mapaMateriais: anterior, isLoading: results.some(r => r.isLoading), isError: results.some(r => r.isError),
        refetchErros: () => Promise.all(results.filter(r => r.isError).map(r => r.refetch())) };
    };
}
