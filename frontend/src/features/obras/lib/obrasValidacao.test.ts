import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { formatarCpfCnpj, formatarTelefone } from "@/shared/lib/validacoesDocumento";
import { api } from "@/shared/api/api";
import { registrarObras } from "@/shared/api/mock/handlers/obras";
import { coordenarTransporteMock } from "@/shared/api/mock/core/coordenacao";
import { geracaoCenario, iniciarCenario } from "@/shared/api/mock/core/estadoCenario";
import { clientesCenario, detalheCenario } from "@/shared/api/mock/dados/detalhes";
import { MOCK_USUARIOS } from "@/shared/api/mock/dados/usuarios";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { novaObraSchema } from "@/shared/types/obrasCadastro";
import { novaObraSchema as novaObraSchemaFeature } from "@/features/obras/types/obrasCadastro";
import { editarObraFormSchema, mapearValoresFormularioObra, mapearPayloadEdicaoObra } from "@/features/obras/lib/editarObraFormulario";
import { atualizarObra, buscarObra, criarObra, listarObras } from "@/features/obras/services/obras";
import { listarClientes } from "@/features/obras/services/clientes";
import { descreverEventoHistorico, montarTimelineCronologica } from "@/features/obras/lib/timelineObra";
import { isRotaAutorizadaParaPerfil, obterELimparRotaRetorno } from "@/shared/lib/rotasSessao";
import { capturarSessaoOperacional } from "@/shared/lib/sessaoOperacao";
import type { ObraDetalhe } from "@/features/obras/types/obras";
import type { Usuario } from "@/shared/types/autorizacao";

function criarStorageMemoria(): Storage {
  const mapa = new Map<string, string>();
  return {
    get length() {
      return mapa.size;
    },
    clear() {
      mapa.clear();
    },
    getItem(chave: string) {
      return mapa.get(chave) ?? null;
    },
    key(indice: number) {
      return Array.from(mapa.keys())[indice] ?? null;
    },
    removeItem(chave: string) {
      mapa.delete(chave);
    },
    setItem(chave: string, valor: string) {
      mapa.set(chave, String(valor));
    },
  };
}

const usuarioAdminTeste: Usuario = MOCK_USUARIOS["admin@admin.com"];

describe("Validação e Criação de Obras (Frente Obras - 02 Railton)", () => {
  it("deve formatar corretamente CPF (11 dígitos) e CNPJ (14 dígitos)", () => {
    expect(formatarCpfCnpj("12345678901")).toBe("123.456.789-01");
    expect(formatarCpfCnpj("12345678000195")).toBe("12.345.678/0001-95");
    expect(formatarCpfCnpj("")).toBe("");
  });

  it("deve formatar corretamente Telefone (10 e 11 dígitos)", () => {
    expect(formatarTelefone("88999998888")).toBe("(88) 99999-8888");
    expect(formatarTelefone("8833334444")).toBe("(88) 3333-4444");
    expect(formatarTelefone("")).toBe("");
  });
});

describe("novaObraSchema com cliente existente e contrato atual", () => {
  const baseExistente = {
    clienteId: "1",
    quantidadePaineis: "16",
    quantidadeInversores: "2",
    dataInicioEstimada: "2026-11-10",
    dataFimEstimada: "2026-11-25",
    categoria: "Residencial" as const,
    prazoContratualDias: "30",
    endereco: "Rua 1, 100",
  };

  it("mantém referência única com a feature e valida cliente existente com coerção numérica", () => {
    expect(novaObraSchema).toBe(novaObraSchemaFeature);

    const valido = novaObraSchema.parse(baseExistente);
    expect(valido.clienteId).toBe(1);
    expect(valido.quantidadePaineis).toBe(16);
    expect(valido.quantidadeInversores).toBe(2);
    expect(valido.prazoContratualDias).toBe(30);

    const semCliente = novaObraSchema.safeParse({ ...baseExistente, clienteId: undefined });
    expect(semCliente.success).toBe(false);
    expect(novaObraSchema.safeParse({ ...baseExistente, prazoContratualDias: 1.5 }).success).toBe(false);
    expect(novaObraSchema.parse({ ...baseExistente, descricao: "  Acesso pelo portão  " }).descricao).toBe("Acesso pelo portão");
  });

  it("rejeita cliente novo e prazo aninhado, e mantém validação de datas", () => {
    expect(novaObraSchema.safeParse({ ...baseExistente, clienteId: undefined, cliente: { nome: "Novo cliente" } }).success).toBe(false);
    expect(novaObraSchema.safeParse({ ...baseExistente, prazoContratualDias: undefined, pagamento: { prazoContratualDias: 30 } }).success).toBe(false);
    const datasInvertidas = novaObraSchema.safeParse({ ...baseExistente, dataFimEstimada: "2026-11-01" });
    expect(datasInvertidas.success).toBe(false);
    if (!datasInvertidas.success) {
      expect(datasInvertidas.error.issues.some((i) => i.message === "Data Final menor que Data Inicial")).toBe(true);
    }
  });
});

