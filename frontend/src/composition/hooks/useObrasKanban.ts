import { useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { listarObras } from "@/features/obras/services/obras";
import type { ListaObras } from "@/shared/types/obras";
import { assinarSessaoOperacional, capturarSessaoOperacional, exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";

export async function carregarPaginasObras(
  ler: (page: number) => Promise<ListaObras>,
  conferir: () => void,
  progresso: (carregadas: number, total: number) => void = () => {},
): Promise<ListaObras> {
  const itens: ListaObras["itens"] = [];
  const ids = new Set<number>();
  let total: number | undefined;
  for (let page = 1; ; page++) {
    conferir();
    // Cada página confirma os metadados antes de admitir a próxima.
    // oxlint-disable-next-line no-await-in-loop
    const resposta = await ler(page);
    conferir();
    total ??= resposta.total;
    if (!Number.isSafeInteger(total) || total < 0 || resposta.total !== total ||
        resposta.page !== page || !Number.isSafeInteger(resposta.pageSize) || resposta.pageSize <= 0 ||
        resposta.itens.length > resposta.pageSize || (resposta.itens.length === 0 && itens.length < total)) {
      throw new Error("A lista de obras mudou durante o carregamento. Tente novamente.");
    }
    for (const obra of resposta.itens) {
      if (!Number.isSafeInteger(obra.id) || ids.has(obra.id)) throw new Error("A paginação retornou obras repetidas. Tente novamente.");
      ids.add(obra.id);
      itens.push(obra);
    }
    if (itens.length > total) throw new Error("A lista de obras está incompleta ou inconsistente.");
    progresso(itens.length, total);
    if (itens.length === total) return { page: 1, pageSize: itens.length, total, itens };
  }
}

export function useObrasKanban() {
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const [progresso, setProgresso] = useState({ sessao, carregadas: 0, total: 0 });
  const consulta = useQuery({
    queryKey: ["obras", "kanbanIntegral", sessao],
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => carregarPaginasObras(
      page => listarObras({ page, pageSize: 200 }, { sessao, signal }),
      () => { signal.throwIfAborted(); exigirSessaoOperacional(sessao); },
      (carregadas, total) => setProgresso({ sessao, carregadas, total }),
    ),
  });
  return { ...consulta, progresso: progresso.sessao === sessao ? progresso : { carregadas: 0, total: 0 } };
}
