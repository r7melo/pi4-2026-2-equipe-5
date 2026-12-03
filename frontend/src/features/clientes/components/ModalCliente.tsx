import { Modal } from "@/shared/components/ui/Modal";
import type { Cliente } from "@/shared/types/clientes";
import { useEditorCliente } from "../hooks/useEditorCliente";
import { FormularioCliente } from "./FormularioCliente";

interface ModalClienteProps {
  clienteEdicao?: Cliente;
  onClose: () => void;
  onSucesso?: (mensagem: string) => void;
}

export function ModalCliente(props: ModalClienteProps) {
  const editor = useEditorCliente(props);
  return (
    <Modal
      isOpen
      onClose={editor.fechar}
      fecharBloqueado={editor.salvando}
      tamanho="md"
      titulo={editor.emEdicao ? "Editar cliente" : "Novo cliente"}
      subtitulo={editor.emEdicao
        ? "Atualize os dados cadastrais e de contato do cliente."
        : "Cadastre um cliente para vincular a novas obras e projetos."}
      className="max-h-[90dvh] overflow-y-auto"
    >
      <FormularioCliente editor={editor} />
    </Modal>
  );
}
