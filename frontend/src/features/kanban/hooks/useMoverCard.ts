import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { MovimentoJaPendente, reservarMovimento } from "../lib/reservasMovimento";
import { invalidarConclusoes } from "@/shared/lib/invalidacaoConclusoes";
import { motivoRejeicaoKanban } from '../lib/motivoRejeicao';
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
    mutationKey: ["obras", "mover"],
    mutationFn: async ({ cardId, novoStatus, subStatusPosObra, observacao }: MoverCardVariables, sessao) => {
      return moverStatusObra(Number(cardId), novoStatus, observacao, sessao, subStatusPosObra);
    },
    onMutate: async ({ cardId, novoStatus, subStatusPosObra, epochInicio }, _contexto, sessao) => {
      const liberarReserva = reservarMovimento(sessao, cardId);
      try {
      invalidarConclusoes(Number(cardId));
      const epochOperacao = epochInicio ?? lerEpoch();
      // Cancela queries ativas para evitar sobrescrever a atualização otimista
      await queryClient.cancelQueries({ queryKey: ["obras"] });
      exigirSessaoOperacional(sessao);

      const previousObras = queryClient.getQueriesData<ListaObrasKanban>({ queryKey: ["obras"] });
      const otimistas = new Map<unknown, unknown>();
      for (const [key, lista] of previousObras) {
        if (!lista?.itens) continue;
        const anterior = lista.itens.find(o => String(o.id) === String(cardId));
        if (!anterior) continue;
        const proximo = { ...anterior, status: novoStatus, subStatusPosObra: subStatusPosObra ?? null };
        queryClient.setQueryData(key, { ...lista, itens: lista.itens.map(o => o === anterior ? proximo : o) });
        const publicado = queryClient.getQueryData<ListaObrasKanban>(key)?.itens.find(o => o.id === anterior.id);
        otimistas.set(key, publicado);
      }

      return { previousObras, epochOperacao, otimistas, liberarReserva };
      } catch (erro) { liberarReserva(); throw erro; }
    },
    onError: (err, variables, context) => {
      if (err instanceof MovimentoJaPendente) { toast.info(err.message); return; }
      // Rollback caso a mutação falhe no backend
      if (context?.previousObras) {
        for (const [key, lista] of context.previousObras) {
          const anterior = lista?.itens?.find(o => String(o.id) === String(variables.cardId));
          if (!anterior) continue;
          queryClient.setQueryData<ListaObrasKanban>(key, atual => atual?.itens ? {
            ...atual, itens: atual.itens.map(o => o === context.otimistas.get(key) ? anterior : o),
          } : atual);
        }
      }
      console.error("Falha ao mover card:", err);
      if (!deveExibirErroLocal(err)) return;
      invalidarConclusoes(Number(variables.cardId));
      const epochOperacao = context?.epochOperacao ?? variables.epochInicio;
      toast.error("Falha ao mover o card. A posição foi restaurada.", {
        description: motivoRejeicaoKanban(err),
        action: epochOperacao !== undefined && montadoRef.current && podeInteragir(epochOperacao) ? {
          label: "Tentar novamente",
          onClick: () => {
            if (!montadoRef.current || !podeInteragir(epochOperacao)) return;
            moverMutation.mutate({ ...variables, epochInicio: epochOperacao });
          },
        } : undefined,
      });
    },
    onSettled: async (data, _erro, variables, context) => {
      if (!context) return;
      try {
      invalidarConclusoes(Number(variables.cardId));
      // Revalida tanto obras quanto programações (sincronização Kanban <-> Gantt RF-10)
      await Promise.all([
        invalidarConsultasObras(queryClient),
        queryClient.invalidateQueries({ queryKey: ["obra"] }),
        queryClient.invalidateQueries({ queryKey: ["historico", Number(variables.cardId)] }),
        queryClient.invalidateQueries({ queryKey: ["programacoes"] }),
      ]);
      if (data?.emailNotificacaoEnviado) {
        toast.info("Obra concluída. Envio de e-mail solicitado.");
      }
      } finally { context.liberarReserva(); }
    },
  });

  return moverMutation;
}
