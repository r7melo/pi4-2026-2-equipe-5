import { useState, useSyncExternalStore, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/shadcn/tooltip";
import { assinarSessaoOperacional, capturarSessaoOperacional, sessaoOperacionalVigente } from "@/shared/lib/sessaoOperacao";
import { consultarPrazoContratual } from "../services/kanban";

export function PrazoContratualTooltip({ obraId, prazo, children, disabled = false }: {
  obraId: number;
  prazo: number | null | undefined;
  children: ReactElement;
  disabled?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const sessao = useSyncExternalStore(assinarSessaoOperacional, capturarSessaoOperacional);
  const consulta = useQuery({
    // O prefixo acompanha a invalidação de detalhes ao editar a obra ou receber SignalR.
    queryKey: ["obra", obraId, "prazo", sessao],
    queryFn: ({ signal }) => consultarPrazoContratual(obraId, sessao, signal),
    enabled: !disabled && aberto && prazo === undefined && sessaoOperacionalVigente(sessao),
    staleTime: 60_000,
  });
  const valor = prazo === undefined ? consulta.data : prazo;
  const texto = valor !== undefined
    ? valor === null ? "Prazo contratual não informado" : `Prazo: ${valor}d`
    : consulta.isError ? "Não foi possível consultar o prazo contratual." : "Consultando prazo contratual…";

  if (disabled) return children;

  return <Tooltip open={aberto} onOpenChange={setAberto}>
    <TooltipTrigger render={children} />
    <TooltipContent>{texto}</TooltipContent>
  </Tooltip>;
}
