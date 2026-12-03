// Tipos do domínio de Materiais e Logística de Obra (RF-05, RF-06, RF-25, RF-26, RN-08)
export type StatusLogistico = "EmSolicitacao" | "Comprado" | "EmTransito" | "Disponivel" | "Utilizado";

export interface Material {
  id: number;
  obraId?: number;
  produtoId: number;
  produtoNome: string;
  tipo?: string;
  quantidade: number;
  quantidadeUtilizada?: number | null;
  custoUnitario?: number | null;
  statusLogistico: StatusLogistico;
  descricao?: string;
  unidade?: string;
}

export interface CriarMaterialPayload {
  produtoId: number;
  quantidade: number;
}
