import { useRef } from "react";
import { ConfirmDialog } from "@/shared/components/feedback/ConfirmDialog";
import type { Cliente } from "@/shared/types/clientes";
import { useExcluirCliente } from "../hooks/useClientes";
import { extrairMensagemErroCliente } from "../services/clientes";

interface ConfirmarExclusaoClienteProps {
  cliente: Cliente;
  onClose: () => void;
  onResultado: (aviso: { tipo: "sucesso" | "erro"; texto: string }) => void;
}

export function ConfirmarExclusaoCliente({ cliente, onClose, onResultado }: ConfirmarExclusaoClienteProps) {
  const excluir = useExcluirCliente();
  const enviando = useRef(false);

  function fechar() {
    if (!excluir.isPending && !enviando.current) onClose();
  }

  async function confirmar() {
    if (excluir.isPending || enviando.current) return;
    enviando.current = true;
    try {
      await excluir.mutateAsync(cliente.id);
      onResultado({ tipo: "sucesso", texto: `Cliente "${cliente.nome}" excluído com sucesso.` });
      onClose();
    } catch (erro) {
      onResultado({
        tipo: "erro",
        texto: extrairMensagemErroCliente(erro, "Não foi possível excluir o cliente."),
      });
      onClose();
    } finally {
      enviando.current = false;
    }
  }

  return (
    <ConfirmDialog
      isOpen
      onClose={fechar}
      onConfirm={() => void confirmar()}
      isLoading={excluir.isPending}
      variant="danger"
      titulo="Excluir cliente?"
      descricao={(cliente.quantidadeObras ?? 0) > 0
        ? `Atenção: o cliente "${cliente.nome}" possui ${cliente.quantidadeObras} obra(s) vinculada(s). Clientes com histórico de obras não podem ser removidos.`
        : `Tem certeza que deseja excluir o cliente "${cliente.nome}"? Esta ação não poderá ser desfeita.`}
      labelConfirmar="Excluir cliente"
    />
  );
}
