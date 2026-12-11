import { assinarResumoMateriais, invalidarConsultasMateriais } from "@/shared/lib/invalidacaoMateriais";
import { ResumoMateriaisGeracao } from "./resumoMateriaisGeracao";
import { useMemo, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMateriaisObras } from "@/features/materiais/hooks/useMateriaisObras";
import type { Material } from "@/shared/types/materiais";
import { calcularStatusGargalo } from "@/features/kanban/components/kanbanUtils";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";

import type { ResumoMaterialKanban } from "@/features/kanban/types/kanban";

export function useMateriaisKanban(visiveis: number[], candidatos: number[] | null) {
  const client = useQueryClient();
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const chaveCandidatos = candidatos?.join(',') ?? '';
  const geracao = useMemo(() => new ResumoMateriaisGeracao(chaveCandidatos ? chaveCandidatos.split(',').map(Number) : [], sessao), [chaveCandidatos, sessao]);
  const fonte = useMemo(() => criarFonteMateriais(client, sessao, visiveis, geracao), [client, sessao, visiveis, geracao]);
  const atualizado = useSyncExternalStore(fonte.subscribe, fonte.snapshot);
  const demanda = useMemo(() => [...new Set([...visiveis, ...(candidatos ?? [])])], [visiveis, candidatos]);
  const estado = useMemo(() => {
    const resumo = new Map<number, ResumoMaterialKanban>();
    // Concluir o lote em voo evita cancelar leituras continuamente durante a rolagem.
    const ativos = [...atualizado.consultas].filter(([, q]) => q?.fetchStatus === 'fetching').map(([id]) => id).slice(0, 4);
    // Badges já conhecidos devem aparecer junto do card, antes de reportar a janela.
    for (const [id, q] of atualizado.consultas) {
      if (q?.data && q.status !== 'error' && !q.isInvalidated && atualizado.agora - q.dataUpdatedAt < 5 * 60_000) {
        resumo.set(id, { estado: 'pronto', status: calcularStatusGargalo(q.data) });
      }
    }
    let prontas = 0, falhas = 0;
    for (const id of demanda) {
      const query = atualizado.consultas.get(id);
      const persistido = atualizado.resumos.get(id);
      const erro = persistido ? persistido.estado === 'erro' : query?.status === 'error';
      const pronto = persistido ? persistido.estado === 'pronto' : query?.data !== undefined && !erro && !query.isInvalidated && atualizado.agora - query.dataUpdatedAt < 5 * 60_000;
      resumo.set(id, persistido ?? { estado: erro ? 'erro' : pronto ? 'pronto' : 'pendente', status: pronto && query?.data ? calcularStatusGargalo(query.data) : undefined });
      if (pronto) prontas++;
      else if (erro) falhas++;
      else if (ativos.length < 4 && !ativos.includes(id)) ativos.push(id);
    }
    return { resumo, mapaMateriais: atualizado.mapaVisiveis, ativos, prontas, falhas, total: demanda.length };
    // O cache notifica somente mudanças de materiais; o restante do quadro não alimenta a fila.
  }, [demanda, atualizado]);
  useMateriaisObras(estado.ativos);
  const tentarNovamente = () => fonte.repetirErros(demanda);
  return { mapaMateriais: estado.mapaMateriais, resumo: estado.resumo, erroMateriais: estado.falhas > 0,
    pendentes: estado.total - estado.prontas - estado.falhas, total: estado.total, tentarNovamente };
}

