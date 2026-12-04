import { afterEach, beforeEach, describe, expect, it } from "vitest";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/shared/api/api";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { capturarSessaoOperacional, deveExibirErroLocal } from "@/shared/lib/sessaoOperacao";
import { STATUS_LOGISTICO_OPCOES, opcoesTransicaoMaterial } from "@/shared/constants/statusLogistico";
import type { Material, StatusLogistico } from "@/shared/types/materiais";
import { atualizarDadosMaterial, atualizarStatusMaterial, registrarMaterial, AvancoMaterialInterrompido } from "../services/materiais";

let mock: MockAdapter;
let material: Material;
let falharEm: StatusLogistico | undefined;
let codigoFalha: number;
let encerrarEm: StatusLogistico | undefined;
const etapas = STATUS_LOGISTICO_OPCOES.map(o => o.valor);
const casos = etapas.flatMap((atual, i) => etapas.slice(i).map(destino => ({ atual, destino })));

beforeEach(() => {
  useAuthStore.getState().login("teste-avanco-material", {
    id: 1, nome: "Teste", email: "teste@example.invalid",
    perfil: { id: 1, nomePerfil: "Administrador", permissoes: ["*"] },
  }, "2099-01-01T00:00:00Z");
  material = { id: 1, obraId: 301, produtoId: 1, produtoNome: "Painel", quantidade: 10, quantidadeUtilizada: null, statusLogistico: "Comprado" };
  falharEm = undefined;
  codigoFalha = 500;
  encerrarEm = undefined;
  mock = new MockAdapter(api);
  mock.onGet("/obras/301/materiais").reply(() => [200, [{ ...material }]]);
  mock.onPatch("/materiais/1").reply(config => {
    const payload = JSON.parse(config.data);
    if (payload.statusLogistico === falharEm && falharEm) return [codigoFalha, { error: { code: "FALHA_TESTE" } }];
    if (payload.statusLogistico) {
      const proximo = etapas[etapas.indexOf(material.statusLogistico!) + 1];
      if (payload.statusLogistico !== proximo) return [400, { error: { code: "STATUS_INVALIDO" } }];
    }
    if (payload.quantidade !== undefined && material.statusLogistico !== "EmSolicitacao") return [409, { error: { code: "MATERIAL_JA_COMPRADO" } }];
    material = { ...material, ...payload };
    if (payload.statusLogistico === encerrarEm && encerrarEm) useAuthStore.getState().logout();
    return [200, { ...material }];
  });
});
afterEach(() => { mock.restore(); useAuthStore.getState().logout(); });
const payloads = () => mock.history.patch.map(r => JSON.parse(r.data));

