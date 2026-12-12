import { useCallback, useSyncExternalStore } from "react";
import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { QueryObserver, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  criarProgramacao,
  listarProgramacoes,
  reordenarProgramacao,
} from "@/features/cronograma/services/programacoes";
import { alterarEquipeTemporal } from "@/features/cronograma/services/equipeTemporal";
import { lerObrasResumoDoCache, mensagemCronograma } from "@/features/cronograma/lib/mensagemConflito";
import {
  criarCoordenadorEscritasCronograma,
  type CoordenadorEscritasCronograma,
  type EstadoEscritasCronograma,
} from "@/features/cronograma/lib/coordenadorEscritasCronograma";
import type { Programacao } from "@/shared/types/programacoes";
import {
  assinarSessaoOperacional,
  capturarSessaoOperacional,
  deveExibirErroLocal,
  exigirSessaoOperacional,
  sessaoOperacionalVigente,
} from "@/shared/lib/sessaoOperacao";

export interface OpcoesConsultaProgramacoesConfig {
  readonly staleTime?: number;
  readonly cancelavel?: boolean;
}

export function opcoesConsultaProgramacoes(
  sessao: number,
  staleTimeOuConfig: number | OpcoesConsultaProgramacoesConfig = 30000,
) {
  const config =
    typeof staleTimeOuConfig === "number"
      ? { staleTime: staleTimeOuConfig, cancelavel: staleTimeOuConfig === 0 }
      : { staleTime: 30000, cancelavel: false, ...staleTimeOuConfig };

  const staleTime = config.staleTime ?? 30000;
  const cancelavel = config.cancelavel ?? staleTime === 0;

  return {
    queryKey: ["programacoes", sessao] as const,
    queryFn: async (context?: { signal?: AbortSignal }): Promise<Programacao[]> => {
      exigirSessaoOperacional(sessao);
      const signal = cancelavel ? context?.signal : undefined;
      if (signal?.aborted) {
        throw new Error("Consulta de programações cancelada.");
      }
      const programacoes = await listarProgramacoes({ signal, sessao403: sessao });
      exigirSessaoOperacional(sessao);
      if (signal?.aborted) {
        throw new Error("Consulta de programações cancelada.");
      }
      return programacoes;
    },
    staleTime,
    ...(cancelavel ? { retry: false as const } : {}),
  };
}

export function opcoesConsultaReconciliacaoProgramacoes(sessao: number) {
  return opcoesConsultaProgramacoes(sessao, { staleTime: 0, cancelavel: true });
}

const coordenadores = new WeakMap<QueryClient, CoordenadorEscritasCronograma>();

export function obterCoordenadorEscritasCronograma(
  cliente: QueryClient,
): CoordenadorEscritasCronograma {
  let instancia = coordenadores.get(cliente);
  if (!instancia) {
    instancia = criarCoordenadorEscritasCronograma({
      cache: {
        lerProgramacoes: (sessao) =>
          cliente.getQueryData<Programacao[]>(["programacoes", sessao]),
        atualizarProgramacoes: (sessao, updater) => {
          cliente.setQueryData<Programacao[]>(["programacoes", sessao], updater);
        },
        cancelarConsulta: (sessao) =>
          cliente.cancelQueries({ queryKey: ["programacoes", sessao], exact: true }),
        buscarProgramacoesAutoritativas: async (sessao) => {
          const chaveExata = ["programacoes", sessao] as const;
          const observer = new QueryObserver(cliente, {
            queryKey: chaveExata,
            enabled: false,
          });
          const desinscrever = observer.subscribe(() => {});
          try {
            return await cliente.fetchQuery(opcoesConsultaReconciliacaoProgramacoes(sessao));
          } finally {
            desinscrever();
          }
        },
        invalidarRelacionadas: (chaves) => {
          for (const chave of chaves) {
            if (chave === "obras") void invalidarConsultasObras(cliente);
            else void cliente.invalidateQueries({ queryKey: [chave] });
          }
        },
        lerObrasResumo: () => lerObrasResumoDoCache(cliente),
      },
      sessao: {
        capturarSessao: capturarSessaoOperacional,
        sessaoVigente: sessaoOperacionalVigente,
      },
      servicos: {
        reordenar: (id, novaDataInicio, sessao) =>
          reordenarProgramacao(id, { novaDataInicio }, sessao),
        criar: async (payload, sessao) => {
          const criada = await criarProgramacao(payload, sessao);
          exigirSessaoOperacional(sessao);
          return criada;
        },
        alterarEquipe: (id, alteracao, sessao) => {
          exigirSessaoOperacional(sessao);
          return alterarEquipeTemporal(id, alteracao, sessao);
        },
      },
      feedback: {
        sucesso: (msg) => toast.success(msg),
        info: (msg) => toast.info(msg),
        aviso: (titulo, descricao) =>
          toast.warning(titulo, descricao ? { description: descricao } : undefined),
        erro: (erro, fallback) => {
          if (!deveExibirErroLocal(erro)) return;
          toast.error(mensagemCronograma(erro, cliente, fallback));
        },
      },
    });
    coordenadores.set(cliente, instancia);
  }
  return instancia;
}

export interface RetornoEscritasCronograma extends EstadoEscritasCronograma {
  readonly reagendar: CoordenadorEscritasCronograma["reagendar"];
  readonly programarObra: CoordenadorEscritasCronograma["programarObra"];
  readonly alterarEquipe: CoordenadorEscritasCronograma["alterarEquipe"];
  readonly reconciliar: CoordenadorEscritasCronograma["reconciliar"];
}

export function useEscritasCronograma(): RetornoEscritasCronograma {
  const cliente = useQueryClient();
  const coordenador = obterCoordenadorEscritasCronograma(cliente);

  const subscrever = useCallback(
    (ouvinte: () => void) => {
      const desinscreverCoordenador = coordenador.assinar(ouvinte);
      const desinscreverSessao = assinarSessaoOperacional(() => {
        coordenador.sincronizarSessao();
        ouvinte();
      });
      return () => {
        desinscreverCoordenador();
        desinscreverSessao();
      };
    },
    [coordenador],
  );

  const obterSnapshot = useCallback(() => coordenador.lerEstado(), [coordenador]);
  const estado = useSyncExternalStore(subscrever, obterSnapshot, obterSnapshot);

  return {
    ...estado,
    reagendar: coordenador.reagendar,
    programarObra: coordenador.programarObra,
    alterarEquipe: coordenador.alterarEquipe,
    reconciliar: coordenador.reconciliar,
  };
}
