import { TAG_FINANCEIRA_IDS, type CardFinanceiro, type RelatorioCusto, type CustosObra, type AtualizarCustosPayload } from "@/shared/types/relatorios";
import type { DREObra } from "@/shared/types/dre";
import type { ObraDetalhe } from "@/shared/types/obras";
import type { ApuracaoFinanceiraEntrada } from "../geradores/contratosFinanceiros";
import { obterObrasArmazenadas } from "./obras";
import { obterMateriaisArmazenados } from "./materiais";
import { lerDadosCenario, salvarDadosCenario } from "../core/estadoCenario";
import { calcularDRE } from "@/shared/lib/dreCalculos";

type CustosArmazenados = Pick<CustosObra, "custoMaoObra" | "custoInsumos" | "valorObra" | "colunaFinanceira" | "liberadaParaObra" | "tags">;
const CHAVE_CUSTOS = "mock_custos_obras_v1";

export function listarQuadroArmazenado(): CardFinanceiro[] {
  const custos = lerDadosCenario<Record<number, CustosArmazenados>>(CHAVE_CUSTOS);
  const detalhes = lerDadosCenario<Record<number, ObraDetalhe>>("mock_detalhes_v1");
  return obterObrasArmazenadas().map(obra => ({
    obraId: obra.id,
    clienteNome: obra.clienteNome,
    status: obra.status,
    subStatusPosObra: obra.subStatusPosObra,
    colunaFinanceira: custos[obra.id]?.colunaFinanceira ?? "ObraAvulsa",
    liberadaParaObra: custos[obra.id]?.liberadaParaObra ?? false,
    tags: custos[obra.id]?.tags ?? [],
    valorObra: custos[obra.id]?.valorObra ?? null,
    dataConfirmacaoPagamento: detalhes[obra.id]?.pagamento.dataConfirmacao ?? null,
  }));
}

export function buscarCustosArmazenados(obraId: number): CustosObra | null {
  if (!obterObrasArmazenadas().some(obra => obra.id === obraId)) return null;
  const custos = lerDadosCenario<Record<number, CustosArmazenados>>(CHAVE_CUSTOS)[obraId];
  const detalhe = lerDadosCenario<Record<number, ObraDetalhe>>("mock_detalhes_v1")[obraId];
  const custoMaoObra = custos?.custoMaoObra ?? null;
  const custoInsumos = custos?.custoInsumos ?? null;
  const valorObra = custos?.valorObra ?? null;
  return {
    obraId, custoMaoObra, custoInsumos, valorObra,
    dataConfirmacaoPagamento: detalhe?.pagamento.dataConfirmacao ?? null,
    colunaFinanceira: custos?.colunaFinanceira ?? "ObraAvulsa",
    liberadaParaObra: custos?.liberadaParaObra ?? false,
    tags: custos?.tags ?? [],
    precificacaoCompleta: custoMaoObra !== null && custoInsumos !== null && valorObra !== null,
    materiais: obterMateriaisArmazenados().filter(item => item.obraId === obraId).map(item => ({
      id: item.id, produtoNome: item.produtoNome, quantidade: item.quantidade, custoUnitario: item.custoUnitario,
    })),
  };
}

export function atualizarCustosArmazenados(obraId: number, payload: AtualizarCustosPayload): CustosObra | null {
  const anterior = buscarCustosArmazenados(obraId);
  if (!anterior) return null;
  const mapa = lerDadosCenario<Record<number, CustosArmazenados>>(CHAVE_CUSTOS);
  const custos: CustosArmazenados = {
    custoMaoObra: payload.custoMaoObra ?? anterior.custoMaoObra,
    custoInsumos: payload.custoInsumos ?? anterior.custoInsumos,
    valorObra: payload.valorObra ?? anterior.valorObra,
    colunaFinanceira: payload.colunaFinanceira ?? anterior.colunaFinanceira,
    liberadaParaObra: payload.liberadaParaObra ?? anterior.liberadaParaObra,
    tags: payload.tags === undefined ? anterior.tags : TAG_FINANCEIRA_IDS.filter(tag => payload.tags!.includes(tag)),
  };
  mapa[obraId] = custos;
  salvarDadosCenario(CHAVE_CUSTOS, mapa);
  if (payload.dataConfirmacaoPagamento) {
    const detalhes = lerDadosCenario<Record<number, ObraDetalhe>>("mock_detalhes_v1");
    detalhes[obraId].pagamento.dataConfirmacao = payload.dataConfirmacaoPagamento;
    salvarDadosCenario("mock_detalhes_v1", detalhes);
  }
  const relatorios = lerDadosCenario<Record<number, ApuracaoFinanceiraEntrada>>("mock_relatorios_v1");
  const custoTotal = (custos.custoMaoObra ?? 0) + (custos.custoInsumos ?? 0);
  const receita = custos.valorObra ?? 0;
  relatorios[obraId] = {
    obraId, custoTotal, receita, lucro: receita - custoTotal,
    itens: [{ descricao: "Mão de Obra e Equipes", valor: custos.custoMaoObra ?? 0 }, { descricao: "Insumos e Materiais de Instalação", valor: custos.custoInsumos ?? 0 }],
  };
  salvarDadosCenario("mock_relatorios_v1", relatorios);
  return buscarCustosArmazenados(obraId);
}

export function apurarDreArmazenado(obraId: number): { status: number; corpo: DREObra | { error: { code: string; message: string } } } {
  const obra = obterObrasArmazenadas().find(item => item.id === obraId);
  if (!obra) return { status: 404, corpo: { error: { code: "OBRA_NOT_FOUND", message: `Obra ${obraId} não encontrada.` } } };
  const custos = buscarCustosArmazenados(obraId);
  if (obra.status !== "Concluido") return { status: 400, corpo: { error: { code: "VALIDATION_ERROR", message: "A apuração consolidada do DRE exige obra concluída." } } };
  if (!custos?.precificacaoCompleta) return { status: 400, corpo: { error: { code: "VALIDATION_ERROR", message: "A precificação da obra está incompleta." } } };
  return { status: 200, corpo: calcularDRE(obraId, custos, obra.status, custos.precificacaoCompleta) };
}

export function obterRelatorioArmazenado(obraId: number): RelatorioCusto | null {
  const custos = buscarCustosArmazenados(obraId);
  if (!custos) return null;
  return {
    obraId, custoMaoObra: custos.custoMaoObra ?? 0, custoInsumos: custos.custoInsumos ?? 0,
    custoTotal: (custos.custoMaoObra ?? 0) + (custos.custoInsumos ?? 0),
    balancoMateriais: obterMateriaisArmazenados().filter(item => item.obraId === obraId).map(item => ({
      tipo: item.produtoNome, quantidadeComprada: item.quantidade, quantidadeUtilizada: item.quantidadeUtilizada ?? null,
    })),
  };
}
