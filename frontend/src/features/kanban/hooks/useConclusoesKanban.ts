import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useIsFetching, useIsMutating, useQuery } from "@tanstack/react-query";
import { assinarSessaoOperacional, capturarSessaoOperacional, exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { assinarConclusoes, invalidarConclusoes, revisaoConclusoes } from "@/shared/lib/invalidacaoConclusoes";
import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import type { ObraKanbanCard } from "../types/kanban";
import type { EvidenciaConclusao } from "../lib/conclusaoObra";
import { consultarConclusao } from "../services/conclusoes";

const VAZIO: ReadonlyMap<number, string> = new Map();
export function useConclusoesKanban(obras: ObraKanbanCard[]) {
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const revisao = useSyncExternalStore(assinarConclusoes, revisaoConclusoes);
  const { epoch } = useModoDisplay();
  const mutando = useIsMutating({ mutationKey: ["obras"] }) > 0;
  const atualizando = useIsFetching({ queryKey: ["obras"] }) > 0;
  const candidatas = obras
    .filter(obra => obra.status === "Concluido" && obra.subStatusPosObra == null)
    .map(obra => obra.id)
    .sort((a, b) => a - b);
  useEffect(() => { invalidarConclusoes(); }, [obras]);
  useEffect(() => {
    const visivel = () => { if (document.visibilityState === "visible") invalidarConclusoes(); };
    window.addEventListener("focus", invalidarConclusoes);
    window.addEventListener("pageshow", invalidarConclusoes);
    document.addEventListener("visibilitychange", visivel);
    return () => {
      window.removeEventListener("focus", invalidarConclusoes);
      window.removeEventListener("pageshow", invalidarConclusoes);
      document.removeEventListener("visibilitychange", visivel);
    };
  }, []);
  const consulta = useQuery({
    queryKey: ["kanbanConclusoes", sessao, epoch, revisao, candidatas],
    enabled: candidatas.length > 0 && !mutando && !atualizando,
    gcTime: 0, staleTime: Infinity, retry: false, structuralSharing: false,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const resultados = await Promise.all(candidatas.map(async id => {
        let evidencia: EvidenciaConclusao;
        try { evidencia = await consultarConclusao(id, sessao, signal); }
        catch { evidencia = { estado: "indisponivel" }; }
        return { id, evidencia };
      }));
      exigirSessaoOperacional(sessao);
      signal.throwIfAborted();
      return { catalogo: obras, resultados };
    },
  });
  const atuais = !mutando && !atualizando && !consulta.isFetching && consulta.data?.catalogo === obras;
  const resumo = useMemo(() => {
    if (!atuais) return { conclusoes: VAZIO, falhas: false };
    const conclusoes = new Map<number, string>();
    let falhas = false;
    for (const { id, evidencia } of consulta.data!.resultados) {
      if (evidencia.estado === "confirmada") conclusoes.set(id, evidencia.dataCivil);
      else falhas = true;
    }
    return { conclusoes, falhas };
  }, [atuais, consulta.data]);
  return { ...resumo, falhas: resumo.falhas || consulta.isError, tentarNovamente: invalidarConclusoes };
}
