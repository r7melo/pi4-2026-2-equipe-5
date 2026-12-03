import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMutacaoSessao as useMutation } from "@/shared/hooks/useMutacaoSessao";
import { deveExibirErroLocal, exigirSessaoOperacional } from "@/shared/lib/sessaoOperacao";

import {
  buscarObra,
  atualizarObra,
  listarHistorico,
} from "@/features/obras/services/obras";
import type { EditarObraPayload } from "../types/obras";
import { toast } from "sonner";

export function useObraDetalhe(id: number) {
  return useQuery({
    queryKey: ["obra", id],
    queryFn: () => buscarObra(id),
    staleTime: 1000 * 60,
    enabled: !!id,
  });
}

export function useHistoricoObra(id: number) {
  return useQuery({
    queryKey: ["historico", id],
    queryFn: () => listarHistorico(id),
    staleTime: 1000 * 30,
    enabled: !!id,
  });
}

export function useEditarObra() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, payload }: { id: number; payload: EditarObraPayload }, sessao) => {
      const resposta = await atualizarObra(id, payload, sessao);
      exigirSessaoOperacional(sessao);
      return resposta;
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["obras"] });
      void queryClient.invalidateQueries({ queryKey: ["obra", variables.id] });
      void queryClient.invalidateQueries({ queryKey: ["dre"] });
      void queryClient.invalidateQueries({ queryKey: ["custos"] });
      void queryClient.invalidateQueries({ queryKey: ["relatorio-custo"] });
      toast.success("Dados da obra atualizados com sucesso.");
    },
    onError: (err: unknown) => {
      if (!deveExibirErroLocal(err)) return;
      let mensagem = "Erro ao atualizar dados da obra. Tente novamente.";
      if (axios.isAxiosError<{ error?: { message?: string } }>(err) && err.response?.data?.error?.message) {
        mensagem = String(err.response.data.error.message);
      }
      toast.error(mensagem);
    },
  });
}
