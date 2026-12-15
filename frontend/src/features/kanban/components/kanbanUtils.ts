import { dataCivilValida, diferencaDiasCivis } from "@/shared/lib/datas/civil";
import { ErroTemporal } from "@/shared/lib/datas/instantes";
import {
  resolverColunaKanban,
  type ColunaKanbanId,
  type StatusObra,
} from "@/shared/constants/kanbanStatus";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import type { ObraKanbanCard } from "../types/kanban";
import { STATUS_LOGISTICO_OPCOES, statusLogisticoValido } from "@/shared/constants/statusLogistico";

export function agruparObrasPorStatus(
  obras: ObraKanbanCard[]
): Record<ColunaKanbanId, ObraKanbanCard[]> {
  const mapa: Record<ColunaKanbanId, ObraKanbanCard[]> = {
    MaterialComprado: [],
    NoDeposito: [],
    Separado: [],
    EmAndamento: [],
    Concluido: [],
    Assistencia: [],
    AssistenciaConcluida: [],
  };
  for (const obra of obras) {
    const coluna = resolverColunaKanban(obra);
    if (mapa[coluna]) {
      mapa[coluna].push(obra);
    }
  }
  return mapa;
}

export function ordenarObrasPorPrazo(obras: ObraKanbanCard[]): ObraKanbanCard[] {
  for (const obra of obras) {
    if (obra.dataFimEstimada != null && !dataCivilValida(obra.dataFimEstimada)) throw new ErroTemporal("Foi recebido um prazo inválido.");
  }
  return [...obras].sort((a, b) => {
    const x = a.dataFimEstimada, y = b.dataFimEstimada;
    return x == null ? (y == null ? 0 : 1) : y == null ? -1 : x < y ? -1 : x > y ? 1 : 0;
  });
}

export function selecionarVisaoIntegral(obras: ObraKanbanCard[], hojeCivil: string, conclusoes: ReadonlyMap<number, string> = new Map(), baseOrdenada = false): ObraKanbanCard[] {
  const visiveis = (
    obras.filter(
      (obra) =>
        obra.status !== "Concluido" ||
        obra.subStatusPosObra != null ||
        !isObraConcluidaArquivada(conclusoes.get(obra.id), hojeCivil)
    )
  );
  return baseOrdenada ? visiveis : ordenarObrasPorPrazo(visiveis);
}

export interface FiltrosKanbanBoard {
  busca: string;
  categoriaFiltro: string;
  statusFiltro?: "" | ColunaKanbanId;
  materialFiltro: string;
  alocacaoFiltro?: "todas" | "alocada" | "sem_equipe";
  alocacoesAtivasSet?: Set<number>;
  apenasAtrasadas?: boolean;
  dataFimDe?: string;
  dataFimAte?: string;
  mapaMateriais: Map<number, Material[]>;
  exibirArquivadas: boolean;
  somenteLeitura: boolean;
  resumoMateriais?: ReadonlyMap<number, { estado: "pronto" | "erro" | "pendente"; status?: StatusLogistico }>;
  baseOrdenada?: boolean;
}

function correspondeFiltroMaterial(
  materialFiltro: string,
  statusGargalo?: StatusLogistico
): boolean {
  if (materialFiltro === "Em Solicitação") return statusGargalo === "EmSolicitacao";
  if (materialFiltro === "Comprado") return statusGargalo === "Comprado";
  if (materialFiltro === "Em Trânsito") return statusGargalo === "EmTransito";
  if (materialFiltro === "Disponível" || materialFiltro === "No Depósito") {
    return statusGargalo === "Disponivel";
  }
  if (materialFiltro === "Utilizado" || materialFiltro === "Separado") {
    return statusGargalo === "Utilizado";
  }
  return true;
}

