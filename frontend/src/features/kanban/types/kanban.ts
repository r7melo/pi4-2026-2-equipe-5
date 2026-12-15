import type { ColunaKanbanId, StatusObra, SubStatusPosObra } from "@/shared/constants/kanbanStatus";

export type CategoriaObraKanban = "Residencial" | "Comercial";

export interface ObraKanbanCard {
  id: number;
  status: StatusObra;
  subStatusPosObra?: SubStatusPosObra | null;
  clienteNome: string;
  categoria: CategoriaObraKanban | null;
  quantidadePaineis: number | null;
  dataFimEstimada: string | null;
  dataFimReal?: string;
  nome?: string;
  cidade?: string;
  uf?: string;
  endereco?: string | null;
  observacoes?: string;
  progressoGeral?: number;
  valorTotal?: number;
  atualizadoPor?: string;
  prazoContratualDias?: number | null;
}

export interface ListaObrasKanban {
  page?: number;
  pageSize?: number;
  total?: number;
  itens: ObraKanbanCard[];
}

export interface MoverStatusResposta {
  id: number;
  statusAnterior: string;
  statusNovo: string;
  subStatusPosObra?: SubStatusPosObra | null;
  dataAlteracao: string;
  emailNotificacaoEnviado: boolean;
}

export interface KanbanColumnData {
  id: ColunaKanbanId;
  titulo: string;
  cards: ObraKanbanCard[];
}

export interface ResumoMaterialKanban { status?: import("@/shared/types/materiais").StatusLogistico; estado: "pronto" | "erro" | "pendente" }
