import { useCallback, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listarObras } from "@/features/obras/services/obras";
import type { ListaObras } from "@/shared/types/obras";
import { cederAoNavegador } from "@/shared/lib/cederAoNavegador";
import { assinarSessaoOperacional, capturarSessaoOperacional, exigirSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";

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
    // oxlint-disable-next-line no-await-in-loop
    await cederAoNavegador();
  }
}

export function useCatalogoOperacionalObras(destino: "kanban" | "cronograma") {
  const cliente = useQueryClient();
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const [progresso, setProgresso] = useState({ sessao, carregadas: 0, total: 0 });
  const podeUsar = useCallback((obraId?: number) => {
    if (!sessaoOperacionalVigente(sessao)) return false;
    const atual = cliente.getQueryState<ListaObras>(["obras", destino === "kanban" ? "kanbanIntegral" : "cronogramaIntegral", sessao]);
    if (!atual?.data || atual.status !== "success" || atual.isInvalidated || atual.fetchStatus !== "idle") return false;
    if (obraId === undefined) return true;
    const obra = atual.data.itens.find(o => o.id === obraId);
    return Boolean(obra && ["Separado", "EmAndamento", "Assistencia"].includes(obra.status) && (obra.quantidadePaineis ?? 0) > 0);
  }, [cliente, destino, sessao]);
  const consulta = useQuery({
    queryKey: ["obras", destino === "kanban" ? "kanbanIntegral" : "cronogramaIntegral", sessao],
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) => carregarPaginasObras(
      page => listarObras({ page, pageSize: destino === "kanban" ? 200 : 1000 }, { sessao, signal }),
      () => { signal.throwIfAborted(); exigirSessaoOperacional(sessao); },
      (carregadas, total) => setProgresso({ sessao, carregadas, total }),
    ),
  });
  return { ...consulta, podeUsar, progresso: progresso.sessao === sessao ? progresso : { carregadas: 0, total: 0 } };
}
