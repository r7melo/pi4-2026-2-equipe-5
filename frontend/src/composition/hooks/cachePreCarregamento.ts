import { hashKey, type FetchQueryOptions, type QueryClient, type QueryKey } from '@tanstack/react-query';

export async function preCarregarConsulta<T, K extends QueryKey>(cliente: QueryClient, opcoes: FetchQueryOptions<T, Error, T, K>) {
  const ler = opcoes.queryFn;
  if (typeof ler !== 'function') return;
  const existente = cliente.getQueryCache().find({ queryKey: opcoes.queryKey, exact: true });
  if (existente && (existente.getObserversCount() > 0 || existente.state.fetchStatus !== 'idle')) return;
  // Uma invalidação já pendente precisa de uma consulta nova, capaz de observar a próxima invalidação.
  if (existente?.state.isInvalidated) cliente.removeQueries({ queryKey: opcoes.queryKey, exact: true });
  let invalidada = false;
  const hash = hashKey(opcoes.queryKey);
  const desassinar = cliente.getQueryCache().subscribe(evento => {
    if (evento.type === 'updated' && evento.query.queryHash === hash && evento.action.type === 'invalidate') invalidada = true;
  });
  try {
    await cliente.prefetchQuery({ ...opcoes, retry: false, queryFn: async contexto => {
      const resultado = await ler(contexto);
      // Uma escrita ou evento remoto durante o GET exige nova leitura, não um cache recém-validado antigo.
      if (invalidada) throw new Error('Os dados mudaram durante o pré-carregamento.');
      return resultado;
    } });
  } finally { desassinar(); }
  // Inclui a janela entre o retorno do queryFn e a publicação interna do QueryClient.
  if (invalidada) {
    const consulta = cliente.getQueryCache().find({ queryKey: opcoes.queryKey, exact: true });
    if (consulta && consulta.getObserversCount() > 0) await cliente.invalidateQueries({ queryKey: opcoes.queryKey, exact: true });
    else if (consulta?.state.status === 'success') cliente.removeQueries({ queryKey: opcoes.queryKey, exact: true });
  }
}

/** Orçamento por QueryClient, inclusive quando a rota volta antes de um GET terminar. */
const limites = new WeakMap<QueryClient, ReturnType<typeof criarLimite>>();
function criarLimite() {
  let ativas = 0;
  const fila: Array<() => void> = [];
  function drenar() { while (fila.length) { if (ativas >= 2) break; fila.shift()!(); } }
  return (ler: () => Promise<void>, vigente: () => boolean) => new Promise<void>((resolve, reject) => {
    fila.push(() => {
      if (!vigente()) { resolve(); return; }
      ativas++;
      void Promise.resolve().then(ler).then(resolve, reject).finally(() => { ativas--; drenar(); });
    });
    drenar();
  });
}
export function limitarPreCarregamento(cliente: QueryClient, ler: () => Promise<void>, vigente: () => boolean) {
  let limite = limites.get(cliente);
  if (!limite) { limite = criarLimite(); limites.set(cliente, limite); }
  return limite(ler, vigente);
}