describe("mapearValoresFormularioObra e editarObraFormSchema", () => {
  it("não inventa prazo ao editar detalhe incompleto nem exige preencher o campo ausente", () => {
    const obra: ObraDetalhe = { id: 1, status: "MaterialComprado", cliente: { id: 1, nome: "Teste", cidade: "Itu" }, endereco: "Rua Teste", categoria: "Residencial", quantidadePaineis: 9, quantidadeInversores: 1, dataInicioEstimada: null, dataFimEstimada: null, pagamento: { id: 1, prazoContratualDias: 30 } };
    Reflect.deleteProperty(obra.pagamento, "prazoContratualDias");
    const valores = mapearValoresFormularioObra(obra);
    expect(valores.prazoContratualDias).toBeUndefined();
    expect(editarObraFormSchema.safeParse(valores).success).toBe(true);
    expect(editarObraFormSchema.safeParse({ ...valores, prazoContratualDias: 45 }).success).toBe(true);
  });

  it("mapeia os 9 campos iniciais com datas civis exatas e preserva quantidadeInversores=0", () => {
    const obra: ObraDetalhe = {
      id: 301,
      status: "MaterialComprado",
      dataInicioEstimada: "2026-11-10",
      dataFimEstimada: "2026-11-25",
      cliente: { id: 1, nome: "Cliente Alfa", cidade: "Campinas" },
      pagamento: { id: 1301, prazoContratualDias: 45, dataConfirmacao: "2026-11-01" },
      categoria: "Comercial",
      endereco: "Rua das Flores, 50",
      descricao: "Acesso pela portaria B",
      quantidadePaineis: 32,
      quantidadeInversores: 0,
    };

    expect(() => mapearValoresFormularioObra({ ...obra, dataInicioEstimada: "2026-11-10T00:00:00Z" })).toThrow();
    expect(mapearValoresFormularioObra(obra)).toEqual({
      cidade: "Campinas",
      endereco: "Rua das Flores, 50",
      categoria: "Comercial",
      quantidadePaineis: 32,
      quantidadeInversores: 0,
      prazoContratualDias: 45,
      dataInicioEstimada: "2026-11-10",
      dataFimEstimada: "2026-11-25",
      descricao: "Acesso pela portaria B",
    });
  });

  it("aplica fallbacks para campos ausentes ou categoria fora do par permitido e valida schema", () => {
    const obraParcial: ObraDetalhe = {
      id: 302,
      status: "NoDeposito",
      dataInicioEstimada: "",
      dataFimEstimada: "",
      cliente: { id: 2, nome: "Cliente Beta", cidade: null },
      pagamento: { id: 1302, prazoContratualDias: 30 },
      categoria: "Industrial",
      descricao: null,
    };

    const valores = mapearValoresFormularioObra(obraParcial);
    expect(valores).toEqual({
      cidade: "",
      endereco: "",
      categoria: "",
      quantidadePaineis: undefined,
      quantidadeInversores: undefined,
      prazoContratualDias: 30,
      dataInicioEstimada: "",
      dataFimEstimada: "",
      descricao: "",
    });

    expect(editarObraFormSchema.safeParse({ ...valores, cidade: "Itu", endereco: "Rua 10, 200" }).success).toBe(true);
    expect(editarObraFormSchema.safeParse({ ...valores, cidade: "A", endereco: "Rua 10, 200" }).success).toBe(false);
    expect(editarObraFormSchema.safeParse({ ...valores, cidade: "Itu", endereco: "Rua 10, 200", quantidadePaineis: 0 }).success).toBe(false);
    expect(editarObraFormSchema.safeParse({ ...valores, cidade: "Itu", endereco: "Rua 10, 200", quantidadePaineis: 2.5 }).success).toBe(false);
    expect(editarObraFormSchema.safeParse({ ...valores, cidade: "Itu", endereco: "Rua 10, 200", prazoContratualDias: 0 }).success).toBe(false);
  });
  it('mantém null como ausência e omite campos vazios no JSON de edição', () => {
    const obra: ObraDetalhe = { id: 1, status: 'MaterialComprado', cliente: { id: 1, nome: 'Teste', cidade: null },
      endereco: null, categoria: null, quantidadePaineis: null, quantidadeInversores: null,
      pagamento: { id: 1, prazoContratualDias: null }, dataInicioEstimada: null, dataFimEstimada: null };
    const campos = editarObraFormSchema.parse(mapearValoresFormularioObra(obra));
    expect(campos.quantidadePaineis).toBeUndefined();
    expect(campos.quantidadeInversores).toBeUndefined();
    expect(campos.prazoContratualDias).toBeUndefined();
    expect(JSON.parse(JSON.stringify(mapearPayloadEdicaoObra({ ...campos, descricao: 'Observação sem inventar dados' }))))
      .toEqual({ descricao: 'Observação sem inventar dados' });
    expect(mapearPayloadEdicaoObra({ ...campos, quantidadeInversores: 0 }).quantidadeInversores).toBe(0);
  });
});

