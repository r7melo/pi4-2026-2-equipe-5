import { Edit3 } from "lucide-react";
import { Modal } from "@/shared/components/ui/Modal";
import type { ObraDetalhe } from "@/shared/types/obras";
import { useEditorObra } from "../hooks/useEditorObra";
import { FormularioEditarObra } from "./FormularioEditarObra";

interface ModalEditarObraProps { isOpen: boolean; onClose: () => void; obra: ObraDetalhe; }
export function ModalEditarObra({ isOpen, onClose, obra }: ModalEditarObraProps) {
  return isOpen ? <SessaoEdicaoObra key={obra.id} obra={obra} onClose={onClose} /> : null;
}

function SessaoEdicaoObra({ obra, onClose }: Omit<ModalEditarObraProps, "isOpen">) {
  const editor = useEditorObra(obra, onClose);
  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      fecharBloqueado={editor.salvando}
      titulo="Editar Dados da Obra"
      subtitulo={`Obra #${obra.id} • ${obra.cliente?.nome || "Cliente"}`}
      icone={
        <div className="w-10 h-10 rounded-xl bg-surface border border-border-subtle text-foreground-muted flex items-center justify-center shrink-0">
          <Edit3 className="w-5 h-5" />
        </div>
      }
      className="max-w-xl"
    >
      <FormularioEditarObra obra={obra} editor={editor} onClose={onClose} />
    </Modal>
  );
}