export function filtrarOrdenarObrasKanban(
  obras: ObraKanbanCard[],
  filtros: FiltrosKanbanBoard,
  hojeCivil: string,
  conclusoes: ReadonlyMap<number, string> = new Map(),
): ObraKanbanCard[] {
  if (filtros.somenteLeitura) return selecionarVisaoIntegral(obras, hojeCivil, conclusoes, filtros.baseOrdenada);

  const termo = filtros.busca.trim().toLowerCase();
  const indice = indexarBusca(obras);
  const list = obras.filter((obra) => {
    if (termo) {
      const matchCliente = indice.get(obra.id)!.cliente.includes(termo);
      const matchId = indice.get(obra.id)!.id.includes(termo);
      if (!matchCliente && !matchId) return false;
    }

    if (filtros.categoriaFiltro && obra.categoria !== filtros.categoriaFiltro) {
      return false;
    }

    if (filtros.statusFiltro && resolverColunaKanban(obra) !== filtros.statusFiltro) {
      return false;
    }

    if (filtros.materialFiltro && filtros.materialFiltro !== "Todos") {
      const mats = filtros.mapaMateriais.get(Number(obra.id));
      const resumo = filtros.resumoMateriais?.get(obra.id);
      if (resumo ? resumo.estado !== "pronto" : !mats) return false;
      const statusGargalo = resumo ? resumo.status : calcularStatusGargalo(mats);
      if (!correspondeFiltroMaterial(filtros.materialFiltro, statusGargalo)) return false;
    }

    if (filtros.alocacaoFiltro === "alocada" && !filtros.alocacoesAtivasSet?.has(obra.id)) {
      return false;
    }
    if (filtros.alocacaoFiltro === "sem_equipe" && filtros.alocacoesAtivasSet?.has(obra.id)) {
      return false;
    }

    const dataFimISO = obra.dataFimEstimada || "";

    if (filtros.apenasAtrasadas) {
      if (obra.status === "Concluido" || !dataFimISO || dataFimISO >= hojeCivil) {
        return false;
      }
    }

    if (filtros.dataFimDe && (!dataFimISO || dataFimISO < filtros.dataFimDe)) {
      return false;
    }

    if (filtros.dataFimAte && (!dataFimISO || dataFimISO > filtros.dataFimAte)) {
      return false;
    }

    if (obra.status === "Concluido" && obra.subStatusPosObra == null && !termo && !filtros.exibirArquivadas) {
      if (isObraConcluidaArquivada(conclusoes.get(obra.id), hojeCivil)) {
        return false;
      }
    }

    return true;
  });

  return filtros.baseOrdenada ? list : ordenarObrasPorPrazo(list);
}

export function getCategoriaBadgeStyle(categoria: string | null) {
  switch (categoria?.toLowerCase()) {
    case "residencial":
      return "bg-info-light text-info border-info-border";
    case "comercial":
      return "bg-accent-light text-accent border-accent-border";
    default:
      return "bg-muted text-foreground-muted border-border-subtle";
  }
}

export function getIniciaisNome(nome?: string): string {
  if (!nome) return "ZL";
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].substring(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

export interface PrazoCardInfo {
  texto: string;
  urgente: boolean;
  concluido?: boolean;
}

export function calcularDiasRestantes(dataFimISO: string | null | undefined, status: StatusObra | undefined, hojeCivil: string): PrazoCardInfo {
  if (status === "Concluido") return { texto: "Concluído", urgente: false, concluido: true };
  if (dataFimISO == null) return { texto: "Sem previsão", urgente: false };
  if (!dataCivilValida(dataFimISO) || !dataCivilValida(hojeCivil)) {
    throw new ErroTemporal("Não foi possível calcular o prazo: data inválida.");
  }
  const dias = diferencaDiasCivis(hojeCivil, dataFimISO);
  if (dias < 0) return { texto: `${Math.abs(dias)}d atraso`, urgente: true };
  if (dias === 0) return { texto: "Hoje", urgente: true };
  return { texto: `${dias}d rest.`, urgente: dias <= 3 };
}

export function isObraConcluidaArquivada(dataFimISO: string | undefined, hojeCivil: string): boolean {
  if (!dataFimISO) return false;
  if (!dataCivilValida(dataFimISO)) throw new ErroTemporal("Foi recebida uma data de conclusão inválida.");
  return diferencaDiasCivis(dataFimISO, hojeCivil) > 30;
}

export function calcularStatusGargalo(materiaisObra?: Material[]): StatusLogistico | undefined {
  if (!materiaisObra?.length) return undefined;
  if (materiaisObra.some(material => !statusLogisticoValido(material.statusLogistico))) return undefined;
  return STATUS_LOGISTICO_OPCOES.find(opcao => materiaisObra.some(material => material.statusLogistico === opcao.valor))?.valor;
}

const indicesBusca = new WeakMap<ObraKanbanCard[], Map<number, { cliente: string; id: string }>>();
function indexarBusca(obras: ObraKanbanCard[]) {
  let indice = indicesBusca.get(obras);
  if (!indice) { indice = new Map(obras.map(o => [o.id, { cliente: o.clienteNome.toLowerCase(), id: String(o.id) }])); indicesBusca.set(obras, indice); }
  return indice;
}