describe("criarObra e atualizarObra integrados ao handler real registrarObras", () => {
  let adapterOriginal: typeof api.defaults.adapter;
  let mock: MockAdapter | undefined;

  beforeEach(async () => {
    const localStorageMem = criarStorageMemoria();
    const sessionStorageMem = criarStorageMemoria();
    vi.stubGlobal("localStorage", localStorageMem);
    vi.stubGlobal("sessionStorage", sessionStorageMem);
    vi.stubGlobal("navigator", {
      locks: {
        request: (_nome: string, _opcoes: unknown, tarefa: () => Promise<unknown> | unknown) => Promise.resolve(tarefa()),
      },
    });
    vi.stubGlobal("window", {
      localStorage: localStorageMem,
      sessionStorage: sessionStorageMem,
      dispatchEvent: vi.fn(),
      location: { pathname: "/obras/301", search: "" },
    });

    adapterOriginal = api.defaults.adapter;
    mock = new MockAdapter(api);
    registrarObras(mock);
    coordenarTransporteMock();
    await iniciarCenario();
  });

  afterEach(() => {
    useAuthStore.getState().logout();
    mock?.restore();
    api.defaults.adapter = adapterOriginal;
    vi.unstubAllGlobals();
  });

  function autenticarSessao(email = usuarioAdminTeste.email): void {
    const token = `mock_jwt_token_${btoa(email)}_${Date.now()}_v0_a0_g${geracaoCenario()}`;
    useAuthStore.getState().login(token, usuarioAdminTeste, "2099-01-01T00:00:00Z");
  }

  it("rejeita POST /obras com 401 quando não há token autenticado e descarta sessão anterior", async () => {
    await expect(
      criarObra({
        clienteId: 1,
        endereco: "Rua 1, 100",
        categoria: "Residencial",
        quantidadePaineis: 12,
        quantidadeInversores: 1,
        dataInicioEstimada: "2026-12-01",
        dataFimEstimada: "2026-12-10",
        prazoContratualDias: 30,
      }),
    ).rejects.toMatchObject({ response: { status: 401 } });
  });

  it("preserva o 401 de conta inexistente, encerra a sessão e bloqueia a escrita", async () => {
    autenticarSessao("conta-inexistente@exemplo.com");
    const enderecoAntes = detalheCenario(301)?.endereco;

    await expect(atualizarObra(301, { endereco: "Alteração não autorizada" })).rejects.toMatchObject({
      response: { status: 401, data: { error: { code: "UNAUTHORIZED" } } },
    });

    expect(useAuthStore.getState().token).toBeNull();
    expect(obterELimparRotaRetorno("Administrador")).toBe("/obras/301");
    expect(detalheCenario(301)?.endereco).toBe(enderecoAntes);
    expect(mock?.history.put).toHaveLength(0);
  });

  it("cria obra apenas com cliente existente em 201 repassando sessao403 e persistindo no cenário", async () => {
    autenticarSessao();
    const sessao = capturarSessaoOperacional();

    await expect(
      criarObra(
        {
          clienteId: 1,
          endereco: "Rua do Cenário 1, 100",
          categoria: "Comercial",
          quantidadePaineis: 18,
          quantidadeInversores: 2,
          dataInicioEstimada: "2026-12-01",
          dataFimEstimada: "2026-12-12",
          prazoContratualDias: 30,
        },
        sessao - 1,
      ),
    ).rejects.toThrow("Operação de uma sessão encerrada.");

    const criadaExistente = await criarObra(
      {
        clienteId: 1,
        endereco: "Rua do Cenário 1, 100",
        categoria: "Comercial",
        quantidadePaineis: 18,
        quantidadeInversores: 2,
        dataInicioEstimada: "2026-12-01",
        dataFimEstimada: "2026-12-12",
        prazoContratualDias: 30,
      },
      sessao,
    );

    expect(criadaExistente.id).toBeGreaterThan(300);
    expect(criadaExistente.clienteId).toBe(1);
    expect(criadaExistente.status).toBe("MaterialComprado");
    expect(detalheCenario(criadaExistente.id)?.quantidadePaineis).toBe(18);
    expect(criadaExistente.dataFimEstimada).toBe("2026-12-12");
    expect(detalheCenario(criadaExistente.id)?.quantidadeInversores).toBe(2);
    expect(detalheCenario(criadaExistente.id)?.pagamento).not.toHaveProperty("dataConfirmacao");
    expect(JSON.parse(mock!.history.post[0].data)).toMatchObject({ clienteId: 1, prazoContratualDias: 30 });
    expect(JSON.parse(mock!.history.post[0].data)).not.toHaveProperty("pagamento");
    expect(JSON.parse(mock!.history.post[0].data)).not.toHaveProperty("cliente");
    expect(mock?.history.post[0]).toMatchObject({
      url: "/obras",
      sessao403: sessao,
      suprimirToast403: true,
    });

    const totalClientesAntes = clientesCenario().length;
    const totalObrasAntes = (await listarObras()).total;
    await Promise.all([
      { cliente: { nome: "Cliente Novo Teste", cpfCnpj: "52998224725" }, pagamento: { prazoContratualDias: 25 } },
      { clienteId: 1, pagamento: { prazoContratualDias: 25 } },
    ].map(async legado => {
      await expect(api.post("/obras", { ...legado, categoria: "Residencial", quantidadePaineis: 10, quantidadeInversores: 1, endereco: "Rua A, 100", dataInicioEstimada: "2026-12-05", dataFimEstimada: "2026-12-15" })).rejects.toMatchObject({ response: { status: 400 } });
    }));
    expect(clientesCenario()).toHaveLength(totalClientesAntes);
    expect((await listarObras()).total).toBe(totalObrasAntes);
    expect((await buscarObra(criadaExistente.id)).cliente.id).toBe(1);
  });

  it("atualiza obra existente com PUT /obras/301 (200) e retorna 404 para obra inexistente", async () => {
    autenticarSessao();

    const atualizada = await atualizarObra(301, {
      cidade: "Valinhos",
      endereco: "Rua Atualizada, 321",
      categoria: "Comercial",
      quantidadePaineis: 27,
      quantidadeInversores: 2,
      dataInicioEstimada: "2026-12-02",
      dataFimEstimada: "2026-12-20",
      descricao: "Descrição atualizada",
      pagamento: { prazoContratualDias: 60 },
    });

    expect(atualizada.id).toBe(301);
    expect(atualizada.cliente.cidade).toBe("Valinhos");
    expect(atualizada.quantidadePaineis).toBe(27);
    expect(detalheCenario(301)?.endereco).toBe("Rua Atualizada, 321");

    await expect(atualizarObra(99999, { cidade: "Valinhos" })).rejects.toMatchObject({
      response: { status: 404, data: { error: { code: "OBRA_NOT_FOUND" } } },
    });
  });
});

