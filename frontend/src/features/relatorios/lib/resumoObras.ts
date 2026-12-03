import type { ObraResumoCatalogo } from "@/shared/types/catalogoObras";

export function resumirObras(obras: ObraResumoCatalogo[], cliente: string, obraId: string) {
  const itens = obras.filter(obra =>
    (cliente === "todos" || obra.clienteNome === cliente) && (obraId === "todas" || String(obra.id) === obraId),
  );
  return {
    itens,
    totalObras: itens.length,
    concluidas: itens.filter(obra => obra.status === "Concluido").length,
    totalPaineis: itens.reduce((total, obra) => total + obra.quantidadePaineis, 0),
  };
}
