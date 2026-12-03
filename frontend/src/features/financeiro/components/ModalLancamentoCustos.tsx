import { DollarSign } from "lucide-react";
import { Modal } from "@/shared/components/ui/Modal";
import type { CustosObra } from "@/shared/types/relatorios";
import { useLancamentoCustos } from "../hooks/useLancamentoCustos";
import { FormularioLancamentoCustos } from "./FormularioLancamentoCustos";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  obraId: number;
  clienteNome: string;
  custosAtuais?: CustosObra | null;
  focoRetorno: () => HTMLElement | null;
}
export function ModalLancamentoCustos(props: Props) {
  return props.isOpen ? <SessaoLancamento key={props.obraId} {...props} /> : null;
}
function SessaoLancamento({ obraId, clienteNome, custosAtuais, onClose, focoRetorno }: Props) {
  const editor = useLancamentoCustos(obraId, custosAtuais, onClose);
  return (
    <Modal
      isOpen
      onClose={editor.fechar}
      fecharBloqueado={editor.salvando}
      focoRetorno={focoRetorno}
      titulo="Lançamento de Custos e Valor da Obra"
      subtitulo={`Obra #${obraId} • Cliente: ${clienteNome}`}
      icone={<div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0"><DollarSign className="w-5 h-5" /></div>}
      className="max-w-xl"
    >
      <FormularioLancamentoCustos obraId={obraId} clienteNome={clienteNome} editor={editor} />
    </Modal>
  );
}
