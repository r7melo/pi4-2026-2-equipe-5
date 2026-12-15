import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";

const estado = vi.hoisted(() => ({ perfil: "Financeiro" as string | null, dados: {} as Record<string, unknown> }));
vi.mock("../core/auth", () => ({ resolverUsuarioAutenticadoMock: () => estado.perfil ? { perfil: { nomePerfil: estado.perfil } } : undefined }));
vi.mock("../core/estadoCenario", () => ({
  lerDadosCenario: (chave: string) => structuredClone(estado.dados[chave]),
  salvarDadosCenario: (chave: string, dados: unknown) => { estado.dados[chave] = structuredClone(dados); },
}));
vi.mock("../dados/obras", () => ({ obterObrasArmazenadas: () => [{ id: 169, clienteNome: "Cliente teste", status: "EmAndamento" }] }));
vi.mock("../dados/materiais", () => ({ obterMateriaisArmazenados: () => [] }));
vi.mock("../dados/detalhes", () => ({ obterDetalhesArmazenados: () => estado.dados.mock_detalhes_v1 }));

import { registrarFinanceiro } from "./financeiro";
import { camposFluxoFinanceiroSchema } from "../core/contratosCenario";

describe("mock financeiro respeita permissões e atualização parcial do fluxo", () => {
  const api = axios.create();
  let mock: MockAdapter;
  beforeEach(() => {
    estado.perfil = "Financeiro";
    estado.dados = {
      mock_custos_obras_v1: { 169: { custoMaoObra: 1000, custoInsumos: 2000, valorObra: 8000 } },
      mock_detalhes_v1: { 169: { pagamento: { dataConfirmacao: "2026-12-15" } } },
      mock_relatorios_v1: {},
    };
    mock = new MockAdapter(api);
    registrarFinanceiro(mock);
  });
  afterEach(() => mock.restore());

  it("mantém compatibilidade com cenários sem os novos campos", async () => {
    expect(camposFluxoFinanceiroSchema.safeParse({}).success).toBe(true);
    const { data } = await api.get("/financeiro/quadro");
    expect(data).toEqual([{
      obraId: 169, clienteNome: "Cliente teste", status: "EmAndamento", colunaFinanceira: "ObraAvulsa",
      liberadaParaObra: false, tags: [], valorObra: 8000, dataConfirmacaoPagamento: "2026-12-15",
    }]);
  });

  it("persiste coluna, liberação e tags, sem apagar custos ou data omitidos", async () => {
    const fluxo = { colunaFinanceira: "ObraComPagamentoEntrada", liberadaParaObra: true, tags: ["Definitivo", "ContratoAssinado"] };
    await api.post("/obras/169/custos", fluxo);
    const { data } = await api.get("/obras/169/custos");
    expect(data).toMatchObject({ ...fluxo, tags: ["ContratoAssinado", "Definitivo"], custoMaoObra: 1000, custoInsumos: 2000, valorObra: 8000, dataConfirmacaoPagamento: "2026-12-15" });
    expect((await api.get("/financeiro/quadro")).data[0]).toMatchObject({ colunaFinanceira: fluxo.colunaFinanceira, tags: ["ContratoAssinado", "Definitivo"], liberadaParaObra: true });
    await api.post("/obras/169/custos", { valorObra: 9000, custoMaoObra: null });
    expect((await api.get("/obras/169/custos")).data).toMatchObject({ custoMaoObra: 1000, tags: ["ContratoAssinado", "Definitivo"], liberadaParaObra: true, colunaFinanceira: fluxo.colunaFinanceira });
    await api.post("/obras/169/custos", { tags: [], liberadaParaObra: false });
    expect((await api.get("/financeiro/quadro")).data[0]).toMatchObject({ tags: [], liberadaParaObra: false, colunaFinanceira: fluxo.colunaFinanceira, valorObra: 9000 });
  });

  it("substitui o conjunto inteiro de tags em vez de acumular tags anteriores", async () => {
    await api.post("/obras/169/custos", { tags: ["ContratoAssinado", "Definitivo"] });
    await api.post("/obras/169/custos", { tags: ["AnaliseCredito"] });
    expect((await api.get("/obras/169/custos")).data.tags).toEqual(["AnaliseCredito"]);
  });

  it.each(["Administrador", "Financeiro"])("permite leitura de quadro e custos para %s", async perfil => {
    estado.perfil = perfil;
    expect((await api.get("/financeiro/quadro")).status).toBe(200);
    expect((await api.get("/obras/169/custos")).status).toBe(200);
  });

  it.each(["Administrador", "Engenharia"])("recusa escrita de %s com 403 e mantém os dados", async perfil => {
    estado.perfil = perfil;
    const anterior = structuredClone(estado.dados);
    await expect(api.post("/obras/169/custos", { tags: ["Definitivo"] })).rejects.toMatchObject({ response: { status: 403 } });
    expect(estado.dados).toEqual(anterior);
  });

  it.each([[null, 401], ["Engenharia", 403], ["InstaladorCampo", 403]] as const)("recusa consulta de %s com %s", async (perfil, status) => {
    estado.perfil = perfil;
    await expect(api.get("/financeiro/quadro")).rejects.toMatchObject({ response: { status } });
  });

  it.each([{ colunaFinanceira: "Invalida" }, { tags: ["Invalida"] }, { tags: ["Definitivo", "Definitivo"] }, { liberadaParaObra: "true" }])("valida os novos campos: %j", async payload => {
    await expect(api.post("/obras/169/custos", payload)).rejects.toMatchObject({ response: { status: 400 } });
  });
});
