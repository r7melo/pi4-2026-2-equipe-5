import { z } from "zod";
import type { BadgeVariante } from "@/shared/components/ui/Badge";
import { dataCivilValida } from "@/shared/lib/datas/civil";
import { COLUNA_FINANCEIRA_IDS, TAG_FINANCEIRA_IDS, type CardFinanceiro, type ColunaFinanceira, type TagFinanceira } from "@/shared/types/relatorios";

export const COLUNAS_FINANCEIRO = [
  { id: "ObraAvulsa", titulo: "Obra avulsa", corDestaque: "border-t-info" },
  { id: "ObraComPagamentoEntrada", titulo: "Obra com pagamento de entrada", corDestaque: "border-t-warning" },
  { id: "ObraComPagamentoAposInstalacao", titulo: "Obra com pagamento após instalação", corDestaque: "border-t-accent" },
  { id: "PagamentoAposInstalacao", titulo: "Pagamento após instalação", corDestaque: "border-t-success" },
] as const satisfies ReadonlyArray<{ id: ColunaFinanceira; titulo: string; corDestaque: string }>;

export const TAGS_FINANCEIRO = [
  { id: "ContratoAssinado", rotulo: "Contrato assinado", variante: "info" },
  { id: "AnaliseCredito", rotulo: "Análise de crédito", variante: "warning" },
  { id: "AgEmissaoNF", rotulo: "Ag. emissão NF", variante: "accent" },
  { id: "RegUCLibParecer", rotulo: "Reg UC + Lib. Parecer", variante: "info" },
  { id: "AgLiberacaoPagamento", rotulo: "Ag. Liberação/Pagamento", variante: "warning" },
  { id: "Definitivo", rotulo: "Definitivo", variante: "success" },
] as const satisfies ReadonlyArray<{ id: TagFinanceira; rotulo: string; variante: BadgeVariante }>;

export const cardFinanceiroSchema = z.object({
  obraId: z.number().int().positive().refine(Number.isSafeInteger),
  clienteNome: z.string().min(1),
  status: z.string().min(1),
  subStatusPosObra: z.string().nullish(),
  colunaFinanceira: z.enum(COLUNA_FINANCEIRA_IDS),
  liberadaParaObra: z.boolean(),
  tags: z.array(z.enum(TAG_FINANCEIRA_IDS)).refine(tags => new Set(tags).size === tags.length),
  valorObra: z.number().nonnegative().nullable(),
  dataConfirmacaoPagamento: z.string().refine(dataCivilValida).nullable(),
});
export const quadroFinanceiroSchema = z.array(cardFinanceiroSchema);

export function agruparCardsPorColuna(cards: readonly CardFinanceiro[]): Record<ColunaFinanceira, CardFinanceiro[]> {
  const grupos: Record<ColunaFinanceira, CardFinanceiro[]> = {
    ObraAvulsa: [], ObraComPagamentoEntrada: [], ObraComPagamentoAposInstalacao: [], PagamentoAposInstalacao: [],
  };
  for (const card of cards) grupos[card.colunaFinanceira].push(card);
  return grupos;
}

function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

export function filtrarCardsFinanceiro(cards: readonly CardFinanceiro[], busca = "", tag?: TagFinanceira): CardFinanceiro[] {
  const termo = normalizarBusca(busca);
  return cards.filter(card => (!tag || card.tags.includes(tag)) && (
    !termo || normalizarBusca(card.clienteNome).includes(termo) || `#${card.obraId}`.includes(termo)
  ));
}

export function alternarTagFinanceira(tags: readonly TagFinanceira[], tag: TagFinanceira): TagFinanceira[] {
  const ativas = new Set(tags);
  if (ativas.has(tag)) ativas.delete(tag);
  else ativas.add(tag);
  return TAGS_FINANCEIRO.filter(item => ativas.has(item.id)).map(item => item.id);
}

export function rotuloTagFinanceira(tag: TagFinanceira): string {
  return TAGS_FINANCEIRO.find(item => item.id === tag)!.rotulo;
}

export function rotuloColunaFinanceira(coluna: ColunaFinanceira): string {
  return COLUNAS_FINANCEIRO.find(item => item.id === coluna)!.titulo;
}
