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
  precificacaoCompleta: boolean;
  materiais?: { id: number; produtoNome: string; quantidade: number; custoUnitario?: number | null }[];
}
export interface AtualizarCustosPayload {
  custoMaoObra?: number | null;
  custoInsumos?: number | null;
  valorObra?: number | null;
  dataConfirmacaoPagamento?: string;
}