describe("isRotaAutorizadaParaPerfil e obterELimparRotaRetorno", () => {
  beforeEach(() => {
    const sessionStorageMem = criarStorageMemoria();
    vi.stubGlobal("sessionStorage", sessionStorageMem);
    vi.stubGlobal("window", { sessionStorage: sessionStorageMem });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aplica a matriz de autorização para /cadastrarobra e /obras/301 nos 4 perfis e sem perfil", () => {
    expect(isRotaAutorizadaParaPerfil("/cadastrarobra", "Administrador")).toBe(true);
    expect(isRotaAutorizadaParaPerfil("/cadastrarobra", "Engenharia")).toBe(true);
    expect(isRotaAutorizadaParaPerfil("/cadastrarobra", "Financeiro")).toBe(false);
    expect(isRotaAutorizadaParaPerfil("/cadastrarobra", "InstaladorCampo")).toBe(false);
    expect(isRotaAutorizadaParaPerfil("/cadastrarobra", undefined)).toBe(false);

    expect(isRotaAutorizadaParaPerfil("/obras/301", "Administrador")).toBe(true);
    expect(isRotaAutorizadaParaPerfil("/obras/301", "Engenharia")).toBe(true);
    expect(isRotaAutorizadaParaPerfil("/obras/301", "Financeiro")).toBe(true);
    expect(isRotaAutorizadaParaPerfil("/obras/301", "InstaladorCampo")).toBe(false);
    expect(isRotaAutorizadaParaPerfil("/obras/301", undefined)).toBe(false);
  });

  it("limpa auth_return_url e redireciona para fallback seguro quando perfil não tem permissão", () => {
    expect(obterELimparRotaRetorno("Administrador", "/cadastrarobra")).toBe("/cadastrarobra");
    expect(obterELimparRotaRetorno("Engenharia", "/cadastrarobra")).toBe("/cadastrarobra");
    expect(obterELimparRotaRetorno("Financeiro", "/obras/301")).toBe("/obras/301");
    expect(obterELimparRotaRetorno("Financeiro", "/cadastrarobra")).toBe("/kanban");
    expect(obterELimparRotaRetorno("InstaladorCampo", "/cadastrarobra")).toBe("/linkparainstaladores");
    expect(obterELimparRotaRetorno("InstaladorCampo", "/obras/301")).toBe("/linkparainstaladores");

    sessionStorage.setItem("auth_return_url", "/cadastrarobra");
    expect(obterELimparRotaRetorno("Financeiro")).toBe("/kanban");
    expect(sessionStorage.getItem("auth_return_url")).toBeNull();
  });

  it("solicita pageSize=100 ao listar clientes para seleção de obra", async () => {
    const mock = new MockAdapter(api);
    let paramsCapturados: Record<string, unknown> | undefined;
    mock.onGet("/clientes").reply((config) => {
      paramsCapturados = config.params as Record<string, unknown> | undefined;
      return [
        200,
        {
          itens: [{ id: 10, nome: "Cliente Sem Endereço", cidade: "", endereco: "" }],
        },
      ];
    });
    try {
      const itens = await listarClientes();
      expect(paramsCapturados).toEqual({ pageSize: 100 });
      expect(itens).toHaveLength(1);
      expect(itens[0].nome).toBe("Cliente Sem Endereço");
    } finally {
      mock.restore();
    }
  });

  it("descreve tipos canônicos do histórico e ordena timeline em ordem cronológica", () => {
    const autorTeste = { id: 1, nome: "Admin Teste" };

    expect(
      descreverEventoHistorico({
        id: 1,
        obraId: 301,
        statusAnterior: "",
        statusNovo: "MaterialComprado",
        dataAlteracao: "2026-10-01T10:00:00Z",
        usuario: autorTeste,
        tipoAcao: "Cadastro",
      })
    ).toEqual({ titulo: "Obra cadastrada no sistema" });

    expect(
      descreverEventoHistorico({
        id: 2,
        obraId: 301,
        statusAnterior: "Concluido",
        statusNovo: "Concluido",
        dataAlteracao: "2026-10-03T10:00:00Z",
        usuario: autorTeste,
        tipoAcao: "AlteracaoFinanceira",
      })
    ).toEqual({ titulo: "Lançamento financeiro atualizado" });

    const eventos = montarTimelineCronologica(
      [
        {
          id: 10,
          obraId: 301,
          descricao: "Comentário intermediário",
          dataRegistro: "2026-10-02T12:00:00Z",
          usuario: autorTeste,
        },
      ],
      [
        {
          id: 2,
          obraId: 301,
          tipoAcao: "MudancaStatus",
          statusAnterior: "MaterialComprado",
          statusNovo: "NoDeposito",
          dataAlteracao: "2026-10-03T09:00:00Z",
          usuario: autorTeste,
        },
        {
          id: 1,
          obraId: 301,
          tipoAcao: "Cadastro",
          statusAnterior: "",
          statusNovo: "MaterialComprado",
          dataAlteracao: "2026-10-01T08:00:00Z",
          usuario: autorTeste,
        },
      ]
    );

    expect(eventos.map((e) => e.id)).toEqual(["h-1", "c-10", "h-2"]);
  });
});

