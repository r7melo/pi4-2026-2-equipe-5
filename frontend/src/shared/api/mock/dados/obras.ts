import { armazenamentoCenario, lerDadosCenario } from "../core/estadoCenario";
import type { ObraCard } from "@/shared/types/obras";
import type { StatusObra, SubStatusPosObra } from "@/shared/constants/kanbanStatus";

const STORAGE_KEY = "mock_obras_v3";

export function obterObrasArmazenadas(): ObraCard[] { return lerDadosCenario<ObraCard[]>("mock_obras_v3"); }

// Reutilizar a leitura entre páginas evita decodificar todo o acervo para cada fatia.
// A cópia fica restrita à resposta; os caminhos de escrita continuam isolados do índice.
let indiceLeitura: { raw: string | null; obras: ObraCard[] } | undefined;
export function obterPaginaObrasArmazenadas(page: number, pageSize: number, status?: string, clienteNome?: string) {
  const raw = armazenamentoCenario.getItem(STORAGE_KEY);
  if (!indiceLeitura || indiceLeitura.raw !== raw) indiceLeitura = { raw, obras: obterObrasArmazenadas() };
  let itens = indiceLeitura.obras;
  if (status) itens = itens.filter(o => o.status === status);
  if (clienteNome) { const termo = clienteNome.toLowerCase().trim(); itens = itens.filter(o => o.clienteNome.toLowerCase().includes(termo)); }
  return { total: itens.length, itens: structuredClone(itens.slice((page - 1) * pageSize, page * pageSize)) };
}

export function salvarObrasArmazenadas(obras: ObraCard[]): void {
  armazenamentoCenario.setItem(STORAGE_KEY, JSON.stringify(obras));
}

export function atualizarStatusObraArmazenada(
  id: number,
  statusNovo: StatusObra,
  autorAtualizacao?: string,
  subStatusPosObra: SubStatusPosObra | null = null
): ObraCard | null {
  const obras = obterObrasArmazenadas();
  let obraModificada: ObraCard | null = null;

  const listaAtualizada = obras.map((obra) => {
    if (Number(obra.id) === id) {
      obraModificada = {
        ...obra,
        status: statusNovo,
        subStatusPosObra: statusNovo === "Concluido" ? subStatusPosObra : null,
        atualizadoPor: autorAtualizacao || obra.atualizadoPor || "Ana Souza",
      };
      return obraModificada;
    }
    return obra;
  });

  if (obraModificada) {
    salvarObrasArmazenadas(listaAtualizada);
  }

  return obraModificada;
}
