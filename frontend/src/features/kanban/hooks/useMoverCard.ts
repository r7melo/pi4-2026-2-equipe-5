import { invalidarConclusoes } from "@/shared/lib/invalidacaoConclusoes";
import { useLayoutEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMutacaoSessao as useMutation } from "@/shared/hooks/useMutacaoSessao";
import { deveExibirErroLocal, exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";

import { useModoDisplay } from "@/shared/contexts/ModoDisplayContext";
import { toast } from "sonner";
import { moverStatusObra } from "../services/kanban";
import type { ListaObrasKanban } from "../types/kanban";
import type { StatusObra, SubStatusPosObra } from "@/shared/constants/kanbanStatus";

interface MoverCardVariables {
  cardId: number | string;
  novoStatus: StatusObra;
  subStatusPosObra?: SubStatusPosObra | null;
  observacao?: string;
  epochInicio?: number;
}

export function useMoverCard() {
  const queryClient = useQueryClient();
  const { lerEpoch, podeInteragir } = useModoDisplay();
  const montadoRef = useRef(true);
  useLayoutEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  const moverMutation = useMutation({
    mutationKey: ["obras"],
    mutationFn: async ({ cardId, novoStatus, subStatusPosObra, observacao }: MoverCardVariables, sessao) => {
      return moverStatusObra(Number(cardId), novoStatus, observacao, sessao, subStatusPosObra);
    },
    onMutate: async ({ cardId, novoStatus, subStatusPosObra, epochInicio }, _contexto, sessao) => {
      invalidarConclusoes();
      const epochOperacao = epochInicio ?? lerEpoch();
      // Cancela queries ativas para evitar sobrescrever a atualização otimista
      await queryClient.cancelQueries({ queryKey: ["obras"] });
      exigirSessaoOperacional(sessao);

      // Snapshot do estado anterior para permitir rollback perfeito
      const previousObras = queryClient.getQueryData<ListaObrasKanban>(["obras"]);

      // Atualiza o cache otimisticamente
      if (previousObras) {
        queryClient.setQueryData<ListaObrasKanban>(["obras"], {
          ...previousObras,
          itens: previousObras.itens.map((obra) =>
            String(obra.id) === String(cardId)
              ? { ...obra, status: novoStatus, subStatusPosObra: subStatusPosObra ?? null }
              : obra
          ),
        });
      }

      return { previousObras, epochOperacao };
    },
    onError: (err, variables, context) => {
      // Rollback caso a mutação falhe no backend
      if (context?.previousObras) {
        queryClient.setQueryData(["obras"], context.previousObras);
      }
      console.error("Falha ao mover card:", err);
      if (!deveExibirErroLocal(err)) return;
      invalidarConclusoes();
      const epochOperacao = context?.epochOperacao ?? variables.epochInicio;
      toast.error("Falha ao mover o card. A posição foi restaurada.", {
        action: epochOperacao !== undefined && montadoRef.current && podeInteragir(epochOperacao) ? {
          label: "Tentar novamente",
          onClick: () => {
            if (!montadoRef.current || !podeInteragir(epochOperacao)) return;
            moverMutation.mutate({ ...variables, epochInicio: epochOperacao });
          },
        } : undefined,
      });
    },
    onSettled: (data) => {
      invalidarConclusoes();
      // Revalida tanto obras quanto programações (sincronização Kanban <-> Gantt RF-10)
      void queryClient.invalidateQueries({ queryKey: ["obras"] });
      void queryClient.invalidateQueries({ queryKey: ["obra"] });
      void queryClient.invalidateQueries({ queryKey: ["programacoes"] });
      if (data?.emailNotificacaoEnviado) {
        toast.info("Obra concluída. Envio de e-mail solicitado.");
      }
    },
  });

  return moverMutation;
}
