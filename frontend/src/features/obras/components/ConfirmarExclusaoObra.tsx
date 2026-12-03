import { useEffect, useRef } from "react";
import axios from "axios";
import { toast } from "sonner";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import { capturarSessaoOperacional, deveExibirErroLocal, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import type { ObraDetalhe } from "@/shared/types/obras";
import { useExcluirObra } from "../hooks/useExcluirObra";

interface ConfirmarExclusaoObraProps {
  obra: ObraDetalhe;
  onClose: () => void;
  onExcluida: () => void;
}

export function ConfirmarExclusaoObra({ obra, onClose, onExcluida }: ConfirmarExclusaoObraProps) {
  const mutacao = useExcluirObra();
  const montado = useRef(false);
  const enviando = useRef(false);
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  async function confirmar() {
    if (enviando.current || obra.status === "EmAndamento") return;
    enviando.current = true;
    const sessao = capturarSessaoOperacional();
    try {
      await mutacao.mutateAsync(obra.id, undefined, sessao);
      if (!montado.current || !sessaoOperacionalVigente(sessao)) return;
      toast.success("Obra excluída com sucesso.");
      onExcluida();
    } catch (erro) {
      if (!montado.current || !sessaoOperacionalVigente(sessao) || !deveExibirErroLocal(erro)) return;
      const mensagem = axios.isAxiosError<{ error?: { message?: string } }>(erro)
        ? erro.response?.data?.error?.message : undefined;
      toast.error(mensagem || "Não foi possível excluir a obra.");
    } finally {
      enviando.current = false;
    }
  }

  return <ConfirmDialog isOpen onClose={onClose} onConfirm={() => void confirmar()}
    isLoading={mutacao.isPending} confirmarBloqueado={obra.status === "EmAndamento"}
    variant="danger" titulo="Excluir esta obra?" labelConfirmar="Excluir obra"
    descricao={`Tem certeza que deseja excluir a obra de "${obra.cliente?.nome || "Cliente sem identificação"}"? Ela deixará de aparecer no funil operacional.`} />;
}
