import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  assinarSessaoOperacional,
  capturarSessaoOperacional,
} from "@/shared/lib/sessaoOperacao";
import type { ConfirmacaoReagendamento } from "../lib/coordenadorEscritasCronograma";
import type {
  ReordenarProgramacaoResposta,
} from "@/shared/types/programacoes";
import {
  opcoesConsultaProgramacoes,
  useEscritasCronograma,
} from "./useEscritasCronograma";

export interface ReordenarVariaveis {
  id: number;
  novaDataInicio: string;
  confirmacao?: ConfirmacaoReagendamento;
}

export function useProgramacoes() {
  const sessao = useSyncExternalStore(
    assinarSessaoOperacional,
    capturarSessaoOperacional,
    capturarSessaoOperacional,
  );
  return useQuery(opcoesConsultaProgramacoes(sessao));
}

export function useReordenarProgramacao() {
  const escritas = useEscritasCronograma();

  const mutate = (variaveis: ReordenarVariaveis): void => {
    void escritas.reagendar(variaveis.id, variaveis.novaDataInicio, variaveis.confirmacao).catch(() => {
      // Erro já tratado e notificado pelo coordenador de escritas
    });
  };

  const mutateAsync = (
    variaveis: ReordenarVariaveis,
  ): Promise<ReordenarProgramacaoResposta | null> =>
    escritas.reagendar(variaveis.id, variaveis.novaDataInicio, variaveis.confirmacao);

  return {
    mutate,
    mutateAsync,
    isPending: escritas.bloqueado,
    fase: escritas.fase,
    aviso: escritas.aviso,
    bloqueado: escritas.bloqueado,
    recuperar: escritas.reconciliar,
  };
}
