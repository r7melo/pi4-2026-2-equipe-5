import { describe, expect, it } from "vitest";
import { cenarioSchema } from "./contratosCenario";
import { gerarDadosCenario } from "../dados/gerarCenario";
function cenario() {
  return { versao: 1, massa: 3, geracao: crypto.randomUUID(), revisao: 0, dataBase: "2026-12-04", dados: gerarDadosCenario("2026-12-04") };
}
describe("datas do cenário persistido", () => {
  it("aceita sementes e mantém tipo de transição explícito", () => {
    const novo = cenario();
    expect(cenarioSchema.safeParse(novo).success).toBe(true);
    const historico = JSON.parse(novo.dados.mock_historico) as { tipoAcao: string }[];
    expect(historico.some(e => e.tipoAcao === "MudancaStatus")).toBe(true);
    expect(historico.some(e => e.tipoAcao === "Cadastro")).toBe(true);
    expect(historico.every(e => Boolean(e.tipoAcao))).toBe(true);
  });
  it.each([
    ["mock_obras_v3", "dataFimEstimada", "2026-02-30"],
    ["mock_obras_v3", "dataFimReal", "2026-02-30"],
    ["mock_detalhes_v1", "dataInicioEstimada", "2026-02-30"],
    ["mock_detalhes_v1", "dataInicioReal", "2026-02-30"],
    ["mock_programacoes_v4", "dataInicio", "2026-02-30"],
    ["mock_historico", "dataAlteracao", "2026-02-30T12:00:00Z"],
    ["mock_comentarios", "dataRegistro", "2026-12-04T12:00:00"],
    ["mock_custos_obras_v1", "dataConfirmacaoPagamento", "2026-02-30"],
  ])("rejeita %s.%s inválido sem normalizar", (chave, campo, valor) => {
    const novo = cenario();
    const dados = JSON.parse(novo.dados[chave]) as Record<string, Record<string, unknown>>;
    Object.values(dados)[0][campo] = valor;
    novo.dados[chave] = JSON.stringify(dados);
    expect(cenarioSchema.safeParse(novo).success).toBe(false);
    expect(JSON.parse(novo.dados[chave])).toEqual(dados);
  });
  it("rejeita histórico sem tipoAcao, sem tentar converter o formato antigo", () => {
    const novo = cenario();
    const eventos = JSON.parse(novo.dados.mock_historico) as { tipoAcao?: string }[];
    delete eventos[0].tipoAcao;
    novo.dados.mock_historico = JSON.stringify(eventos);
    expect(cenarioSchema.safeParse(novo).success).toBe(false);
  });
  it("bloqueia cenário com links do prazo antigo e aceita somente trinta dias", () => {
    const novo = cenario();
    const criadoEm = Date.parse("2026-12-04T12:00:00Z");
    const link = { token: "g86_" + "a".repeat(32), usuarioId: 1, dataInicio: "2026-12-01", dataFim: "2026-12-31", criadoEm, expiraEm: new Date(criadoEm + 7 * 86400000).toISOString() };
    novo.dados.mock_links_cronograma_v1 = JSON.stringify([link]);
    expect(cenarioSchema.safeParse(novo).success).toBe(false);
    link.expiraEm = new Date(criadoEm + 30 * 86400000).toISOString();
    novo.dados.mock_links_cronograma_v1 = JSON.stringify([link]);
    expect(cenarioSchema.safeParse(novo).success).toBe(true);
  });
  it("distingue null permitido de calendário impossível, incluindo confirmação de pagamento", () => {
    const novo = cenario();
    const detalhes = JSON.parse(novo.dados.mock_detalhes_v1) as Record<string, { dataFimEstimada: string | null; pagamento: { dataConfirmacao?: string | null } }>;
    const primeiro = Object.values(detalhes)[0];
    primeiro.dataFimEstimada = null;
    primeiro.pagamento.dataConfirmacao = null;
    novo.dados.mock_detalhes_v1 = JSON.stringify(detalhes);
    expect(cenarioSchema.safeParse(novo).success).toBe(true);
    primeiro.pagamento.dataConfirmacao = "2026-02-30";
    novo.dados.mock_detalhes_v1 = JSON.stringify(detalhes);
    expect(cenarioSchema.safeParse(novo).success).toBe(false);
  });
});
