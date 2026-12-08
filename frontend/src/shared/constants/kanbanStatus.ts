export const COLUNAS_KANBAN = [
  { id: "MaterialComprado", label: "Material Comprado", badge: null },
  { id: "NoDeposito", label: "No Depósito", badge: null },
  { id: "Separado", label: "Separado p/ Obra", badge: null },
  { id: "EmAndamento", label: "Em Andamento", badge: null },
  { id: "Concluido", label: "Concluído", badge: null },
  { id: "Assistencia", label: "Assistência Técnica", badge: "Manutenção" },
] as const;

export type StatusObra = typeof COLUNAS_KANBAN[number]["id"];

export type SubStatusPosObra = "Assistencia" | "AssistenciaConcluida";

export const COLUNAS_QUADRO_KANBAN = [
  { id: "MaterialComprado", label: "Material Comprado", badge: null, grupo: "funil" },
  { id: "NoDeposito", label: "No Depósito", badge: null, grupo: "funil" },
  { id: "Separado", label: "Separado p/ Obra", badge: null, grupo: "funil" },
  { id: "EmAndamento", label: "Em Andamento", badge: null, grupo: "funil" },
  { id: "Concluido", label: "Concluído", badge: null, grupo: "funil" },
  { id: "Assistencia", label: "Assistência Técnica", badge: "Manutenção", grupo: "posObra" },
  { id: "AssistenciaConcluida", label: "Assistência Técnica Concluída", badge: "Pós-obra", grupo: "posObra" },
] as const;

export type ColunaKanbanId = typeof COLUNAS_QUADRO_KANBAN[number]["id"];

const TODAS_COLUNAS_QUADRO: readonly ColunaKanbanId[] = COLUNAS_QUADRO_KANBAN.map((c) => c.id);

export function obterDestinosLivres(colunaAtual: ColunaKanbanId): ColunaKanbanId[] {
  return TODAS_COLUNAS_QUADRO.filter((id) => id !== colunaAtual);
}

export function resolverColunaKanban(obra: {
  status: StatusObra;
  subStatusPosObra?: SubStatusPosObra | null;
}): ColunaKanbanId {
  if (obra.status === "Concluido") {
    if (obra.subStatusPosObra === "AssistenciaConcluida") return "AssistenciaConcluida";
    if (obra.subStatusPosObra === "Assistencia") return "Assistencia";
    return "Concluido";
  }
  return obra.status;
}

export interface TransicaoColunaResolvida {
  statusNovo: StatusObra;
  subStatusPosObra: SubStatusPosObra | null;
  exigirConfirmacaoConclusao: boolean;
}

export function resolverTransicaoColuna(
  statusAtual: StatusObra,
  colunaDestino: ColunaKanbanId
): TransicaoColunaResolvida {
  if (colunaDestino === "AssistenciaConcluida") {
    return {
      statusNovo: "Concluido",
      subStatusPosObra: "AssistenciaConcluida",
      exigirConfirmacaoConclusao: statusAtual !== "Concluido",
    };
  }
  if (colunaDestino === "Assistencia") {
    if (statusAtual === "Concluido") {
      return {
        statusNovo: "Concluido",
        subStatusPosObra: "Assistencia",
        exigirConfirmacaoConclusao: false,
      };
    }
    return {
      statusNovo: "Assistencia",
      subStatusPosObra: null,
      exigirConfirmacaoConclusao: false,
    };
  }
  if (colunaDestino === "Concluido") {
    return {
      statusNovo: "Concluido",
      subStatusPosObra: null,
      exigirConfirmacaoConclusao: statusAtual !== "Concluido",
    };
  }
  return {
    statusNovo: colunaDestino,
    subStatusPosObra: null,
    exigirConfirmacaoConclusao: false,
  };
}
