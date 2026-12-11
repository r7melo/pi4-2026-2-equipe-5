import { CiclosConclusoes } from "../lib/ciclosConclusoes";
import { capturarProvasConclusoes, lerProvaConclusao, projetarProvasConclusoes, type CandidataConclusao, type ProvaConclusao } from "../lib/provasConclusoes";
import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useIsFetching, useIsMutating, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { assinarSessaoOperacional, capturarSessaoOperacional, exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import { assinarConclusoes, invalidarConclusoes, revisaoConclusaoObra, revisaoConclusoes } from "@/shared/lib/invalidacaoConclusoes";
import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import type { ObraKanbanCard } from "../types/kanban";
import { consultarConclusao } from "../services/conclusoes";

export function useConclusoesKanban(obras: ObraKanbanCard[]) {
  const client = useQueryClient();
  const [retomada, setRetomada] = useState(0);
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const ciclos = useMemo(() => new CiclosConclusoes(sessao), [sessao]);
  const versaoCiclo = useSyncExternalStore(ciclos.subscribe, ciclos.snapshot);
  useLayoutEffect(() => { ciclos.atualizar(obras, id => {
    invalidarConclusoes(id);
    client.removeQueries({ queryKey: ['kanbanConclusao', sessao, id], exact: true });
  }); }, [ciclos, obras, client, sessao]);
  const revisao = useSyncExternalStore(assinarConclusoes, revisaoConclusoes);
  const { epoch } = useModoDisplay();
  const suspenso = useIsMutating({ mutationKey: ['obras'] }) + useIsFetching({ queryKey: ['obras'] }) > 0;
  const assinatura = useMemo(() => JSON.stringify(obras.filter(o => o.status === 'Concluido' && o.subStatusPosObra == null)
    .map(o => [o.id, o.dataFimReal ?? '']).sort((a, b) => Number(a[0]) - Number(b[0]))), [obras]);
  const candidatas = useMemo(() => JSON.parse(assinatura) as CandidataConclusao[], [assinatura]);
  const geracao = `${sessao}/${epoch}/${revisao}/${versaoCiclo}/${assinatura}/${retomada}`;
  const fonte = useMemo(() => obterFonteConclusoes(client, sessao), [client, sessao]);
  const estado = useSyncExternalStore(fonte.subscribe, fonte.snapshot);
  const projetado = useMemo(() => ({ geracao, ...projetarProvasConclusoes(client, sessao, candidatas, estado.provas) }),
    [client, sessao, candidatas, estado.provas, geracao]);
  useEffect(() => {
    if (suspenso) return;
    const controller = new AbortController();
    const provas = new Map<number, ProvaConclusao>();
    const anteriores = fonte.snapshot().provas;
    let indice = 0, falhas = false, finalizado = false;
    const pendentes = candidatas.filter(([id, ciclo]) => {
      const prova = lerProvaConclusao(client, sessao, id, ciclo, anteriores);
      if (!prova) return true;
      provas.set(id, prova);
      if (prova.evidencia.estado !== 'confirmada') falhas = true;
      return false;
    });
    const publicar = () => {
      if (controller.signal.aborted) return;
      finalizado = true;
      // Sucessos em lote: não esconder uma obra por resposta e fazer a coluna andar.
      fonte.publicar({ geracao, provas, falhas });
    };
    const registrarFalha = (id: number) => {
      falhas = true;
      // Uma falha não espera o lote: a obra incerta deve reaparecer imediatamente.
      const publicadas = new Map(fonte.snapshot().provas);
      publicadas.delete(id);
      fonte.publicar({ geracao, provas: publicadas, falhas: true });
    };
    let ativos = Math.min(4, pendentes.length);
    const trabalhar = async () => {
      try {
        while (indice < pendentes.length && !controller.signal.aborted) {
          // oxlint-disable-next-line no-await-in-loop -- ceder ao navegador entre consultas da fila
          await new Promise<void>(resolve => setTimeout(resolve, 0));
          if (controller.signal.aborted || indice >= pendentes.length) return;
          const [id, ciclo] = pendentes[indice++], revisaoDaObra = revisaoConclusaoObra(id);
          const key = ['kanbanConclusao', sessao, id];
          try {
            exigirSessaoOperacional(sessao);
            // oxlint-disable-next-line no-await-in-loop -- uma prova não pode reutilizar a leitura de outra geração
            if (client.getQueryState(key)?.fetchStatus === 'fetching') await client.cancelQueries({ queryKey: key, exact: true });
            const anterior = client.getQueryData<ProvaConclusao>(key);
            // oxlint-disable-next-line no-await-in-loop -- descartar a prova de outro ciclo/revisão antes da leitura
            if (anterior && (anterior.revisao !== revisaoDaObra || anterior.assinatura !== ciclo)) await client.invalidateQueries({ queryKey: key, exact: true, refetchType: 'none' });
            // oxlint-disable-next-line no-await-in-loop -- cada worker admite uma obra por vez
            const prova = await client.fetchQuery({ queryKey: key, staleTime: 5 * 60_000, gcTime: 10 * 60_000, retry: false,
              queryFn: async ({ signal }) => ({ revisao: revisaoDaObra, assinatura: ciclo,
                evidencia: await consultarConclusao(id, sessao, AbortSignal.any([signal, controller.signal])), verificadaEm: Date.now() }) });
            exigirSessaoOperacional(sessao);
            if (controller.signal.aborted) return;
            if (prova.revisao !== revisaoConclusaoObra(id) || prova.assinatura !== ciclo) { falhas = true; continue; }
            provas.set(id, client.getQueryData<ProvaConclusao>(key) ?? prova);
            if (prova.evidencia.estado !== 'confirmada') registrarFalha(id);
          } catch { if (controller.signal.aborted) return; registrarFalha(id); }
        }
      } finally { if (--ativos === 0) publicar(); }
    };
    if (ativos === 0) publicar();
    else for (let i = 0; i < ativos; i++) void trabalhar();
    const retomar = () => {
      if (finalizado && document.visibilityState !== 'hidden' && candidatas.some(([id]) => {
        const prova = fonte.snapshot().provas.get(id);
        return prova && Date.now() - prova.verificadaEm >= 5 * 60_000;
      })) setRetomada(v => v + 1);
    };
    window.addEventListener('focus', retomar);
    document.addEventListener('visibilitychange', retomar);
    return () => { controller.abort(); window.removeEventListener('focus', retomar); document.removeEventListener('visibilitychange', retomar); };
  }, [client, candidatas, fonte, geracao, sessao, suspenso]);
  return { conclusoes: projetado.conclusoes,
    falhas: !suspenso && (projetado.falhas || (estado.geracao === geracao && estado.falhas)), tentarNovamente: () => invalidarConclusoes() };
}

function criarFonteConclusoes(provas: Map<number, ProvaConclusao>) {
  let snapshot = { geracao: '', provas, falhas: false };
  const assinantes = new Set<() => void>();
  return { snapshot: () => snapshot, subscribe: (fn: () => void) => { assinantes.add(fn); return () => { assinantes.delete(fn); }; },
    publicar: (valor: typeof snapshot) => {
      if (snapshot.geracao === valor.geracao && snapshot.falhas === valor.falhas && snapshot.provas.size === valor.provas.size && [...valor.provas].every(([id, prova]) => snapshot.provas.get(id) === prova)) return;
      snapshot = valor; assinantes.forEach(fn => fn());
    } };
}
// Sobrevive ao retorno à rota e ao GC dos queries; troca de sessão substitui o registro.
const fontes = new WeakMap<QueryClient, { sessao: number; fonte: ReturnType<typeof criarFonteConclusoes> }>();
function obterFonteConclusoes(client: QueryClient, sessao: number) {
  const atual = fontes.get(client);
  if (atual?.sessao === sessao) return atual.fonte;
  const fonte = criarFonteConclusoes(capturarProvasConclusoes(client, sessao));
  fontes.set(client, { sessao, fonte }); return fonte;
}
