import { afterEach, describe, expect, it } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/shared/api/api";
import { COLUNA_FINANCEIRA_IDS, TAG_FINANCEIRA_IDS, type CardFinanceiro } from "@/shared/types/relatorios";
import { atualizarCustosObra, listarQuadroFinanceiro } from "../services/custosObra";
import { agruparCardsPorColuna, alternarTagFinanceira, COLUNAS_FINANCEIRO, filtrarCardsFinanceiro, quadroFinanceiroSchema, rotuloColunaFinanceira, rotuloTagFinanceira, TAGS_FINANCEIRO } from "./quadroFinanceiro";

const card: CardFinanceiro = {
  obraId: 169, clienteNome: "João da Silva", status: "EmAndamento", subStatusPosObra: null,
  colunaFinanceira: "ObraAvulsa", liberadaParaObra: false, tags: ["ContratoAssinado", "AnaliseCredito"],
  valorObra: 25000, dataConfirmacaoPagamento: "2026-12-15",
};
const cards: CardFinanceiro[] = [card, {
  ...card, obraId: 170, clienteNome: "Maria", colunaFinanceira: "PagamentoAposInstalacao", tags: ["Definitivo"],
}];

describe("contrato e regras do quadro financeiro #169", () => {
  it("define exatamente quatro colunas e seis tags na ordem e com os rótulos da issue", () => {
    expect(COLUNAS_FINANCEIRO.map(item => item.id)).toEqual(COLUNA_FINANCEIRA_IDS);
    expect(COLUNA_FINANCEIRA_IDS.map(rotuloColunaFinanceira)).toEqual([
      "Obra avulsa", "Obra com pagamento de entrada", "Obra com pagamento após instalação", "Pagamento após instalação",
    ]);
    expect(TAGS_FINANCEIRO.map(item => item.id)).toEqual(TAG_FINANCEIRA_IDS);
    expect(TAG_FINANCEIRA_IDS.map(rotuloTagFinanceira)).toEqual([
      "Contrato assinado", "Análise de crédito", "Ag. emissão NF", "Reg UC + Lib. Parecer", "Ag. Liberação/Pagamento", "Definitivo",
    ]);
    expect(TAGS_FINANCEIRO.every(item => ["info", "warning", "success", "accent", "neutral", "destructive"].includes(item.variante))).toBe(true);
  });

  it("agrupa cada card em sua coluna, mantendo as colunas vazias e a entrada intacta", () => {
    const entrada = structuredClone(cards);
    const grupos = agruparCardsPorColuna(cards);
    expect(Object.keys(grupos)).toEqual(COLUNA_FINANCEIRA_IDS);
    expect(grupos.ObraAvulsa).toEqual([card]);
    expect(grupos.PagamentoAposInstalacao).toEqual([cards[1]]);
    expect(grupos.ObraComPagamentoEntrada).toEqual([]);
    expect(grupos.ObraComPagamentoAposInstalacao).toEqual([]);
    expect(cards).toEqual(entrada);
    expect(Object.values(agruparCardsPorColuna([]))).toEqual([[], [], [], []]);
    const todas = COLUNA_FINANCEIRA_IDS.map(colunaFinanceira => ({ ...card, colunaFinanceira }));
    expect(Object.values(agruparCardsPorColuna(todas)).map(grupo => grupo.length)).toEqual([1, 1, 1, 1]);
  });

  it("busca cliente sem distinguir acentos/maiúsculas, #obraId e combina com a tag", () => {
    expect(filtrarCardsFinanceiro(cards, " JOAO ")).toEqual([card]);
    expect(filtrarCardsFinanceiro(cards, "#170")).toEqual([cards[1]]);
    expect(filtrarCardsFinanceiro(cards, "169")).toEqual([card]);
    expect(filtrarCardsFinanceiro(cards, "", "Definitivo")).toEqual([cards[1]]);
    expect(filtrarCardsFinanceiro(cards, "silva", "ContratoAssinado")).toEqual([card]);
    expect(filtrarCardsFinanceiro(cards, "silva", "Definitivo")).toEqual([]);
    expect(filtrarCardsFinanceiro(cards, "inexistente")).toEqual([]);
    expect(filtrarCardsFinanceiro(cards)).toEqual(cards);
  });

  it("alterna tags sem duplicatas, preserva a ordem canônica e não modifica a entrada", () => {
    const entrada = ["Definitivo", "AnaliseCredito", "AnaliseCredito"] as const;
    expect(alternarTagFinanceira(entrada, "ContratoAssinado")).toEqual(["ContratoAssinado", "AnaliseCredito", "Definitivo"]);
    expect(alternarTagFinanceira(entrada, "AnaliseCredito")).toEqual(["Definitivo"]);
    expect(alternarTagFinanceira(["Definitivo"], "Definitivo")).toEqual([]);
    expect(alternarTagFinanceira([], "RegUCLibParecer")).toEqual(["RegUCLibParecer"]);
    expect(entrada).toEqual(["Definitivo", "AnaliseCredito", "AnaliseCredito"]);
  });

  it("valida o payload real, valores nulos, substatus opcional e todas as tags simultâneas", () => {
    expect(quadroFinanceiroSchema.parse(cards)).toEqual(cards);
    const { subStatusPosObra: _substatus, ...semSubstatus } = card;
    expect(quadroFinanceiroSchema.safeParse([{ ...semSubstatus, valorObra: null, dataConfirmacaoPagamento: null, tags: [...TAG_FINANCEIRA_IDS] }]).success).toBe(true);
    expect(quadroFinanceiroSchema.safeParse([]).success).toBe(true);
  });

  it.each([
    { colunaFinanceira: "Inexistente" }, { tags: ["Invalida"] }, { tags: ["Definitivo", "Definitivo"] },
    { liberadaParaObra: "false" }, { obraId: "169" }, { valorObra: "25000" }, { valorObra: -1 },
    { dataConfirmacaoPagamento: "2026-02-30" }, { clienteNome: "" }, { tags: undefined },
  ])("recusa dados fora do contrato: %j", campos => {
    expect(quadroFinanceiroSchema.safeParse([{ ...card, ...campos }]).success).toBe(false);
  });
});

describe("serviço do quadro usa o contrato HTTP real", () => {
  let mock: MockAdapter | undefined;
  afterEach(() => mock?.restore());

  it("faz GET /financeiro/quadro e valida a resposta antes de entregá-la", async () => {
    mock = new MockAdapter(api);
    mock.onGet("/financeiro/quadro").reply(200, cards);
    await expect(listarQuadroFinanceiro()).resolves.toEqual(cards);
    mock.onGet("/financeiro/quadro").reply(200, [{ ...card, colunaFinanceira: "Invalida" }]);
    await expect(listarQuadroFinanceiro()).rejects.toMatchObject({ name: "ZodError" });
    mock.onGet("/financeiro/quadro").reply(200, { itens: cards });
    await expect(listarQuadroFinanceiro()).rejects.toMatchObject({ name: "ZodError" });
  });

  it("envia somente os campos fornecidos no POST de custos, incluindo false e tags vazias", async () => {
    mock = new MockAdapter(api);
    const payload = { colunaFinanceira: "PagamentoAposInstalacao" as const, liberadaParaObra: false, tags: [] };
    mock.onPost("/obras/169/custos", payload).reply(200, { obraId: 169, ...payload });
    await expect(atualizarCustosObra(169, payload)).resolves.toMatchObject({ obraId: 169, ...payload });
    expect(JSON.parse(mock.history.post[0].data)).toEqual(payload);
  });
});
