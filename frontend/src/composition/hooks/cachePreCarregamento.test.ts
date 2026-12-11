import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { limitarPreCarregamento, preCarregarConsulta } from './cachePreCarregamento';

function pendente<T>() { let resolver!: (dado: T) => void; return { promise: new Promise<T>(r => { resolver = r; }), resolver: (dado: T) => resolver(dado) }; }
const clienteNovo = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

describe('cache compartilhado do pré-carregamento', () => {
  it('reutiliza o cache fresco e a requisição em voo ao abrir o observer normal', async () => {
    const cliente = clienteNovo(), resposta = pendente<number>();
    const queryFn = vi.fn(() => resposta.promise), opcoes = { queryKey: ['obra', 1], queryFn, staleTime: 60000 };
    const prefetch = preCarregarConsulta(cliente, opcoes);
    const observer = new QueryObserver(cliente, opcoes), desassinar = observer.subscribe(() => {});
    resposta.resolver(3); await prefetch; expect(queryFn).toHaveBeenCalledTimes(1); expect(observer.getCurrentResult().data).toBe(3);
    desassinar(); await preCarregarConsulta(cliente, opcoes); expect(queryFn).toHaveBeenCalledTimes(1); cliente.clear();
  });

  it.each([false, true])('não publica sucesso de GET invalidado durante o voo; cache previamente invalidado=%s', async previamenteInvalidado => {
    const cliente = clienteNovo(), queryKey = ['obra', 1], resposta = pendente<string>();
    if (previamenteInvalidado) { cliente.setQueryData(queryKey, 'anterior'); await cliente.invalidateQueries({ queryKey }); }
    const prefetch = preCarregarConsulta(cliente, { queryKey, queryFn: () => resposta.promise, staleTime: 60000 });
    await cliente.invalidateQueries({ queryKey }); resposta.resolver('antigo'); await prefetch;
    expect(cliente.getQueryData(queryKey)).not.toBe('antigo'); expect(cliente.getQueryState(queryKey)?.status).toBe('error');
    expect(await cliente.fetchQuery({ queryKey, queryFn: async () => 'novo', staleTime: 60000 })).toBe('novo'); cliente.clear();
  });

  it('não modifica a consulta de um consumidor ativo', async () => {
    const cliente = clienteNovo(), opcoes = { queryKey: ['obra', 1], queryFn: async () => 'atual', staleTime: 60000 };
    await cliente.fetchQuery(opcoes); const observer = new QueryObserver(cliente, opcoes), desassinar = observer.subscribe(() => {});
    const especular = vi.fn(async () => 'especulativo'); await preCarregarConsulta(cliente, { ...opcoes, queryFn: especular });
    expect(especular).not.toHaveBeenCalled(); expect(cliente.getQueryData(opcoes.queryKey)).toBe('atual'); desassinar(); cliente.clear();
  });

  it('cobre invalidação entre o retorno do queryFn e a publicação interna', async () => {
    const cliente = clienteNovo(), queryKey = ['obra', 1], resposta = pendente<string>();
    const leitura = preCarregarConsulta(cliente, { queryKey, queryFn: () => resposta.promise, staleTime: 60000 });
    resposta.resolver('antigo'); queueMicrotask(() => { void cliente.invalidateQueries({ queryKey }); });
    await leitura; expect(cliente.getQueryData(queryKey)).not.toBe('antigo'); cliente.clear();
  });

  it('refaz a leitura se a gaveta adotar o GET que ficou obsoleto', async () => {
    const cliente = clienteNovo(), queryKey = ['obra', 1], resposta = pendente<string>();
    const leitura = preCarregarConsulta(cliente, { queryKey, queryFn: () => resposta.promise, staleTime: 60000 });
    const lerAtual = vi.fn(async () => 'novo');
    const observer = new QueryObserver(cliente, { queryKey, queryFn: lerAtual, staleTime: 60000 });
    const desassinar = observer.subscribe(() => {});
    const invalidacao = cliente.invalidateQueries({ queryKey }); resposta.resolver('antigo'); await leitura; await invalidacao;
    expect(lerAtual).toHaveBeenCalledTimes(1); expect(observer.getCurrentResult().data).toBe('novo');
    desassinar(); cliente.clear();
  });

  it('compartilha limite dois entre montagens e ignora trabalho enfileirado cancelado', async () => {
    const cliente = clienteNovo(), respostas = [pendente<void>(), pendente<void>()], ler = vi.fn(async () => {});
    const a = limitarPreCarregamento(cliente, () => respostas[0].promise, () => true);
    const b = limitarPreCarregamento(cliente, () => respostas[1].promise, () => true);
    let vigente = true; const c = limitarPreCarregamento(cliente, ler, () => vigente); vigente = false;
    respostas.forEach(r => r.resolver()); await Promise.all([a, b, c]); expect(ler).not.toHaveBeenCalled(); cliente.clear();
  });
});
