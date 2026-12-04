import { useSyncExternalStore } from 'react';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import {
  assinarSessaoOperacional,
  capturarSessaoOperacional,
  deveExibirErroLocal,
  exigirSessaoOperacional,
} from '@/shared/lib/sessaoOperacao';
import { consultarDisponibilidade, consultarOcupacao } from '../services/equipeTemporal';
import type { AlteracaoEquipeTemporal } from '@/shared/types/equipeTemporal';
import { mensagemCronograma } from '../lib/mensagemConflito';
import { useEscritasCronograma } from './useEscritasCronograma';

export function useSessaoCronograma() {
  return useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional, capturarSessaoOperacional);
}

export function useDisponibilidade(inicio: string, fim: string, habilitada: boolean) {
  const sessao = useSessaoCronograma();
  return useQuery({
    queryKey: ['disponibilidade', sessao, inicio, fim],
    enabled: habilitada,
    queryFn: async ({ signal }) => {
      exigirSessaoOperacional(sessao);
      return consultarDisponibilidade(inicio, fim, sessao, signal);
    },
    staleTime: 0,
    retry: false,
  });
}

export function useOcupacao(inicio: string, fim: string, habilitada: boolean) {
  const sessao = useSessaoCronograma();
  return useQuery({
    queryKey: ['ocupacao', sessao, inicio, fim],
    enabled: habilitada,
    queryFn: async ({ signal }) => {
      exigirSessaoOperacional(sessao);
      return consultarOcupacao(inicio, fim, sessao, signal);
    },
    staleTime: 0,
    retry: false,
  });
}

export function mensagemEquipe(erro: unknown, cliente: QueryClient): string {
  return mensagemCronograma(erro, cliente, 'Não foi possível confirmar a alteração. Consulte os dados antes de tentar novamente.');
}

export function useAlterarEquipeTemporal(id: number, podeEditar: () => boolean) {
  const escritas = useEscritasCronograma();

  async function salvar(alteracao: AlteracaoEquipeTemporal) {
    if (escritas.bloqueado || !podeEditar()) return false;
    try {
      return await escritas.alterarEquipe(id, alteracao);
    } catch (erro) {
      if (!deveExibirErroLocal(erro)) return false;
      throw erro;
    }
  }

  return {
    salvar,
    incerta: escritas.emRecuperacao,
    isPending: escritas.bloqueado,
    reconciliar: escritas.reconciliar,
  };
}