describe("destino logístico escolhido nos controles existentes", () => {
  it.each([undefined, null, "", "EtapaAntiga"])("recusa status %j da API sem emitir PATCH", async statusLogistico => {
    mock.onGet("/obras/301/materiais").reply(200, [{ ...material, statusLogistico }]);
    await expect(atualizarStatusMaterial(1, "Disponivel", 301)).rejects.toMatchObject({ codigo: "MATERIAL_STATUS_INVALIDO" });
    expect(mock.history.patch).toHaveLength(0);
  });
  it.each([
    { produtoId: undefined }, { produtoId: null }, { produtoId: 0 }, { produtoId: -1 },
    { produtoId: 1.5 }, { produtoNome: undefined }, { produtoNome: " " },
  ])("recusa resposta sem produto de catálogo válido: %j", async invalido => {
    mock.onGet("/obras/301/materiais").reply(200, [{ ...material, ...invalido, tipo: "Nome antigo", descricao: "Descrição antiga" }]);
    await expect(atualizarStatusMaterial(1, "Disponivel", 301)).rejects.toMatchObject({ codigo: "MATERIAL_SEM_CATALOGO" });
    expect(mock.history.patch).toHaveLength(0);
  });

  it("envia somente produtoId e quantidade ao cadastrar", async () => {
    mock.onPost("/obras/301/materiais").reply(201, material);
    await registrarMaterial(301, Object.assign({ produtoId: 1, quantidade: 2 }, { tipo: "Texto antigo", custoUnitario: 1 }));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ produtoId: 1, quantidade: 2 });
  });

  it.each(casos)("$atual → $destino percorre somente etapas unitárias confirmadas", async ({ atual, destino }) => {
    material.statusLogistico = atual;
    const resultado = await atualizarStatusMaterial(1, destino, 301);
    expect(resultado.statusLogistico).toBe(destino);
    const caminho = etapas.slice(etapas.indexOf(atual) + 1, etapas.indexOf(destino) + 1);
    expect(payloads()).toEqual(caminho.map(statusLogistico => ({ statusLogistico })));
    expect(opcoesTransicaoMaterial(atual).map(o => o.valor)).toContain(destino);
  });

  it("recusa regressão e estado desconhecido sem escrita", async () => {
    material.statusLogistico = "Utilizado";
    await expect(atualizarStatusMaterial(1, "Disponivel", 301)).rejects.toMatchObject({ status: 400 });
    expect(opcoesTransicaoMaterial("Utilizado").map(o => o.valor)).toEqual(["Utilizado"]);
    Reflect.set(material, "statusLogistico", null);
    await expect(atualizarStatusMaterial(1, "Comprado", 301)).rejects.toMatchObject({ codigo: "MATERIAL_STATUS_INVALIDO", status: 502 });
    expect(mock.history.patch).toHaveLength(0);
  });

  it("interrompe na primeira falha e retoma do estado persistido em nova tentativa explícita", async () => {
    falharEm = "Disponivel";
    await expect(atualizarStatusMaterial(1, "Utilizado", 301)).rejects.toMatchObject({
      materialId: 1, ultimaEtapa: "EmTransito", status: 500,
    });
    expect(payloads()).toEqual([{ statusLogistico: "EmTransito" }, { statusLogistico: "Disponivel" }]);
    expect(material.statusLogistico).toBe("EmTransito");
    falharEm = undefined;
    await atualizarStatusMaterial(1, "Utilizado", 301);
    expect(payloads().slice(2)).toEqual([{ statusLogistico: "Disponivel" }, { statusLogistico: "Utilizado" }]);
  });

  it("preserva contexto 403 em falha intermediária", async () => {
    falharEm = "Disponivel";
    codigoFalha = 403;
    const erro = await atualizarStatusMaterial(1, "Utilizado", 301).catch(e => e);
    expect(erro).toBeInstanceOf(AvancoMaterialInterrompido);
    expect(erro.status).toBe(403);
    expect(deveExibirErroLocal(erro)).toBe(true);
    useAuthStore.getState().logout();
    expect(deveExibirErroLocal(erro)).toBe(false);
  });

  it("para de emitir requisições quando a sessão muda entre etapas", async () => {
    encerrarEm = "EmTransito";
    await expect(atualizarStatusMaterial(1, "Utilizado", 301, capturarSessaoOperacional())).rejects.toThrow(/sessão encerrada/);
    expect(payloads()).toEqual([{ statusLogistico: "EmTransito" }]);
  });

  it("corrige quantidades antes da compra e não repete campos nas etapas seguintes", async () => {
    material.statusLogistico = "EmSolicitacao";
    await atualizarDadosMaterial(1, { quantidade: 12, quantidadeUtilizada: 3, statusLogistico: "Utilizado" }, 301);
    expect(payloads()).toEqual([
      { quantidade: 12, quantidadeUtilizada: 3 },
      ...etapas.slice(1).map(statusLogistico => ({ statusLogistico })),
    ]);
    expect(material.quantidade).toBe(12);
    expect(material.quantidadeUtilizada).toBe(3);
  });

  it("não avança quando a correção cadastral é recusada", async () => {
    await expect(atualizarDadosMaterial(1, { quantidade: 12, statusLogistico: "Utilizado" }, 301)).rejects.toMatchObject({ response: { status: 409 } });
    expect(payloads()).toEqual([{ quantidade: 12 }]);
  });

  it("não inicia escrita se a leitura falha ou o item não pertence à obra", async () => {
    mock.onGet("/obras/301/materiais").reply(403);
    await expect(atualizarStatusMaterial(1, "Disponivel", 301)).rejects.toMatchObject({ response: { status: 403 } });
    mock.onGet("/obras/301/materiais").reply(200, []);
    await expect(atualizarStatusMaterial(1, "Disponivel", 301)).rejects.toMatchObject({ status: 404 });
    expect(mock.history.patch).toHaveLength(0);
  });
});
