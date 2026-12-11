import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { invalidacaoLocalCoberta } from './invalidacaoDemonstracao';

vi.mock('@/shared/api/mock/core/estadoCenario', () => ({ EVENTO_CENARIO: 'demonstracao:alterada' }));

function preparar(variables: unknown = { dados: { cardId: '42' }, sessao: 1 }, mutationKey = ['obras', 'mover']) {
  const cliente = new QueryClient();
  const mutacao = cliente.getMutationCache().build(cliente, { mutationKey }, {
    context: undefined, data: undefined, error: null, failureCount: 0, failureReason: null,
    isPaused: false, status: 'pending', submittedAt: 1, variables,
  });
  const evento = new CustomEvent('demonstracao:alterada', { detail: { obraMovidaId: 42 } });
  return { cliente, mutacao, evento };
}

describe('invalidação de demonstração após movimento', () => {
  it('dispensa apenas o refetch duplicado da mesma escrita local pendente', () => {
    const { cliente, evento } = preparar();
    expect(invalidacaoLocalCoberta(cliente, evento, 10, 11)).toBe(true);
  });

  it.each([
    [{ dados: { cardId: 43 }, sessao: 1 }, ['obras', 'mover']],
    [{ cardId: 42 }, ['obras', 'mover']],
    [{ dados: { cardId: 42 }, sessao: 1 }, ['obras']],
    [{ dados: { cardId: 42 }, sessao: 1 }, ['obras', 'editar']],
  ])('mantém a invalidação sem a mutação exata correspondente (%j)', (variaveis, chave) => {
    const { cliente, evento } = preparar(variaveis, chave);
    expect(invalidacaoLocalCoberta(cliente, evento, 10, 11)).toBe(false);
  });

  it('mantém a invalidação de outras abas, foco e revisões acumuladas', () => {
    const { cliente, evento } = preparar();
    for (const recebido of [undefined, new Event('storage'), new Event('focus'), new Event('demonstracao:alterada')]) {
      expect(invalidacaoLocalCoberta(cliente, recebido, 10, 11)).toBe(false);
    }
    expect(invalidacaoLocalCoberta(cliente, evento, 10, 12)).toBe(false);
  });

  it.each([undefined, null, 0, -1, 1.5, '42', Number.MAX_SAFE_INTEGER + 1])('rejeita metadados inválidos: %s', obraMovidaId => {
    const { cliente } = preparar();
    const evento = new CustomEvent('demonstracao:alterada', { detail: { obraMovidaId } });
    expect(invalidacaoLocalCoberta(cliente, evento, 10, 11)).toBe(false);
  });

  it('não dispensa atualização quando não há mais mutação pendente', () => {
    const { cliente, mutacao, evento } = preparar();
    cliente.getMutationCache().remove(mutacao);
    expect(invalidacaoLocalCoberta(cliente, evento, 10, 11)).toBe(false);
  });
});
