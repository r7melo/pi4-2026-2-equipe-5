export const COLUNA_FINANCEIRA_IDS = ["ObraAvulsa", "ObraComPagamentoEntrada", "ObraComPagamentoAposInstalacao", "PagamentoAposInstalacao"] as const;
export type ColunaFinanceira = typeof COLUNA_FINANCEIRA_IDS[number];
export const TAG_FINANCEIRA_IDS = ["ContratoAssinado", "AnaliseCredito", "AgEmissaoNF", "RegUCLibParecer", "AgLiberacaoPagamento", "Definitivo"] as const;
export type TagFinanceira = typeof TAG_FINANCEIRA_IDS[number];

export interface CardFinanceiro {
  obraId: number;
  clienteNome: string;
  status: string;
  subStatusPosObra?: string | null;
  colunaFinanceira: ColunaFinanceira;
  liberadaParaObra: boolean;
  tags: TagFinanceira[];
  valorObra: number | null;
  dataConfirmacaoPagamento: string | null;
}

export interface BalancoMaterial {
  tipo: string;
  quantidadeComprada: number;
  quantidadeUtilizada: number | null;
}
export interface RelatorioCusto {
  obraId: number;
  custoMaoObra: number;
  custoInsumos: number;
  custoTotal: number;
  balancoMateriais: BalancoMaterial[];
}
export interface CustosObra {
  obraId: number;
  custoMaoObra: number | null;
  custoInsumos: number | null;
  valorObra: number | null;
  dataConfirmacaoPagamento?: string | null;
  colunaFinanceira?: ColunaFinanceira;
  liberadaParaObra?: boolean;
  tags?: TagFinanceira[];
  precificacaoCompleta: boolean;
  materiais?: { id: number; produtoNome: string; quantidade: number; custoUnitario?: number | null }[];
}
export interface AtualizarCustosPayload {
  custoMaoObra?: number | null;
  custoInsumos?: number | null;
  valorObra?: number | null;
  dataConfirmacaoPagamento?: string;
  colunaFinanceira?: ColunaFinanceira;
  liberadaParaObra?: boolean;
  tags?: TagFinanceira[];
}
