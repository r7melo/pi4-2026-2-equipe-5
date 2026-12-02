import { Modal } from "@/shared/components/ui/Modal";
import type { Produto } from "@/shared/types/produtos";
import { useEditorProduto } from "../hooks/useEditorProduto";
import { FormularioProduto } from "./FormularioProduto";

interface ModalProdutoProps {
  produtoEdicao?: Produto;
  onClose: () => void;
  onSucesso?: (mensagem: string) => void;
}

export function ModalProduto(props: ModalProdutoProps) {
  const editor = useEditorProduto(props);
  return (
    <Modal
      isOpen
      onClose={editor.fechar}
      fecharBloqueado={editor.salvando}
      tamanho="md"
      titulo={editor.emEdicao ? "Editar produto" : "Novo produto"}
      subtitulo={editor.emEdicao
        ? "Atualize os dados comerciais ou a disponibilidade deste item."
        : "Cadastre um produto padronizado para uso nas solicitações de obra."}
      className="max-h-[90dvh] overflow-y-auto"
    >
      <FormularioProduto editor={editor} />
    </Modal>
  );
}