export function criarFonteMateriais(client: ReturnType<typeof useQueryClient>, sessao: number, visiveis: number[], geracao: ResumoMateriaisGeracao) {
  type Estado = ReturnType<typeof client.getQueryState<Material[]>>;
  const consultas = new Map<number, Estado>();
  const ler = (query: { queryKey: readonly unknown[]; state: unknown }) => {
    if (query.queryKey[0] === 'materiais' && query.queryKey[2] === sessao && typeof query.queryKey[1] === 'number') consultas.set(query.queryKey[1], query.state as Estado);
  };
  client.getQueryCache().getAll().forEach(query => {
    ler(query);
    const chave = query.queryKey;
    const q = query.state;
    if (geracao.cacheInicialAplicado || chave[0] !== 'materiais' || chave[2] !== sessao) return;
    const id = Number(chave[1]);
    if (q.isInvalidated) geracao.registrar(id, 'pendente');
    else if (q.status === 'error') geracao.registrar(id, 'erro');
    else if (q.data !== undefined && Date.now() - q.dataUpdatedAt < 5 * 60_000) geracao.registrar(id, 'pronto', calcularStatusGargalo(q.data as Material[]));
  });
  geracao.cacheInicialAplicado = true;
  let mapaVisiveis = new Map<number, Material[]>();
  const atualizarMapa = (agora: number) => {
    const proximo = new Map<number, Material[]>();
    for (const id of visiveis) {
      const q = consultas.get(id);
      if (q?.data && q.status !== 'error' && !q.isInvalidated && agora - q.dataUpdatedAt < 5 * 60_000) proximo.set(id, q.data);
    }
    if (proximo.size !== mapaVisiveis.size || [...proximo].some(([id, data]) => mapaVisiveis.get(id) !== data)) mapaVisiveis = proximo;
  };
  atualizarMapa(Date.now());
  let snapshot = { versao: 0, agora: Date.now(), consultas, mapaVisiveis, resumos: new Map(geracao.resumos) };
  let solicitarPublicacao = () => {};
  return {
    snapshot: () => snapshot,
    repetirErros: (ids: number[]) => {
      for (const id of ids) {
        const key = ['materiais', id, sessao];
        if (client.getQueryState(key)?.status === 'error' || geracao.resumos.get(id)?.estado === 'erro') {
          geracao.registrar(id, 'pendente'); client.removeQueries({ queryKey: key, exact: true });
        }
      }
      solicitarPublicacao();
    },
    subscribe: (avisar: () => void) => {
      let agendado = false, encerrado = false;
      const publicar = () => {
        if (agendado || encerrado) return;
        agendado = true;
        queueMicrotask(() => {
          agendado = false; if (encerrado) return;
          const agora = Date.now(); atualizarMapa(agora);
          snapshot = { versao: snapshot.versao + 1, agora, consultas, mapaVisiveis, resumos: new Map(geracao.resumos) }; avisar();
        });
      };
      solicitarPublicacao = publicar;
      const desassinarResumo = assinarResumoMateriais(() => { geracao.invalidarTudo(); publicar(); });
      const desassinar = client.getQueryCache().subscribe(evento => {
        const chave = evento.query.queryKey as readonly unknown[];
        if (chave[0] === 'materiais' && evento.type === 'updated' && evento.action.type === 'invalidate' && (chave[2] == null || chave[2] === sessao)) {
          geracao.registrar(Number(chave[1]), 'pendente'); publicar();
        }
        if (chave[0] === 'materiais' && chave[2] === sessao && (evento.type === 'updated' || evento.type === 'removed')) {
          const id = Number(chave[1]);
          if (evento.type === 'removed') consultas.delete(id);
          else {
            ler(evento.query);
            if (evento.action.type === 'invalidate') geracao.registrar(id, 'pendente');
            else if (evento.action.type === 'error') geracao.registrar(id, 'erro');
            else if (evento.action.type === 'success') geracao.registrar(id, 'pronto', calcularStatusGargalo(evento.query.state.data as Material[]));
          }
          publicar();
        }
      });
      const retomar = () => {
        if (geracao.revalidarRetomada()) void invalidarConsultasMateriais(client);
        publicar();
      };
      const visivel = () => { if (document.visibilityState === 'visible') retomar(); };
      const reconectar = () => { void invalidarConsultasMateriais(client); publicar(); };
      window.addEventListener('focus', retomar);
      window.addEventListener('online', reconectar);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visivel);
      return () => { encerrado = true; if (solicitarPublicacao === publicar) solicitarPublicacao = () => {}; desassinar(); desassinarResumo(); window.removeEventListener('focus', retomar); window.removeEventListener('online', reconectar); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visivel); };
    },
  };
}
