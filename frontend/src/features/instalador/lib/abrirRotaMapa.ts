import { toast } from "sonner";
import { resolverUrlRotaMapa } from "./validacaoManutencao";

export function abrirRotaMapa(endereco?: string | null, linkNavegacao?: string | null) {
  const url = resolverUrlRotaMapa(endereco, linkNavegacao);
  if (!url) {
    toast.warning("Endereço não cadastrado para esta obra.");
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

