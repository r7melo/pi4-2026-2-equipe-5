import { MOCK_ATIVO } from "@/shared/lib/modoApi";
import { useState, useSyncExternalStore } from "react";
import { Link2 } from "lucide-react";
import RelatoriosPage from "@/features/relatorios/pages/Relatorios";
import { GanttCompartilharModal } from "@/features/cronograma/components/GanttCompartilharModal";
import { Button } from "@/shared/components/ui/Button";
import { TooltipTexto } from "@/shared/components/ui/TooltipTexto";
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
      <RelatoriosPage permiteExportarCronograma={!MOCK_ATIVO} acaoCompartilhar={permitido ? (
        <TooltipTexto texto="Compartilhar cronograma" side="bottom">
          <Button size="icon" aria-label="Compartilhar cronograma" onClick={() => setAberto(true)} className="controle-compacto h-7 w-7 p-0 shadow-none [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
            <Link2 aria-hidden="true" className="w-3.5 h-3.5" />
          </Button>
        </TooltipTexto>
      ) : undefined} />
      <GanttCompartilharModal isOpen={aberto && permitido} onClose={() => setAberto(false)} podeInteragir={podeCompartilhar} />
    </>
  );
}
