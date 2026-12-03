import { useState, useSyncExternalStore } from "react";
import { Link2 } from "lucide-react";
import RelatoriosPage from "@/features/relatorios/pages/Relatorios";
import { GanttCompartilharModal } from "@/features/cronograma/components/GanttCompartilharModal";
import { Button } from "@/shared/components/ui/Button";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { assinarSessaoOperacional, capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";

function podeCompartilhar() { return useAuthStore.getState().usuario?.perfil?.nomePerfil === "Administrador"; }

export function Relatorios() {
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  return <SessaoRelatorios key={sessao} />;
}

function SessaoRelatorios() {
  const [aberto, setAberto] = useState(false);
  const permitido = useAuthStore(s => s.usuario?.perfil?.nomePerfil) === "Administrador";
  return (
    <>
      <RelatoriosPage acaoCompartilhar={permitido ? (
        <Button onClick={() => setAberto(true)} className="controle-compacto h-7 px-2.5 text-xs font-medium shadow-none">
          <Link2 className="w-3.5 h-3.5" /> Compartilhar cronograma
        </Button>
      ) : undefined} />
      <GanttCompartilharModal isOpen={aberto && permitido} onClose={() => setAberto(false)} podeInteragir={podeCompartilhar} />
    </>
  );
}
