import type { QueryClient } from '@tanstack/react-query';
import type { VariaveisSessao } from '@/shared/types/autorizacao';
import { EVENTO_CENARIO } from '@/shared/api/mock/core/estadoCenario';

/** Apenas a própria escrita local, já coberta pelo hook, pode dispensar o refetch geral. */
export function invalidacaoLocalCoberta(cliente: QueryClient, evento: Event | undefined, anterior: number, atual: number): boolean {
  if (atual !== anterior + 1 || evento?.type !== EVENTO_CENARIO || !(evento instanceof CustomEvent)) return false;
  const id = (evento.detail as { obraMovidaId?: unknown } | undefined)?.obraMovidaId;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) return false;
  return cliente.getMutationCache().findAll({ mutationKey: ['obras', 'mover'], exact: true, status: 'pending' }).some(mutacao => {
    const variaveis = mutacao.state.variables as VariaveisSessao<{ cardId?: unknown }> | undefined;
    return variaveis?.dados != null && Number(variaveis.dados.cardId) === id;
  });
}
