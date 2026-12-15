import type { StatusObra, SubStatusPosObra } from "@/shared/constants/kanbanStatus";

export type CategoriaObra = "Residencial" | "Comercial";

export interface ObraCard {
  id: number;
  status: StatusObra;
  subStatusPosObra?: SubStatusPosObra | null;
  clienteNome: string;
  categoria: CategoriaObra | null;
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

export interface ListaObras {
  page: number;
  pageSize: number;
  total: number;
  itens: ObraCard[];
}

/** Dados de homologação da concessionária (RF-17) */
export interface DadosHomologacao {
  obraId: number;
  parecerAcesso: "Aprovado" | "Pendente" | "EmAnalise" | "Reprovado";
  artTrt?: string;
  prazoVistoria?: string;
  atualizadoEm?: string;
}

/** Detalhamento completo da obra para tela de Detalhe e Drawer (Rota #8 do Contrato Oficial 07-api) */
export interface ObraDetalhe {
  valorObra?: number;
  id: number;
  status: StatusObra;
  subStatusPosObra?: SubStatusPosObra | null;
  dataInicioEstimada: string | null;
  dataFimEstimada: string | null;
  dataInicioReal?: string | null;
  dataFimReal?: string | null;
  cliente: {
    id: number;
    nome: string;
    cidade?: string | null;
  };
  pagamento: {
    id: number;
    dataConfirmacao?: string | null;
    prazoContratualDias: number | null;
  };
  categoria?: string | null;
  endereco?: string | null;
  descricao?: string | null;
  quantidadePaineis?: number | null;
  quantidadeInversores?: number | null;
  valorTotal?: number;
}

export interface HistoricoObra {
  tipoAcao: string;
  id: number;
  obraId: number;
  statusAnterior: string | null;
  statusNovo: string | null;
  dataAlteracao: string;
  observacao?: string;
  usuario: { id: number; nome: string };
}

export interface ComentarioObra {
  tipo?: "Cartao" | "Manutencao" | "Timeline";
  id: number;
  obraId: number;
  descricao: string;
  dataRegistro: string;
  usuario: { id: number; nome: string };
}

/** Payload para edição de obra (PUT /api/obras/{id} - Rota #9 do Contrato / UC-17) */
export interface EditarObraPayload {
  cidade?: string;
  categoria?: "Residencial" | "Comercial";
  quantidadePaineis?: number;
  quantidadeInversores?: number;
  endereco?: string;
  descricao?: string;
  dataInicioEstimada?: string | null;
  dataFimEstimada?: string;
  pagamento?: {
    prazoContratualDias?: number;
  };
}
