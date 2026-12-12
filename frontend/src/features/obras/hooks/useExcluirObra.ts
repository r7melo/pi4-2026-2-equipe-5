import { invalidarConsultasObras } from "@/shared/lib/invalidacaoObras";
import { useQueryClient } from "@tanstack/react-query";
import { useMutacaoSessao } from "@/shared/hooks/useMutacaoSessao";
import { exigirSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { excluirObra } from "../services/obras";

export function useExcluirObra() {
  const cliente = useQueryClient();
  return useMutacaoSessao<void, number, number>({
    onMutate: (_id, _contexto, sessao) => sessao,
    mutationFn: async (id, sessao) => {
      await excluirObra(id, sessao);
      exigirSessaoOperacional(sessao);
    },
    onSuccess: async (_resultado, id, sessao) => {
      if (sessao === undefined || !sessaoOperacionalVigente(sessao)) return;
      await cliente.cancelQueries({ queryKey: ["obra", id] });
      if (!sessaoOperacionalVigente(sessao)) return;
      cliente.removeQueries({ queryKey: ["obra", id] });
      void invalidarConsultasObras(cliente);
      void cliente.invalidateQueries({ queryKey: ["programacoes"] });
    },
  });
}
