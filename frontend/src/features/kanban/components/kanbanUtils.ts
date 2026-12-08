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
  return [...obras].sort((a, b) => {
    if (a.dataFimEstimada == null) return b.dataFimEstimada == null ? 0 : 1;
    if (b.dataFimEstimada == null) return -1;
    const prazoA = a.dataFimEstimada;
    const prazoB = b.dataFimEstimada;
    if (!dataCivilValida(prazoA) || !dataCivilValida(prazoB)) throw new ErroTemporal("Foi recebido um prazo inválido.");
    return prazoA.localeCompare(prazoB);
  });
}

export function selecionarVisaoIntegral(obras: ObraKanbanCard[], hojeCivil: string, conclusoes: ReadonlyMap<number, string> = new Map()): ObraKanbanCard[] {
  return ordenarObrasPorPrazo(
    obras.filter(
      (obra) =>
        obra.status !== "Concluido" ||
        obra.subStatusPosObra != null ||
        !isObraConcluidaArquivada(conclusoes.get(obra.id), hojeCivil)
    )
  );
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
  if (filtros.somenteLeitura) return selecionarVisaoIntegral(obras, hojeCivil, conclusoes);

  const termo = filtros.busca.trim().toLowerCase();
  const list = obras.filter((obra) => {
    if (termo) {
      const matchCliente = obra.clienteNome.toLowerCase().includes(termo);
      const matchId = String(obra.id).includes(termo);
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
      if (!mats) return false;
      const statusGargalo = calcularStatusGargalo(mats);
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

  return ordenarObrasPorPrazo(list);
}

export function getCategoriaBadgeStyle(categoria: string) {
  switch (categoria.toLowerCase()) {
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
